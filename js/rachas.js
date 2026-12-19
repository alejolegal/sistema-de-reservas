// js/rachas.js - Rachas: semanas seguidas jugando (lunes a domingo), personales y en grupo.
// La cuenta la hace la base (migraciones 016 y 017). Sin ranking público: se compite por metas.
// Fueguito: crece con la racha, se toca y reacciona; al activar o subir la racha hay festejo en pantalla.

const Rachas = (() => {
    const METAS = [4, 8, 12, 24, 52];
    const CLAVE_GRUPOS = 'gruposRacha';
    const CLAVE_VISTA = 'rachaVista';
    const esc = Utils.esc;
    const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

    // ---------- Fueguito ----------
    function nivel(r) {
        if (!r || !r.actual) return 'apagado';
        if (r.actual > 0 && !r.jugo_esta_semana && !r.turno_esta_semana) return 'peligro';
        return r.actual >= 8 ? 'grande' : r.actual >= 4 ? 'medio' : 'chico';
    }
    const fuego = (r, extra = '') => `<button type="button" class="fuego fuego-${nivel(r)} ${extra}" data-fuego aria-label="Fueguito de la racha: ${r?.actual || 0} semanas">
        <i class="llama l1"></i><i class="llama l2"></i><i class="llama l3"></i><i class="brasa"></i></button>`;

    function chispas(host, cantidad = 10) {
        if (UI.sinMovimiento()) return;
        for (let i = 0; i < cantidad; i++) {
            const c = document.createElement('i');
            c.className = 'chispa';
            c.style.setProperty('--x', `${Math.round((Math.random() - .5) * 140)}px`);
            c.style.setProperty('--y', `${-60 - Math.round(Math.random() * 120)}px`);
            c.style.animationDelay = `${Math.round(Math.random() * 180)}ms`;
            host.appendChild(c);
            setTimeout(() => c.remove(), 1400);
        }
    }

    // Tocar el fueguito: se aviva y suelta chispas
    document.addEventListener('click', (e) => {
        const f = e.target.closest('[data-fuego]');
        if (!f) return;
        f.classList.remove('soplo');
        void f.offsetWidth;
        f.classList.add('soplo');
        chispas(f, f.classList.contains('fuego-apagado') ? 3 : 9);
        UI.tic(15);
    });

    // ---------- Festejo en pantalla ----------
    function celebrar({ titulo, texto, n, r }) {
        const capa = document.createElement('div');
        capa.className = 'racha-festejo';
        capa.innerHTML = `<div class="racha-festejo-in" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
            <div class="racha-festejo-fuego">${fuego(r || { actual: n, jugo_esta_semana: true }, 'gigante')}<strong class="racha-festejo-num">${n}</strong></div>
            <h2>${esc(titulo)}</h2>
            <p>${esc(texto)}</p>
            <button type="button" class="btn">Seguir</button>
        </div>`;
        document.body.appendChild(capa);
        const cerrar = () => { capa.classList.add('chau'); setTimeout(() => capa.remove(), 300); };
        capa.addEventListener('click', (e) => { if (e.target === capa || e.target.closest('.btn')) cerrar(); });
        requestAnimationFrame(() => capa.classList.add('visible'));
        const host = capa.querySelector('.racha-festejo-fuego');
        setTimeout(() => chispas(host, 18), 350);
        setTimeout(() => chispas(host, 12), 900);
        const num = capa.querySelector('.racha-festejo-num');
        if (n > 1 && !UI.sinMovimiento()) { num.textContent = n - 1; setTimeout(() => { num.textContent = n; num.classList.add('sube'); }, 650); }
        UI.tic(40);
        return cerrar;
    }

    // Festeja una sola vez cada racha nueva o cada semana que sube (por persona o grupo, en este celular)
    function revisarFestejo(clave, r, nombre = '') {
        if (!r) return;
        const vistas = Utils.local.leer(CLAVE_VISTA, {});
        const antes = vistas[clave];
        vistas[clave] = r.actual;
        Utils.local.guardar(CLAVE_VISTA, vistas);
        if (antes === undefined || r.actual <= antes) return;
        const de = nombre ? ` de ${nombre}` : '';
        if (r.actual === 1) celebrar({ titulo: `¡Racha${de} activada!`, texto: 'Primera semana sumada. Jugá la que viene para que el fuego siga creciendo.', n: 1, r });
        else celebrar({ titulo: `¡La racha${de} sube a ${r.actual} semanas!`, texto: textoMeta(r.actual), n: r.actual, r });
    }

    function textoMeta(n) {
        const meta = METAS.find((m) => m > n);
        if (METAS.includes(n)) return `¡Llegaron a la meta de ${n} semanas! Con cada meta compiten por premios y beneficios.`;
        return meta ? `Faltan ${plural(meta - n, 'semana', 'semanas')} para la meta de ${meta}, que compite por premios y beneficios.` : 'Una racha de leyenda.';
    }

    function estado(r) {
        const n = r.actual;
        if (!n) return r.turno_esta_semana ? 'El turno de esta semana enciende la racha.' : 'Jugá esta semana y encendé la racha.';
        if (r.jugo_esta_semana) return `Esta semana ya está. La que viene llega a ${n + 1}.`;
        if (r.turno_esta_semana) return `Ya hay turno esta semana: con ese llega a ${n + 1}.`;
        return 'La racha está en juego: reservá antes del domingo para no perderla.';
    }
    const enPeligro = (r) => nivel(r) === 'peligro';

    const MARCAS = { si: 'Jugaron', lluvia: 'Lluvia: no corta', comodin: 'Salvada con comodín', no: 'No jugaron', antes: 'Antes del grupo' };
    const semanas = (r) => `<ol class="racha-semanas" aria-label="Últimas 8 semanas, la última es esta">${(r.ultimas || []).map((m, i, a) => {
        const k = m === true ? 'si' : m === false ? 'no' : m;
        return `<li class="${k}${i === a.length - 1 ? ' hoy' : ''}" title="${MARCAS[k] || ''}"><span class="sr-only">${MARCAS[k] || ''}</span></li>`;
    }).join('')}</ol>`;

    // ---------- Racha personal ----------
    async function delVisitante() {
        try {
            if (Auth.usuario()) {
                const r = await Db.rpc('mi_racha');
                if (r && r.total_semanas) return r;
            }
            const ultima = Booking.recordadas()[0];
            if (ultima) return await Db.rpc('racha_reserva', { p_id: ultima.id, p_token: ultima.token });
        } catch (_) { /* sin conexión */ }
        return null;
    }

    function tarjeta(r, { compacta = false } = {}) {
        if (!r) return '';
        const n = r.actual;
        return `<section class="racha-card${enPeligro(r) ? ' peligro' : ''}${compacta ? ' compacta' : ''}" aria-label="Tu racha">
            <div class="racha-num">${fuego(r)}<strong>${n}</strong><span>${n === 1 ? 'semana' : 'semanas'} <br>seguidas</span></div>
            <div class="racha-info">
                <p class="racha-titulo">Tu racha</p>
                <p class="racha-estado">${esc(estado(r))}</p>
                ${semanas(r)}
                <p class="racha-meta">${esc(textoMeta(n))}${r.mejor > n ? ` Tu mejor racha: ${r.mejor}.` : ''}</p>
                <div class="racha-acciones">
                    ${enPeligro(r) || (!n && !r.turno_esta_semana) ? '<a class="btn btn-chico" href="index.html#catalogo-titulo">Reservar</a>' : ''}
                    <a class="btn btn-secundario btn-chico" href="rachas.html">Armar mi grupo</a>
                </div>
            </div>
        </section>`;
    }

    // ---------- Grupos ----------
    const codigosGuardados = () => Utils.local.leer(CLAVE_GRUPOS, []);
    function guardarCodigo(cod) {
        const lista = codigosGuardados().filter((c) => c !== cod);
        lista.unshift(cod);
        Utils.local.guardar(CLAVE_GRUPOS, lista.slice(0, 10));
    }

    async function misGrupos() {
        const [locales, propios] = await Promise.all([
            codigosGuardados().length ? Db.rpc('ver_grupos_racha', { p_codigos: codigosGuardados() }) : [],
            Auth.usuario() ? Db.rpc('mis_grupos_racha').catch(() => []) : []
        ]);
        const vistos = new Set();
        return [...(propios || []), ...(locales || [])].filter((g) => g && !vistos.has(g.codigo) && vistos.add(g.codigo));
    }

    const linkInvitacion = (g) => `${location.origin}/rachas.html?unirse=${encodeURIComponent(g.codigo)}`;

    function tarjetaGrupo(g) {
        const cfg = Config.get();
        const invitar = Utils.linkCompartir(`Sumate a "${g.nombre}", nuestro grupo de racha en ${cfg.nombreComplejo}: si cualquiera de nosotros juega cada semana, la racha sigue. Estamos compitiendo por premios y beneficios. Entrá acá: ${linkInvitacion(g)}`);
        const partido = Utils.linkCompartir(`${g.nombre}: llevamos ${plural(g.actual, 'semana', 'semanas')} de racha. ¿Quién arma el partido esta semana? Reservá acá: ${location.origin}`);
        return `<article class="grupo-card${enPeligro(g) ? ' peligro' : ''}" data-grupo="${esc(g.codigo)}">
            <header>
                ${fuego(g)}
                <div class="grupo-tit"><h3>${esc(g.nombre)}</h3><p>${esc(estado(g))}</p></div>
                <div class="grupo-num"><strong>${g.actual}</strong><span>${g.actual === 1 ? 'semana' : 'semanas'}</span></div>
            </header>
            ${semanas(g)}
            <ul class="grupo-datos">
                <li><b>${g.miembros.length}</b> ${g.miembros.length === 1 ? 'integrante' : 'integrantes'}</li>
                <li><b>${g.comodines}</b> ${g.comodines === 1 ? 'comodín' : 'comodines'}</li>
                <li>Mejor racha: <b>${g.mejor}</b></li>
            </ul>
            <p class="grupo-miembros">${g.miembros.map((m) => `<span>${esc(m.nombre)}</span>`).join('')}</p>
            <p class="racha-meta">${esc(textoMeta(g.actual))}</p>
            <div class="racha-acciones">
                <a class="btn btn-whatsapp btn-chico" href="${esc(invitar)}" target="_blank" rel="noopener">Invitar amigos</a>
                <a class="btn btn-secundario btn-chico" href="${esc(partido)}" target="_blank" rel="noopener">Armar el partido</a>
                ${enPeligro(g) || !g.jugo_esta_semana ? '<a class="btn btn-chico" href="index.html#catalogo-titulo">Reservar</a>' : ''}
            </div>
        </article>`;
    }

    // ---------- Inicio ----------
    async function seccionInicio(contenedor) {
        if (!contenedor) return;
        let res = null;
        let mia = null;
        try { [res, mia] = await Promise.all([Db.rpc('rachas_resumen'), delVisitante()]); } catch (_) { /* nada */ }
        contenedor.innerHTML = `<div class="rachas-inicio">
            <div class="rachas-como">
                <p class="rachas-kicker">Rachas</p>
                <h2 id="rachas-titulo">Armá tu grupo y no dejen que se apague el fuego</h2>
                <ol class="rachas-pasos">
                    <li><b>1</b><span>Creá tu grupo e invitá a tus amigos por WhatsApp.</span></li>
                    <li><b>2</b><span>Cada semana que alguno del grupo juega, el fuego crece. La lluvia no corta la racha.</span></li>
                    <li><b>3</b><span>Lleguen a las metas de 4, 8 y 12 semanas: compiten por premios y beneficios.</span></li>
                </ol>
            </div>
            <div class="rachas-lado">
                ${fuego(mia && mia.actual ? mia : { actual: 5, jugo_esta_semana: true }, 'grande-inicio')}
                ${mia && mia.total_semanas ? `<p class="rachas-mia">Tu racha: <strong>${plural(mia.actual, 'semana', 'semanas')}</strong></p>` : ''}
                ${res && res.grupos_vivos ? `<p class="rachas-vivos"><strong>${res.grupos_vivos}</strong> ${res.grupos_vivos === 1 ? 'grupo mantiene' : 'grupos mantienen'} el fuego encendido</p>` : ''}
                <a class="btn" href="rachas.html">Armar mi grupo</a>
            </div>
        </div>`;
        contenedor.hidden = false;
        if (mia) revisarFestejo('yo', mia);
    }

    return { delVisitante, tarjeta, seccionInicio, estado, fuego, celebrar, revisarFestejo, misGrupos, tarjetaGrupo, guardarCodigo, codigosGuardados, METAS, textoMeta };
})();
