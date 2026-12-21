// js/app.js - Página principal: elegir cancha, día y horario, y pagar la seña.

(() => {
    const seleccion = {}; // { [canchaId]: { fecha, hora, horas } }
    const feeds = {};
    let ctx = null;
    let cargando = false;
    const contadores = new Set(); // cuentas regresivas activas (se actualizan juntas cada segundo)
    const montosPrevios = {};     // último total/resto mostrado por cancha (para animar la cuenta)

    document.addEventListener('DOMContentLoaded', () => UI.arrancar('inicio', iniciar));

    async function iniciar() {
        Config.cargarEstadoServidor().then(renderReglas);
        renderHero();
        temporadaFiestas();
        UI.avisoInstalar();
        renderPanelUsuario();
        renderBannerPromo();
        renderReglas();
        renderCatalogo();
        UI.revelar('.cancha-card, .reglas-card, .cta-fijo, .promo-temporada, .aca-banner');
        seccionEscuela();
        await refrescar();
        mostrarPopupPromo();

        document.getElementById('catalogo-canchas').addEventListener('click', alHacerClic);
        setInterval(refrescar, 30000);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) refrescar(); });
    }

    // Trae la ocupación real de la base y redibuja las tarjetas.
    // Academia (Escuelita y Pretemporada): el botón y el aviso cambian solos cuando abre la inscripción.
    function seccionEscuela() {
        const btn = document.getElementById('escuelita-btn');
        if (!btn || typeof Escuela === 'undefined') return;
        const pintar = () => {
            const abierta = Escuela.abierta();
            btn.textContent = abierta ? 'Inscribirme' : 'Conocé la Academia';
            btn.href = abierta ? 'academia.html#inscribirme' : 'academia.html';
            document.getElementById('escuelita-chip').textContent = abierta ? 'Inscripciones abiertas: te lleva 2 minutos' : 'Inscripciones: hoy miércoles 16 a las 12 h';
            return abierta;
        };
        if (!pintar()) {
            const t = setInterval(() => { if (pintar()) clearInterval(t); }, 15000);
        }
    }

    async function refrescar() {
        if (cargando) return;
        cargando = true;
        try {
            const hoy = Utils.hoyISO();
            ctx = await Booking.cargarContexto(hoy, Utils.sumarDias(hoy, Config.get().diasAnticipacion - 1));
            Config.canchasActivas().forEach((c) => actualizarCard(c.id));
        } catch (error) {
            UI.toast(error.message, 'error');
        } finally {
            cargando = false;
        }
    }

    // ---------- Secciones fijas ----------
    function renderHero() {
        const cfg = Config.get();
        document.getElementById('hero-nombre').textContent = cfg.nombreComplejo;
        const tipos = [...new Set(Config.canchasActivas().map((c) => c.tipo).filter(Boolean))];
        if (tipos.length) document.getElementById('hero-sub').textContent = `${tipos.join(', ')}. Elegí el día, tocá un horario libre y asegurá tu turno en un minuto.`;
        const aviso = document.getElementById('aviso-publico');
        aviso.hidden = !cfg.avisoPublico;
        aviso.textContent = cfg.avisoPublico;
    }

    function renderPanelUsuario() {
        const panel = document.getElementById('panel-usuario');
        const usuario = Auth.usuario();
        panel.hidden = !usuario;
        if (!usuario) return;
        panel.innerHTML = `
            <div>
                <p class="user-name">Hola, <strong>${Utils.esc(usuario.nombre.split(' ')[0])}</strong>${Auth.esStaff() ? ` <span class="role-badge">${usuario.rol === 'duenio' ? 'Dueño' : 'Control'}</span>` : ''}</p>
                <p class="user-points">Tenés <strong>${Utils.numero(usuario.puntos)} puntos</strong></p>
            </div>
            <div class="user-actions">
                <a href="perfil.html" class="btn btn-secundario">Mis reservas</a>
                ${Auth.esStaff() ? '<a href="admin.html" class="btn">Panel de gestión</a>' : ''}
            </div>`;
    }

    function renderBannerPromo() {
        const cfg = Config.get();
        const activa = cfg.descuentoActivo && cfg.descuentoSegundaHora > 0 && cfg.maxHorasReserva >= 2;
        const pr = Booking.promoVigente();
        const host = document.getElementById('aviso-promo');
        host.innerHTML = (pr ? `
            <div class="promo-temporada">
                <div class="promo-temporada-texto">
                    <p class="promo-kicker">Promo de fin de año · ${Utils.esc(pr.cancha.nombre)}</p>
                    <p class="promo-titulo">${Utils.esc(pr.titulo || 'Despedí el año jugando con amigos')}</p>
                    <p class="promo-linea"><span class="tachado">${Utils.moneda(pr.cancha.precioHora)}</span> <strong>${Utils.moneda(pr.precio)}</strong> la hora · ${Utils.esc(textoVigencia(pr))}</p>
                </div>
                <div class="promo-temporada-cierre">
                    <span class="promo-termina">Termina en</span>
                    ${htmlContador()}
                    <button type="button" class="btn btn-navidad btn-sm" data-ir-promo>Ver horarios</button>
                </div>
            </div>` : '')
            + (activa ? `<div class="banner-promo"><strong>Promo:</strong> reservá 2 horas seguidas y la segunda tiene <span class="chip-promo">${cfg.descuentoSegundaHora}% OFF</span></div>` : '');
        if (pr) {
            activarContador(host.querySelector('.contador'), Booking.finPromo(pr));
            host.querySelector('[data-ir-promo]').addEventListener('click', () => irAPromo(pr));
        }
    }

    // ---------- Promo de temporada: aviso grande, cuenta regresiva ----------
    function textoVigencia(pr) {
        const hoy = Utils.hoyISO();
        const hasta = Utils.fechaLarga(pr.hasta).toLowerCase();
        if (pr.desde > hoy) return `para jugar del ${Utils.fechaLarga(pr.desde).toLowerCase()} al ${hasta}`;
        return pr.hasta === hoy ? 'solo por hoy' : `para jugar hasta el ${hasta}`;
    }

    const htmlContador = () => `<div class="contador" role="timer" aria-live="off">
        <span><b data-u="d">0</b><small>días</small></span><span><b data-u="h">00</b><small>horas</small></span>
        <span><b data-u="m">00</b><small>min</small></span><span><b data-u="s">00</b><small>seg</small></span></div>`;

    function activarContador(el, fin) {
        if (!el) return;
        el._fin = fin.getTime();
        contadores.add(el);
        pintarContadores();
        if (!activarContador.reloj) activarContador.reloj = setInterval(pintarContadores, 1000);
    }

    function pintarContadores() {
        const pad = (n) => String(n).padStart(2, '0');
        contadores.forEach((el) => {
            if (!document.body.contains(el)) { contadores.delete(el); return; }
            const resta = Math.max(0, Math.floor((el._fin - Date.now()) / 1000));
            const v = { d: Math.floor(resta / 86400), h: pad(Math.floor(resta / 3600) % 24), m: pad(Math.floor(resta / 60) % 60), s: pad(resta % 60) };
            el.querySelectorAll('[data-u]').forEach((b) => {
                const nuevo = String(v[b.dataset.u]);
                if (b.textContent === nuevo) return;
                b.textContent = nuevo;
                if (b.animate && !UI.sinMovimiento()) b.animate([{ transform: 'translateY(-35%)', opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'ease-out' });
            });
            el.setAttribute('aria-label', `Faltan ${v.d} días, ${v.h} horas y ${v.m} minutos`);
        });
    }

    // Lleva a la tarjeta de la cancha en promo, con el primer día de la promo elegido.
    function irAPromo(pr) {
        const s = estadoDe(pr.canchaId);
        const hoy = Utils.hoyISO();
        if (!Booking.promoEn(pr.canchaId, s.fecha)) { s.fecha = pr.desde > hoy ? pr.desde : hoy; s.hora = null; }
        const ultimo = Utils.sumarDias(hoy, Config.get().diasAnticipacion - 1);
        if (s.fecha > ultimo) s.fecha = ultimo;
        actualizarCard(pr.canchaId);
        const tarjeta = document.querySelector(`[data-cancha="${CSS.escape(pr.canchaId)}"]`);
        tarjeta?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (tarjeta) { tarjeta.classList.remove('resaltar'); void tarjeta.offsetWidth; tarjeta.classList.add('resaltar'); }
        tarjeta?.querySelector('.dias-slider .active')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }

    // Aviso grande al entrar (una vez por visita)
    function mostrarPopupPromo() {
        const pr = Booking.promoVigente();
        if (!pr || sessionStorage.getItem('promoVista') === pr.desde + pr.hasta) return;
        try { sessionStorage.setItem('promoVista', pr.desde + pr.hasta); } catch (_) { /* modo privado */ }
        const ahorro = pr.cancha.precioHora - pr.precio;
        const ctl = UI.modal({
            titulo: pr.titulo || 'Despedí el año jugando con amigos',
            clase: 'modal-promo',
            cuerpo: `
                <div class="promo-precio">
                    <span class="promo-cancha">${Utils.esc(pr.cancha.nombre)}</span>
                    <span class="tachado">${Utils.moneda(pr.cancha.precioHora)}</span>
                    <strong>${Utils.moneda(pr.precio)}</strong><span class="por-hora">por hora</span>
                </div>
                <p class="promo-ahorro">Ahorrás ${Utils.moneda(ahorro)} por hora</p>
                <p class="promo-vigencia">Válida ${Utils.esc(textoVigencia(pr))}. Los horarios de la noche son los primeros en llenarse.</p>
                <p class="promo-termina">La promo termina en</p>
                ${htmlContador()}`,
            botones: [
                { texto: 'Ahora no', clase: 'btn-secundario' },
                { texto: `Reservar ${pr.cancha.tipo || pr.cancha.nombre} con promo`, clase: 'btn-navidad', accion: () => { setTimeout(() => irAPromo(pr), 50); } }
            ]
        });
        activarContador(ctl.el.querySelector('.contador'), Booking.finPromo(pr));
    }

    // Detalles de fiestas (1/12 al 6/1). La paleta la activa el <head> con la clase "fiestas".
    function temporadaFiestas() {
        if (!document.documentElement.classList.contains('fiestas')) return;
        const logo = document.querySelector('.hero-logo');
        if (logo) { logo.src = 'assets/img/marca/logo-navidad-640.webp'; logo.width = 320; logo.height = 350; logo.alt = 'Logo de Un Show Más con gorro de Navidad'; }
        const kicker = document.createElement('p');
        kicker.className = 'hero-fiestas';
        kicker.textContent = 'Felices fiestas';
        document.getElementById('hero-titulo')?.before(kicker);
    }

    function renderReglas() {
        const cfg = Config.get();
        const demo = Config.servidor().modoPago === 'demo';
        const pago = cfg.pagoMercadoPago
            ? `Pagás la seña con Mercado Pago (tarjeta, débito o dinero en cuenta) y el turno queda confirmado al instante.${demo ? ' <span class="chip-demo">Modo demostración: no se cobra dinero real</span>' : ''}`
            : `Transferí la seña y mandá el comprobante dentro de los ${cfg.minutosRetencionTransferencia} minutos.`;
        const reembolso = cfg.politicaReembolso === 'reembolso'
            ? `Si cancelás hasta ${cfg.limiteHorasCancelacion} horas antes, <strong>te devolvemos la seña</strong> automáticamente.`
            : `Podés cancelar hasta ${cfg.limiteHorasCancelacion} horas antes para liberar el horario (la seña no se devuelve).`;
        document.getElementById('lista-reglas').innerHTML = `
            <li><strong>Seña de ${Utils.moneda(cfg.montoSenia)}.</strong> ${pago} El resto se paga en la cancha.${cfg.pagoMercadoPago && cfg.comisionMP ? ` <span class="nota-comision">Al pagar online se suman ${Utils.moneda(cfg.comisionMP)} de comisión de Mercado Pago: la cobra la app, no el complejo.</span>` : ''}</li>
            <li><strong>Cancelaciones:</strong> ${reembolso} Se hace desde <a href="perfil.html">Mis reservas</a>.</li>
            ${cfg.pagoMercadoPago ? `<li><strong>¿No tenés Mercado Pago?</strong> No hace falta cuenta: podés pagar con cualquier tarjeta de débito o crédito. Si igual no podés pagar online, ${cfg.whatsapp ? `<a href="${Utils.esc(Utils.linkWhatsApp(cfg.whatsapp, `Hola, quiero reservar una cancha pero no puedo pagar online.`))}" target="_blank" rel="noopener">escribinos por WhatsApp</a>` : 'escribinos por WhatsApp'} (la respuesta puede demorar un poco).</li>` : ''}
            ${cfg.puntosPorHora > 0 ? `<li><strong>Sumá puntos:</strong> con <a href="login.html?tab=registro">tu cuenta</a> cada hora suma ${cfg.puntosPorHora} puntos.</li>` : ''}`;
        const fijo = document.getElementById('cta-fijo');
        if (cfg.whatsapp) {
            fijo.hidden = false;
            fijo.querySelector('a').href = Utils.linkWhatsApp(cfg.whatsapp, `Hola, quiero un turno fijo semanal en ${cfg.nombreComplejo}.`);
        }
    }

    // ---------- Catálogo ----------
    function estadoDe(canchaId) {
        const hoy = Utils.hoyISO();
        const s = (seleccion[canchaId] ||= { fecha: hoy, hora: null, horas: 1 });
        if (s.fecha < hoy) { s.fecha = hoy; s.hora = null; }
        if (s.horas > Config.get().maxHorasReserva) s.horas = 1;
        return s;
    }

    function renderCatalogo() {
        const contenedor = document.getElementById('catalogo-canchas');
        const canchas = Config.canchasActivas();
        if (!canchas.length) {
            contenedor.innerHTML = '<p class="vacio">Por el momento no hay canchas disponibles para reservar. Escribinos por WhatsApp.</p>';
            return;
        }
        contenedor.innerHTML = canchas.map((c) => `
            <article class="cancha-card" data-cancha="${Utils.esc(c.id)}">
                <div class="cancha-head"><span class="chip">${Utils.esc(c.tipo)}</span><h3>${Utils.esc(c.nombre)}</h3></div>
                <div class="cancha-body"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton corto"></div></div>
            </article>`).join('');
    }

    // anim: { dia: true } al cambiar de día (los horarios entran suave)
    function actualizarCard(canchaId, enfocar = null, anim = {}) {
        const tarjeta = document.querySelector(`[data-cancha="${CSS.escape(canchaId)}"]`);
        const cancha = Config.canchaPorId(canchaId);
        if (!tarjeta || !cancha || !ctx) return;
        const indice = Config.canchasActivas().findIndex((c) => c.id === canchaId);
        const scroll = tarjeta.querySelector('.dias-slider')?.scrollLeft || 0;
        const antes = montosPrevios[canchaId] || null;
        const { html, itemsFeed } = htmlCard(cancha, indice);
        tarjeta.innerHTML = html;
        const slider = tarjeta.querySelector('.dias-slider');
        if (slider) slider.scrollLeft = scroll;
        iniciarFeed(canchaId, itemsFeed);
        if (enfocar) tarjeta.querySelector(enfocar, { preventScroll: true })?.focus({ preventScroll: true });
        if (anim.dia) tarjeta.querySelector('.horarios-grid')?.classList.add('entra');

        // El resumen se despliega y los montos "hacen la cuenta"
        const resumen = tarjeta.querySelector('.resumen');
        if (resumen) {
            const s = estadoDe(canchaId);
            const tramo = Booking.horasConsecutivas(s.hora, s.horas) || [s.hora];
            const p = Booking.calcularPrecio(cancha, tramo.length, s.fecha);
            if (!antes) { resumen.classList.add('entra'); tarjeta.querySelector('.btn-reservar')?.classList.add('listo'); }
            UI.contar(resumen.querySelector('[data-monto="total"]'), p.total, antes ? antes.total : 0);
            UI.contar(resumen.querySelector('[data-monto="saldo"]'), p.saldo, antes ? antes.saldo : 0);
            montosPrevios[canchaId] = { total: p.total, saldo: p.saldo };
        } else {
            delete montosPrevios[canchaId];
        }
    }

    function htmlCard(cancha, indice) {
        const cfg = Config.get();
        const s = estadoDe(cancha.id);
        const hoy = Utils.hoyISO();
        const cerrado = ctx.cerradas.has(s.fecha);

        if (s.hora !== null && Booking.estadoHora(ctx, cancha.id, s.fecha, s.hora) !== 'libre') s.hora = null;

        const dias = Array.from({ length: cfg.diasAnticipacion }, (_, i) => {
            const iso = Utils.sumarDias(hoy, i);
            const etiqueta = i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : Utils.fechaCorta(iso);
            const libres = ctx.cerradas.has(iso) ? 0 : Config.horarios().filter((h) => Booking.estadoHora(ctx, cancha.id, iso, h) === 'libre').length;
            const clases = ['btn-dia', iso === s.fecha ? 'active' : '', ctx.cerradas.has(iso) ? 'cerrado' : '', !libres && !ctx.cerradas.has(iso) ? 'lleno' : ''].join(' ');
            const pie = ctx.cerradas.has(iso) ? 'Cerrado' : libres ? `${libres} libres` : 'Completo';
            const promo = Booking.promoEn(cancha.id, iso) ? '<span class="dia-promo">Promo</span>' : '';
            return `<button type="button" class="${clases}${promo ? ' con-promo' : ''}" data-action="dia" data-fecha="${iso}" aria-pressed="${iso === s.fecha}">${promo}${etiqueta}<small>${pie}</small></button>`;
        }).join('');

        const elegidas = s.hora !== null ? (Booking.horasConsecutivas(s.hora, s.horas) || [s.hora]) : [];
        const horarios = Config.horarios().map((h) => {
            const estado = Booking.estadoHora(ctx, cancha.id, s.fecha, h);
            const hora = Utils.hhmm(h);
            if (estado === 'libre') {
                const marcado = elegidas.includes(h);
                return `<button type="button" class="slot libre${marcado ? ' seleccionado' : ''}" data-action="hora" data-hora="${h}" aria-pressed="${marcado}">${hora}</button>`;
            }
            const texto = { ocupado: 'Ocupado', fijo: 'Turno fijo', academia: 'Academia', reservando: 'Reservando', vencido: 'Pasó', cerrado: 'Cerrado' }[estado];
            return `<button type="button" class="slot ${estado === 'academia' ? 'es-academia' : estado}" disabled aria-label="${hora}, ${texto}">${hora}<small>${texto}</small></button>`;
        }).join('');

        let duracion = '';
        if (cfg.maxHorasReserva > 1) {
            duracion = `<p class="etiqueta-campo">¿Cuánto tiempo?</p><div class="duracion">${Array.from({ length: cfg.maxHorasReserva }, (_, i) => {
                const n = i + 1;
                const promo = cfg.descuentoActivo && n === 2 && cfg.descuentoSegundaHora > 0 ? `<em>2.ª hora -${cfg.descuentoSegundaHora}%</em>` : '';
                return `<button type="button" class="opcion-duracion${s.horas === n ? ' active' : ''}" data-action="horas" data-horas="${n}" aria-pressed="${s.horas === n}">${n} ${n === 1 ? 'hora' : 'horas'}${promo}</button>`;
            }).join('')}</div>`;
        }

        const delDia = ctx.ocupacion.filter((o) => o.cancha_id === cancha.id && o.fecha === s.fecha && o.estado === 'confirmada' && o.nombre_corto)
            .sort((a, b) => a.hora_inicio - b.hora_inicio);
        const itemsFeed = delDia.map((o) => `<div class="feed-item"><span class="avatar" aria-hidden="true">${Utils.esc(o.nombre_corto.charAt(0))}</span><span><strong>${Utils.esc(o.academia ? 'La Academia' : o.nombre_corto)}</strong> ${o.academia ? 'entrena' : 'juega'} a las <strong>${Utils.hhmm(o.hora_inicio)} hs</strong></span></div>`);
        const libresHoy = Config.horarios().filter((h) => Booking.estadoHora(ctx, cancha.id, s.fecha, h) === 'libre').length;
        const feed = itemsFeed.length ? `<div class="feed" data-feed aria-live="off">${itemsFeed[0]}</div>`
            : `<div class="feed feed-vacio">${libresHoy ? '¡Todavía está todo libre este día!' : 'No quedan horarios este día'}</div>`;

        const cuerpo = cerrado
            ? `<div class="aviso-cerrado"><strong>Complejo cerrado</strong><p>${Utils.esc(ctx.cerradas.get(s.fecha) || 'No hay alquileres este día.')} Elegí otra fecha.</p></div>`
            : `<p class="etiqueta-campo">Horarios · ${Utils.esc(Utils.fechaAmigable(s.fecha))}</p>
               ${libresHoy ? `<div class="horarios-grid">${horarios}</div>` : `<div class="horarios-grid">${horarios}</div><p class="hint centrado">Este día está completo. Probá otro día.</p>`}
               ${duracion}
               ${htmlResumen(cancha, s)}
               <button type="button" class="btn btn-block btn-reservar" data-action="reservar"${s.hora !== null ? '' : ' disabled'}>${s.hora !== null ? 'Reservar este turno' : 'Tocá un horario libre'}</button>`;

        const html = `
            <div class="cancha-head tema-${indice % 3}">
                <span class="chip">${Utils.esc(cancha.tipo)}</span>
                <h3>${Utils.esc(cancha.nombre)}</h3>
                ${htmlPrecioCabecera(cancha, s.fecha)}
            </div>
            <div class="cancha-body">
                ${feed}
                <p class="etiqueta-campo">Elegí el día</p>
                <div class="carrusel"><button type="button" class="carrusel-btn prev" data-carrusel="-1" aria-label="Ver días anteriores">‹</button><div class="dias-slider" role="group" aria-label="Días disponibles">${dias}</div><button type="button" class="carrusel-btn next" data-carrusel="1" aria-label="Ver más días">›</button></div>
                ${cuerpo}
            </div>`;
        return { html, itemsFeed };
    }

    function htmlPrecioCabecera(cancha, fecha) {
        const pr = Booking.promoVigente();
        const normal = `<p class="price">${Utils.moneda(cancha.precioHora)}<span> por hora</span></p>`;
        if (!pr || pr.canchaId !== cancha.id) return normal;
        if (Booking.promoEn(cancha.id, fecha)) {
            return `<p class="price"><span class="tachado">${Utils.moneda(cancha.precioHora)}</span> ${Utils.moneda(pr.precio)}<span> por hora</span></p>
                <span class="chip-navidad">Promo de fin de año</span>`;
        }
        return `${normal}<span class="chip-navidad">Promo ${Utils.moneda(pr.precio)} del ${Utils.esc(Utils.fechaCorta(pr.desde))} al ${Utils.esc(Utils.fechaCorta(pr.hasta))}</span>`;
    }

    function htmlResumen(cancha, s) {
        if (s.hora === null) return '';
        const tramo = Booking.horasConsecutivas(s.hora, s.horas) || [s.hora];
        const p = Booking.calcularPrecio(cancha, tramo.length, s.fecha);
        return `
            <dl class="resumen">
                <div><dt>Turno</dt><dd>${Booking.rango({ hora_inicio: tramo[0], horas: tramo.length })}</dd></div>
                <div><dt>Total${p.descuento ? ' <span class="chip-promo chico">promo</span>' : ''}</dt><dd>${p.descuento ? `<span class="tachado">${Utils.moneda(p.lista)}</span> ` : ''}<span data-monto="total">${Utils.moneda(p.total)}</span></dd></div>
                <div><dt>Seña ahora</dt><dd>${Utils.moneda(p.senia)}</dd></div>
                ${p.comision ? `<div><dt>Comisión Mercado Pago</dt><dd>${Utils.moneda(p.comision)}</dd></div>` : ''}
                <div><dt>Resto en la cancha</dt><dd data-monto="saldo">${Utils.moneda(p.saldo)}</dd></div>
            </dl>`;
    }

    function iniciarFeed(canchaId, items) {
        clearInterval(feeds[canchaId]);
        if (items.length < 2) return;
        const el = document.querySelector(`[data-cancha="${CSS.escape(canchaId)}"] [data-feed]`);
        if (!el) return;
        let i = 0;
        feeds[canchaId] = setInterval(() => {
            if (!document.body.contains(el)) { clearInterval(feeds[canchaId]); return; }
            i = (i + 1) % items.length;
            el.innerHTML = items[i];
        }, 4000);
    }

    // ---------- Interacción ----------
    function alHacerClic(evento) {
        const boton = evento.target.closest('[data-action]');
        if (!boton || boton.disabled || !ctx) return;
        const canchaId = boton.closest('[data-cancha]').dataset.cancha;
        const s = estadoDe(canchaId);
        const accion = boton.dataset.action;

        if (accion === 'dia') {
            s.fecha = boton.dataset.fecha;
            s.hora = null;
            UI.tic();
            actualizarCard(canchaId, `[data-action="dia"][data-fecha="${s.fecha}"]`, { dia: true });
        } else if (accion === 'hora') {
            const hora = Number(boton.dataset.hora);
            if (s.hora === hora) {
                s.hora = null;
            } else {
                const v = Booking.validarSeleccion(ctx, { canchaId, fecha: s.fecha, hora, horas: s.horas });
                if (!v.ok) {
                    UI.toast(s.horas > 1 ? `Desde las ${Utils.hhmm(hora)} no hay ${s.horas} horas seguidas libres. Probá con 1 hora u otro horario.` : v.mensaje, 'aviso');
                    return;
                }
                s.hora = hora;
            }
            UI.tic();
            actualizarCard(canchaId, `[data-action="hora"][data-hora="${hora}"]`);
            if (s.hora !== null) document.querySelector(`[data-cancha="${CSS.escape(canchaId)}"] .btn-reservar`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        } else if (accion === 'horas') {
            const horas = Number(boton.dataset.horas);
            s.horas = horas;
            if (s.hora !== null && !Booking.validarSeleccion(ctx, { canchaId, fecha: s.fecha, hora: s.hora, horas }).ok) {
                UI.toast(`Desde las ${Utils.hhmm(s.hora)} no hay ${horas} horas seguidas libres. Elegí otro horario.`, 'aviso');
                s.hora = null;
            }
            UI.tic();
            actualizarCard(canchaId, `[data-action="horas"][data-horas="${horas}"]`);
        } else if (accion === 'reservar') {
            UI.tic(12);
            abrirReserva(canchaId);
        }
    }

    // ---------- Reserva y pago ----------
    function abrirReserva(canchaId) {
        const cfg = Config.get();
        const s = estadoDe(canchaId);
        const v = Booking.validarSeleccion(ctx, { canchaId, fecha: s.fecha, hora: s.hora, horas: s.horas });
        if (!v.ok) { UI.alerta('No se puede reservar', Utils.esc(v.mensaje)); s.hora = null; actualizarCard(canchaId); return; }
        if (!cfg.pagoMercadoPago && !cfg.pagoTransferencia) {
            UI.alerta('Reservas online pausadas', 'Por el momento reservamos solo por WhatsApp.');
            return;
        }
        if (Config.servidor().modoPago === 'sin_servidor') {
            UI.alerta('Sin conexión con el servidor', 'No pudimos conectar con el sistema de pagos. Probá de nuevo en unos minutos o escribinos por WhatsApp.');
            return;
        }

        const usuario = Auth.usuario();
        const guardados = Utils.local.leer('datosCliente', {});
        const p = Booking.calcularPrecio(v.cancha, v.tramo.length, s.fecha);
        const rango = Booking.rango({ hora_inicio: v.tramo[0], horas: v.tramo.length });
        const metodos = [cfg.pagoMercadoPago && 'mercadopago', cfg.pagoTransferencia && 'transferencia'].filter(Boolean);
        const conMP = metodos[0] === 'mercadopago';
        const ahora = conMP ? p.aPagarOnline : p.senia;

        // 1) Quién reserva (si no tiene cuenta, lo primero es cargar sus datos)
        const datos = usuario
            ? `<div class="quien"><span class="avatar" aria-hidden="true">${Utils.esc(Utils.iniciales(usuario.nombre))}</span><div><strong>${Utils.esc(usuario.nombre)}</strong><br><small>${Utils.esc(usuario.telefono)}</small></div></div>`
            : `<p class="paso-titulo">Tus datos</p>
               <div class="form-grid compacto">
                    <div class="field"><label for="r-nombre">Nombre y apellido</label><input type="text" id="r-nombre" autocomplete="name" required maxlength="80" value="${Utils.esc(guardados.nombre || '')}"></div>
                    <div class="field"><label for="r-tel">WhatsApp</label><input type="tel" id="r-tel" autocomplete="tel" inputmode="numeric" required placeholder="Ej: 3794123456" value="${Utils.esc(guardados.telefono || '')}"><small class="ayuda-campo">Con característica, sin 0 ni 15.</small></div>
               </div>`;

        const opciones = metodos.length > 1 ? `
            <fieldset class="metodos"><legend>¿Cómo pagás la seña?</legend>
                <label class="metodo"><input type="radio" name="metodo" value="mercadopago" checked>
                    <span><strong>Mercado Pago</strong><small>Tarjeta, débito o dinero en cuenta. Se confirma al instante.</small></span></label>
                <label class="metodo"><input type="radio" name="metodo" value="transferencia">
                    <span><strong>Transferencia</strong><small>Tenés ${cfg.minutosRetencionTransferencia} min para mandar el comprobante.</small></span></label>
            </fieldset>` : '';

        const politica = cfg.politicaReembolso === 'reembolso'
            ? `Si cancelás hasta ${cfg.limiteHorasCancelacion} hs antes, te devolvemos la seña.`
            : 'La seña no se devuelve si cancelás.';

        // 3) Información del pago, plegada: se abre al tocar
        const info = `
            <details class="info-pago">
                <summary>Cómo funciona el pago</summary>
                <ul>
                    ${conMP ? '<li><strong>Gana quien paga primero:</strong> el turno queda tuyo apenas se acredita el pago.</li>' : ''}
                    ${conMP && p.comision ? `<li><strong>Comisión de ${Utils.moneda(p.comision)}:</strong> ${Booking.TEXTO_COMISION.charAt(0).toLowerCase() + Booking.TEXTO_COMISION.slice(1)}</li>` : ''}
                    ${conMP ? '<li><strong>No necesitás cuenta de Mercado Pago:</strong> podés pagar con cualquier tarjeta de débito o crédito.</li>' : ''}
                    <li><strong>Cancelaciones:</strong> ${politica} Se cancela desde Mis reservas, hasta ${cfg.limiteHorasCancelacion} hs antes.</li>
                    ${conMP && cfg.whatsapp ? `<li>¿No podés pagar online? <a href="${Utils.esc(Utils.linkWhatsApp(cfg.whatsapp, `Hola, quiero reservar ${v.cancha.nombre} el ${Utils.fechaLarga(s.fecha)} de ${rango}, pero no puedo pagar online.`))}" target="_blank" rel="noopener">Reservá por WhatsApp</a> (puede demorar un poco más).</li>` : ''}
                    ${!usuario ? '<li>¿Tenés cuenta? <a href="login.html?next=index.html">Ingresá</a> y sumá puntos.</li>' : ''}
                </ul>
            </details>`;

        const ctlReserva = UI.modal({
            titulo: 'Confirmá tu turno',
            clase: 'modal-reserva',
            cuerpo: `
                <div class="ticket-mini">
                    <strong>${Utils.esc(v.cancha.nombre)}${p.promo ? ' <span class="chip-navidad chico">Promo</span>' : ''}</strong>
                    <span>${Utils.esc(Utils.fechaAmigable(s.fecha))}${Utils.diferenciaDias(Utils.hoyISO(), s.fecha) > 1 ? '' : ` (${Utils.esc(Utils.fechaCorta(s.fecha))})`} · ${rango}</span>
                </div>
                ${datos}
                <div class="pago-box">
                    <div class="pago-ahora">
                        <span>Pagás ahora</span>
                        <strong>${Utils.moneda(ahora)}</strong>
                        <small>${conMP && p.comision ? `Seña ${Utils.moneda(p.senia)} + ${Utils.moneda(p.comision)} Mercado Pago` : 'Seña'}</small>
                    </div>
                    <div class="pago-cancha">
                        <span>En la cancha</span>
                        <strong>${Utils.moneda(p.saldo)}</strong>
                        <small>Total del turno ${Utils.moneda(p.total)}${p.promo ? ' (con promo)' : ''}</small>
                    </div>
                </div>
                ${opciones}
                <p class="hint politica-corta">${politica}</p>
                ${info}
                <p id="r-error" class="error-msg" role="alert" hidden></p>`,
            botones: [
                { texto: 'Volver', clase: 'btn-secundario' },
                {
                    texto: metodos[0] === 'mercadopago' ? `Pagar ${Utils.moneda(p.aPagarOnline)} con Mercado Pago` : 'Reservar y transferir',
                    clase: metodos[0] === 'mercadopago' ? 'btn-mp' : '',
                    accion: (ctl, boton) => confirmar(ctl, boton, { canchaId, fecha: s.fecha, hora: s.hora, horas: v.tramo.length })
                }
            ]
        });
        ctlReserva.el.scrollTop = 0; // que se vea desde arriba (el foco cae en los botones de abajo)
    }

    async function confirmar(ctl, boton, turno) {
        const usuario = Auth.usuario();
        const error = ctl.el.querySelector('#r-error');
        const metodo = ctl.el.querySelector('input[name="metodo"]:checked')?.value || (Config.get().pagoMercadoPago ? 'mercadopago' : 'transferencia');
        const nombre = usuario ? usuario.nombre : ctl.el.querySelector('#r-nombre').value.trim();
        const telefono = usuario ? usuario.telefono : Utils.digitos(ctl.el.querySelector('#r-tel').value);

        const mostrar = (m) => { error.textContent = m; error.hidden = !m; };
        if (!usuario) {
            if (nombre.length < 2 || !nombre.includes(' ')) { mostrar('Escribí tu nombre y apellido.'); ctl.el.querySelector('#r-nombre').focus(); return false; }
            if (telefono.length < 8 || telefono.length > 13) { mostrar('Revisá el WhatsApp: con característica, sin 0 ni 15 (ej: 3415551234).'); ctl.el.querySelector('#r-tel').focus(); return false; }
            Utils.local.guardar('datosCliente', { nombre, telefono });
        }
        mostrar('');

        try {
            const r = await UI.conBoton(boton, 'Reservando…', () => Db.api('reservar', { ...turno, hora: Utils.hhmm(turno.hora), nombre, telefono, metodo }));
            Booking.recordar(r.reserva.id, r.token);
            seleccion[turno.canchaId].hora = null;
            const destino = Booking.linkReserva(r.reserva, r.token);

            if (r.pago.modo === 'mercadopago' && r.pago.url) {
                ctl.cerrar();
                UI.modal({ titulo: 'Te llevamos a Mercado Pago', cuerpo: '<div class="spinner" aria-hidden="true"></div><p class="centrado">Tu turno está guardado. Completá el pago para confirmarlo.</p>', cerrable: false });
                location.href = r.pago.url;
            } else if (r.pago.modo === 'demo') {
                ctl.cerrar();
                pagoDemo(r.reserva, r.token, destino);
            } else {
                location.href = destino;
            }
        } catch (e) {
            mostrar(e.message);
            refrescar();
        }
        return false;
    }

    // Pantalla de pago simulada (solo mientras no esté conectada la cuenta real de Mercado Pago)
    function pagoDemo(reserva, token, destino) {
        UI.modal({
            titulo: 'Pago de demostración',
            cerrable: false,
            cuerpo: `
                <div class="mp-demo">
                    <div class="mp-demo-marca">Mercado Pago <span>DEMO</span></div>
                    <p class="mp-demo-monto">${Utils.moneda(reserva.monto_senia + (reserva.cargo_servicio || 0))}</p>
                    <p class="muted centrado">Seña ${Utils.moneda(reserva.monto_senia)}${reserva.cargo_servicio ? ` + comisión ${Utils.moneda(reserva.cargo_servicio)}` : ''} · ${Utils.esc(reserva.cancha_nombre)}</p>
                </div>
                <p class="hint centrado">El sistema todavía no tiene conectada la cuenta de Mercado Pago del complejo, así que este pago es <strong>simulado</strong>: no se cobra dinero. Cuando se conecte, acá se abre el checkout real.</p>`,
            botones: [
                { texto: 'Abandonar pago', clase: 'btn-secundario', accion: () => { location.href = `${destino}&abandono=1`; return false; } },
                {
                    texto: 'Simular pago aprobado', clase: 'btn-mp',
                    accion: async (ctl, boton) => {
                        try {
                            await UI.conBoton(boton, 'Procesando…', () => Db.api('pago-demo', { id: reserva.id, token }));
                            location.href = `${destino}&nuevo=1`;
                        } catch (e) {
                            UI.toast(e.message, 'error');
                        }
                        return false;
                    }
                }
            ]
        });
    }
})();
