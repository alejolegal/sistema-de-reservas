// Aplica un pago aprobado a su reserva. "Gana el que paga primero":
// si el horario ya lo pagó otra persona, se devuelve la plata automáticamente.
import { rpc, actualizarReserva, registrarEvento } from './supabase.js';
import { reembolsar } from './mercadopago.js';

export const MOTIVO_GANO_OTRO = 'Otra persona pagó ese horario antes. Te devolvimos la seña al mismo medio de pago.';

export async function aplicarPagoAprobado(reserva, paymentId, pagoEstado = 'aprobado') {
    const resultado = await rpc('confirmar_pago', { p_id: reserva.id, p_payment_id: String(paymentId), p_pago_estado: pagoEstado });
    if (resultado.resultado !== 'devolver') return resultado;

    let estadoPago = 'reembolsado';
    if (pagoEstado !== 'demo') {
        try {
            const devolucion = await reembolsar(paymentId);
            await registrarEvento('reembolso-automatico', reserva.id, { id: devolucion?.id, status: devolucion?.status, monto: devolucion?.amount });
        } catch (error) {
            console.error('Falló la devolución automática', error);
            await registrarEvento('reembolso-automatico-fallido', reserva.id, { error: String(error.message).slice(0, 500) });
            estadoPago = 'reembolso_pendiente';
        }
    }
    const actualizada = await actualizarReserva(reserva.id, {
        estado: 'cancelada', pago_estado: estadoPago, cancelada_en: new Date().toISOString(),
        motivo: estadoPago === 'reembolsado' ? MOTIVO_GANO_OTRO : 'Otra persona pagó ese horario antes. El complejo te va a devolver la seña.'
    });
    return { resultado: 'devuelto', reserva: actualizada };
}
