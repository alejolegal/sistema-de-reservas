// js/rachas.js - Rachas: semanas seguidas jugando (lunes a domingo). La cuenta la hace la base
// (migración 016: mi_racha, racha_reserva, ranking_rachas) por número de WhatsApp.
// Premios: todavía se definen; los hitos de abajo son solo metas para mostrar el avance.

const Rachas = (() => {
    const HITOS = [4, 8, 12, 16, 24, 52];
    const esc = Utils.esc;
    const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

    // Racha del que mira: con cuenta (mi_racha) o por su última reserva guardada en este celular
    async function delVisitante() {
        try {
            if (Auth.usuario()) {
                const r = await Db.rpc('mi_racha');
                if (r && r.total_semanas) return r;
            }
            const ultima = Booking.recordadas()[0];
            if (ultima) return await Db.rpc('racha_reserva', { p_id: ultima.id, p_token: ultima.token });
        } catch (_) { /* sin conexión: no se muestra */ }
        return null;
    }

    function estado(r) {
        const n = r.actual;
        if (!n) return r.turno_esta_semana ? 'Tu turno de esta semana arranca tu racha.' : 'Jugá esta semana y arrancá tu racha.';
        if (r.jugo_esta_semana) return `Esta semana ya está. Volvé la semana que viene para llegar a ${n + 1}.`;
        if (r.turno_esta_semana) return `Ya tenés turno esta semana: con ese llegás a ${n + 1}.`;
        return 'Tu racha está en juego: reservá antes del domingo para no perderla.';
    }

    const enPeligro = (r) => r.actual > 0 && !r.jugo_esta_semana && !r.turno_esta_semana;

    // Tarjeta grande (Mis reservas y página del turno)
    function tarjeta(r, { compacta = false } = {}) {
        if (!r) return '';
        const n = r.actual;
        const meta = HITOS.find((h) => h > n) || n + 4;
        const falta = meta - n;
        const cfg = Config.get();
        const texto = n
            ? `Llevo ${plural(n, 'semana seguida', 'semanas seguidas')} jugando en ${cfg.nombreComplejo}. Armemos el de esta semana: ${location.origin}`
            : `Armemos un partido esta semana en ${cfg.nombreComplejo}: ${location.origin}`;
        const semanas = (r.ultimas || []).map((j, i, a) => `<li class="${j ? 'si' : ''}${i === a.length - 1 ? ' hoy' : ''}"><span class="sr-only">${j ? 'Jugó' : 'No jugó'}</span></li>`).join('');
        return `<section class="racha-card${enPeligro(r) ? ' peligro' : ''}${compacta ? ' compacta' : ''}" aria-label="Tu racha">
            <div class="racha-num"><strong>${n}</strong><span>${n === 1 ? 'semana' : 'semanas'} <br>seguidas</span></div>
            <div class="racha-info">
                <p class="racha-titulo">Tu racha</p>
                <p class="racha-estado">${esc(estado(r))}</p>
                <ol class="racha-semanas" aria-label="Últimas 8 semanas, la última es esta">${semanas}</ol>
                <p class="racha-meta">${n ? `Te ${falta === 1 ? 'falta 1 semana' : `faltan ${falta} semanas`} para llegar a ${meta}.` : `Primera meta: ${HITOS[0]} semanas seguidas.`}${r.mejor > n ? ` Tu mejor racha: ${r.mejor}.` : ''} Muy pronto, premios para las rachas más largas.</p>
                <div class="racha-acciones">
                    ${enPeligro(r) || (!n && !r.turno_esta_semana) ? '<a class="btn btn-chico" href="index.html#catalogo-titulo">Reservar</a>' : ''}
                    <a class="btn btn-secundario btn-chico" href="${esc(Utils.linkCompartir(texto))}" target="_blank" rel="noopener">Invitar amigos</a>
                </div>
            </div>
        </section>`;
    }

    // Sección del inicio: cómo funciona + las rachas más largas + la tuya si ya jugaste
    async function seccionInicio(contenedor) {
        if (!contenedor) return;
        let ranking = [];
        let mia = null;
        try { [ranking, mia] = await Promise.all([Db.rpc('ranking_rachas', { p_limite: 5 }), delVisitante()]); } catch (_) { /* nada */ }
        contenedor.innerHTML = `<div class="rachas-inicio">
            <div class="rachas-como">
                <p class="rachas-kicker">Rachas</p>
                <h2 id="rachas-titulo">Jugá todas las semanas y no cortes la racha</h2>
                <ol class="rachas-pasos">
                    <li><b>1</b><span>Jugá al menos un turno por semana, de lunes a domingo.</span></li>
                    <li><b>2</b><span>Cada semana seguida suma a tu racha. Si una semana no jugás, vuelve a cero.</span></li>
                    <li><b>3</b><span>Llamá a tus amigos y mantenela viva: muy pronto, premios para las rachas más largas.</span></li>
                </ol>
                ${mia && mia.total_semanas ? `<p class="rachas-mia">Tu racha: <strong>${plural(mia.actual, 'semana', 'semanas')}</strong>. ${esc(estado(mia))}</p>` : ''}
            </div>
            <div class="rachas-ranking">
                <h3>Las rachas más largas</h3>
                ${ranking.length ? `<ol>${ranking.map((x, i) => `<li><b>${i + 1}</b><span>${esc(x.nombre)}</span><strong>${plural(x.semanas, 'semana', 'semanas')}</strong></li>`).join('')}</ol>`
                    : '<p class="muted">Todavía nadie tiene 2 semanas seguidas. Podés ser el primero.</p>'}
                <a class="btn btn-chico" href="#catalogo-titulo">Reservar y sumar</a>
            </div>
        </div>`;
        contenedor.hidden = false;
    }

    return { delVisitante, tarjeta, seccionInicio, estado };
})();
