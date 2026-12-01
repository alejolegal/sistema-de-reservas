// POST /api/pago-demo — SOLO en modo demostración (sin credenciales de Mercado Pago):
// simula un pago aprobado para poder mostrar el circuito completo.
import { manejador, leerCuerpo, ErrorUsuario } from './_lib/http.js';
import { reservaPorId, publica } from './_lib/supabase.js';
import { aplicarPagoAprobado } from './_lib/pagos.js';
import { modoPago } from './_lib/mercadopago.js';

export default manejador(['POST'], async (req) => {
    if (modoPago() !== 'demo') throw new ErrorUsuario('El modo demostración está desactivado: los pagos son reales.', 403);
    const { id, token } = await leerCuerpo(req);
    const r = await reservaPorId(id);
    if (!r || r.token !== token) throw new ErrorUsuario('Reserva no encontrada.', 404);
    if (r.metodo_pago !== 'mercadopago') throw new ErrorUsuario('Esta reserva no se paga con Mercado Pago.');
    if (!['pagando', 'pendiente_pago'].includes(r.estado)) throw new ErrorUsuario(r.estado === 'confirmada' ? 'La reserva ya está pagada.' : 'El plazo para pagar venció. Hacé una nueva reserva.');
    const resultado = await aplicarPagoAprobado(r, `DEMO-${r.codigo}`, 'demo');
    return { resultado: resultado.resultado, reserva: publica(resultado.reserva) };
});
