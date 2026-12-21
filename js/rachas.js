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
    const LLAMAS = '<i class="llama l1"></i><i class="llama l2"></i><i class="llama l3"></i><i class="brasa"></i>';
    const fuego = (r, extra = '') => `<button type="button" class="fuego fuego-${nivel(r)} ${extra}" data-fuego aria-label="Fueguito de la racha: ${r?.actual || 0} semanas">
        ${LLAMAS}</button>`;
    // Versión de adorno (va dentro de otros botones, no se toca por separado)
    const fuegoIcono = (r, extra = '') => `<span class="fuego fuego-${nivel(r)} ${extra}" aria-hidden="true">${LLAMAS}</span>`;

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

    // ---------- Botón de racha en el encabezado (chico, como las rachas de las redes) ----------
    // Muestra la mejor racha del visitante (la suya o la de sus grupos). Al tocarlo se despliega
    // un menú con su racha, sus grupos, invitar amigos y crear grupo.
    const CLAVE_CHIP = 'rachaChipVisto';
    let datos = null;      // { mia, grupos, resumen }
    let cargando = null;
    let pop = null;

    function cargarDatos() {
        if (!cargando) {
            cargando = Promise.all([
                delVisitante(),
                misGrupos().catch(() => []),
                Db.rpc('rachas_resumen').catch(() => null)
            ]).then(([mia, grupos, resumen]) => (datos = { mia, grupos: grupos || [], resumen }));
        }
        return cargando;
    }

    // La racha que se muestra en el botón: la más alta entre la personal y la de los grupos.
    function principal(d) {
        const lista = [d?.mia, ...(d?.grupos || [])].filter((x) => x && x.actual !== undefined);
        if (!lista.length) return null;
        return lista.reduce((m, x) => (x.actual > m.actual ? x : m));
    }

    function pintarChip(host) {
        const r = principal(datos);
        const n = r?.actual || 0;
        const visto = Utils.local.leer(CLAVE_CHIP, false);
        const b = host.querySelector('.racha-chip');
        b.className = `racha-chip${!visto ? ' llama-atencion' : ''}${r && enPeligro(r) ? ' peligro' : ''}${n ? ' encendida' : ''}`;
        b.innerHTML = `${fuegoIcono(r || { actual: 0 }, 'mini')}<b>${n}</b><span class="racha-chip-txt">Racha</span>`;
        b.setAttribute('aria-label', n ? `Tu racha: ${plural(n, 'semana', 'semanas')}. Abrir rachas` : 'Rachas: armá tu grupo y no dejen que se apague el fuego');
    }

    function montarChip(host) {
        if (!host) return;
        host.innerHTML = `<button type="button" class="racha-chip llama-atencion" aria-haspopup="dialog" aria-expanded="false">${fuegoIcono({ actual: 0 }, 'mini')}<b>0</b><span class="racha-chip-txt">Racha</span></button>`;
        const boton = host.querySelector('.racha-chip');
        boton.addEventListener('click', (e) => { e.stopPropagation(); pop ? cerrarPop() : abrirPop(boton); });
        cargarDatos().then(() => {
            pintarChip(host);
            if (datos.mia) revisarFestejo('yo', datos.mia);
            datos.grupos.forEach((g) => { guardarCodigo(g.codigo); revisarFestejo(`g:${g.codigo}`, g, g.nombre); });
        }).catch(() => {});
    }

    function htmlPop() {
        const cfg = Config.get();
        const { mia, grupos, resumen } = datos || { grupos: [] };
        const r = principal(datos);
        const invitarApp = Utils.linkCompartir(`Armemos un grupo de racha en ${cfg.nombreComplejo}: si alguno de nosotros juega cada semana, el fuego sigue encendido y competimos por premios y beneficios. Entrá acá: ${location.origin}/rachas.html`);
        const cabeza = mia && (mia.actual || mia.total_semanas)
            ? `<div class="racha-pop-yo">${fuego(mia)}<div><p class="racha-pop-n"><strong>${mia.actual}</strong> ${mia.actual === 1 ? 'semana seguida' : 'semanas seguidas'}</p><p>${esc(estado(mia))}</p></div></div>${semanas(mia)}`
            : `<div class="racha-pop-yo">${fuego(r || { actual: 0 })}<div><p class="racha-pop-n"><strong>Rachas</strong></p><p>Jugá una vez por semana con tus amigos y no dejen que se apague el fuego.</p></div></div>`;
        const listaGrupos = grupos.length
            ? `<p class="racha-pop-sub">Tus grupos</p><ul class="racha-pop-grupos">${grupos.slice(0, 4).map((g) => `<li>
                    ${fuegoIcono(g, 'mini')}
                    <span class="rpg-nom"><strong>${esc(g.nombre)}</strong><small>${plural(g.actual, 'semana', 'semanas')} · ${plural(g.miembros.length, 'integrante', 'integrantes')}</small></span>
                    <a class="rpg-inv" href="${esc(Utils.linkCompartir(`Sumate a "${g.nombre}", nuestro grupo de racha en ${cfg.nombreComplejo}: si cualquiera de nosotros juega cada semana, la racha sigue. Competimos por premios y beneficios. Entrá acá: ${linkInvitacion(g)}`))}" target="_blank" rel="noopener">Invitar</a>
                </li>`).join('')}</ul>`
            : `<ol class="racha-pop-pasos"><li>Creá tu grupo e invitá a tus amigos por WhatsApp.</li><li>Cada semana que alguno juega, el fuego crece. La lluvia no corta.</li><li>Lleguen a 4, 8 y 12 semanas: compiten por premios y beneficios.</li></ol>`;
        return `<div class="racha-pop-cab"><p>Rachas</p><button type="button" class="racha-pop-x" data-cerrar aria-label="Cerrar">✕</button></div>
            ${cabeza}
            ${listaGrupos}
            <div class="racha-pop-acciones">
                <a class="btn btn-chico" href="rachas.html#rp-crear">${grupos.length ? 'Crear otro grupo' : 'Crear mi grupo'}</a>
                <a class="btn btn-whatsapp btn-chico" href="${esc(invitarApp)}" target="_blank" rel="noopener">Invitar amigos</a>
            </div>
            <p class="racha-pop-pie">${resumen && resumen.grupos_vivos ? `<span><b>${resumen.grupos_vivos}</b> ${resumen.grupos_vivos === 1 ? 'grupo mantiene' : 'grupos mantienen'} el fuego encendido</span>` : '<span>Metas de 4, 8 y 12 semanas</span>'}<a href="rachas.html">Ver todo</a></p>`;
    }

    function ubicarPop(boton) {
        if (!pop) return;
        const header = document.getElementById('site-header');
        const top = header ? header.getBoundingClientRect().bottom : 0;
        const rb = boton.getBoundingClientRect();
        pop.style.top = `${Math.max(0, top) + 8}px`;
        const ancho = pop.offsetWidth;
        const izq = Math.min(Math.max(12, rb.left + rb.width / 2 - ancho / 2), window.innerWidth - ancho - 12);
        pop.style.left = `${izq}px`;
        pop.style.setProperty('--flecha', `${Math.round(rb.left + rb.width / 2 - izq)}px`);
    }

    async function abrirPop(boton) {
        Utils.local.guardar(CLAVE_CHIP, true);
        boton.classList.remove('llama-atencion');
        boton.setAttribute('aria-expanded', 'true');
        pop = document.createElement('div');
        pop.className = 'racha-pop';
        pop.setAttribute('role', 'dialog');
        pop.setAttribute('aria-label', 'Rachas');
        pop.innerHTML = datos ? htmlPop() : '<div class="skeleton"></div>';
        document.body.appendChild(pop);
        ubicarPop(boton);
        requestAnimationFrame(() => pop && pop.classList.add('visible'));
        const p = pop;
        if (!datos) { await cargarDatos().catch(() => {}); if (pop === p) { p.innerHTML = htmlPop(); ubicarPop(boton); } }
        p.addEventListener('click', (e) => { if (e.target.closest('[data-cerrar]')) cerrarPop(); });
        pop._boton = boton;
    }

    function cerrarPop() {
        if (!pop) return;
        const p = pop;
        pop = null;
        p._boton?.setAttribute('aria-expanded', 'false');
        p.classList.remove('visible');
        setTimeout(() => p.remove(), 220);
    }
    document.addEventListener('click', (e) => { if (pop && !pop.contains(e.target) && !e.target.closest('.racha-chip')) cerrarPop(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarPop(); });
    window.addEventListener('resize', () => cerrarPop());

    return { delVisitante, tarjeta, montarChip, estado, fuego, celebrar, revisarFestejo, misGrupos, tarjetaGrupo, guardarCodigo, codigosGuardados, METAS, textoMeta };
})();
