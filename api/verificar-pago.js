// POST /api/verificar-pago — al volver de Mercado Pago, consulta el pago por si el aviso
// automático (webhook) todavía no llegó. Así la confirmación es inmediata.
import { manejador, leerCuerpo, ErrorUsuario } from './_lib/http.js';
import { reservaPorId, registrarEvento, publica } from './_lib/supabase.js';
import { aplicarPagoAprobado } from './_lib/pagos.js';
import { modoPago, pagoAprobadoDeReserva } from './_lib/mercadopago.js';

export default manejador(['POST'], async (req) => {
    const { id, token } = await leerCuerpo(req);
    let r = await reservaPorId(id);
    if (!r || r.token !== token) throw new ErrorUsuario('Reserva no encontrada.', 404);

    const esperandoPago = r.metodo_pago === 'mercadopago' && !r.mp_payment_id && ['pagando', 'pendiente_pago', 'vencida'].includes(r.estado);
    if (esperandoPago && modoPago() === 'mercadopago') {
        const pago = await pagoAprobadoDeReserva(r.id);
        if (pago) {
            await registrarEvento('verificar-pago', r.id, { id: pago.id, status: pago.status, monto: pago.transaction_amount });
            const resultado = await aplicarPagoAprobado(r, pago.id);
            r = resultado.reserva;
        }
    }
    return { reserva: publica(r) };
});
