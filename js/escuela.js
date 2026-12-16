// js/escuela.js - Datos fijos de la Academia (Escuelita de fútbol y Pretemporada).
// La fecha de apertura también está en la base (crear_inscripcion, migración 011): si se cambia, cambiar las dos.

const Escuela = (() => {
    const ABRE = Date.parse('2026-12-16T12:00:00-03:00');
    const MENSUALIDAD = 25000;

    const ACTIVIDADES = {
        escuelita: {
            nombre: 'Escuelita de fútbol',
            para: 'Para chicas y chicos desde 7 años',
            texto: 'Aprender y mejorar jugando: técnica, juego en equipo y mucha pelota.',
            edadMin: 7
        },
        pretemporada: {
            nombre: 'Pretemporada',
            para: 'Para mujeres y hombres desde 12 años: adolescentes, jóvenes y adultos',
            texto: 'Entrenamiento físico para ponerse a punto: resistencia, fuerza y velocidad.',
            edadMin: 12
        }
    };

    const abierta = () => Date.now() >= ABRE;
    const textoApertura = 'miércoles 16 de diciembre a las 12 del mediodía';

    // Edad cumplida hoy (hora AR) para una fecha AAAA-MM-DD
    function edad(iso) {
        if (!Utils.esFechaValida(iso)) return null;
        const [y, m, d] = iso.split('-').map(Number);
        const [hy, hm, hd] = Utils.hoyISO().split('-').map(Number);
        return hy - y - (hm < m || (hm === m && hd < d) ? 1 : 0);
    }

    return { ABRE, MENSUALIDAD, ACTIVIDADES, abierta, textoApertura, edad };
})();
