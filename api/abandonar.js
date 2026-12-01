// POST /api/abandonar — la persona volvió de Mercado Pago (o del pago de demostración) sin pagar:
// se libera el horario al instante, en vez de esperar a que venza el plazo.
// Antes de liberar se consulta a Mercado Pago, por si el pago sí se hizo.
import { manejador, leerCuerpo, ErrorUsuario } from './_lib/http.js';
import { reservaPorId, actualizarReserva, registrarEvento, publica } from './_lib/supabase.js';
import { aplicarPagoAprobado } from './_lib/pagos.js';
import { modoPago, pagoAprobadoDeReserva } from './_lib/mercadopago.js';

export default manejador(['POST'], async (req) => {
    const { id, token } = await leerCuerpo(req);
    const r = await reservaPorId(id);
    if (!r || r.token !== token) throw new ErrorUsuario('Reserva no encontrada.', 404);
    if (!['pagando', 'pendiente_pago'].includes(r.estado) || r.metodo_pago !== 'mercadopago' || r.mp_payment_id) {
        return { liberada: false, reserva: publica(r) };
    }

    if (modoPago() === 'mercadopago') {
        const pago = await pagoAprobadoDeReserva(r.id).catch(() => null);
        if (pago) {
            await registrarEvento('abandonar-con-pago', r.id, { id: pago.id, status: pago.status });
            const resultado = await aplicarPagoAprobado(r, pago.id);
            return { liberada: false, reserva: publica(resultado.reserva) };
        }
    }

    const actualizada = await actualizarReserva(r.id, {
        estado: 'vencida', motivo: 'Pago no completado', cancelada_en: new Date().toISOString()
    }, '&estado=in.(pagando,pendiente_pago)&mp_payment_id=is.null');
    if (!actualizada) return { liberada: false, reserva: publica(await reservaPorId(r.id)) };
    return { liberada: true, reserva: publica(actualizada) };
});
