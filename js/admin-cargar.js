// js/admin-cargar.js - "Cargar turno": reservas que llegan por WhatsApp, teléfono o en persona.
// Pensado para usarse rápido en computadora y en celular: se toca cancha, día y horario libre, y listo.
// Al guardar ofrece mandarle la confirmación al cliente por WhatsApp con el link de su comprobante.

const AdminCargar = (() => {
    const $ = (id) => document.getElementById(id);
    const SEMANAS = 2;
    const estado = { cancha: null, fecha: null, hora: null, horas: 1 };
    let ctx = null;
    let conocidos = [];
    let precarga = null;

    // Abre la sección con datos ya cargados (desde la grilla o desde un cliente)
    function abrir(datos = {}) {
        precarga = datos;
        Admin.activar('cargar');
    }

    async function render() {
        const canchas = Config.canchasActivas();
        $('cg-listo').hidden = true;
        $('form-cargar').hidden = false;

        if (precarga) {
            const p = precarga;
            precarga = null;
            if (p.cancha) estado.cancha = p.cancha;
            if (p.fecha) estado.fecha = p.fecha;
            estado.hora = p.hora ?? null;
            estado.horas = 1;
            if (p.nombre !== undefined) $('cg-nombre').value = p.nombre;
            if (p.telefono !== undefined) $('cg-tel').value = p.telefono;
        }
        if (!estado.cancha || !canchas.some((c) => c.id === estado.cancha)) estado.cancha = canchas[0]?.id || null;
        if (!estado.fecha || estado.fecha < Utils.hoyISO()) estado.fecha = Utils.hoyISO();

        renderCanchas();
        renderDias();
        await cargarHorarios();
        Admin.cargarClientesConocidos().then((lista) => {
            conocidos = lista;
            $('cg-clientes').innerHTML = lista.map((c) => `<option value="${Utils.esc(c.cliente_nombre)}" label="${Utils.esc(c.cliente_telefono)}"></option>`).join('');
        }).catch(() => {});
        if (!$('cg-nombre').value) $('cg-nombre').focus({ preventScroll: true });
    }

    function renderCanchas() {
        $('cg-canchas').innerHTML = Config.canchasActivas().map((c) =>
            `<button type="button" class="chip-elegir${c.id === estado.cancha ? ' active' : ''}" data-cancha="${Utils.esc(c.id)}" aria-pressed="${c.id === estado.cancha}">${Utils.esc(c.nombre)}</button>`).join('')
            || '<p class="vacio">No hay canchas activas.</p>';
    }

    // Calendario de 2 semanas (lunes a domingo): todo a la vista, sin barras de desplazamiento.
    function renderDias() {
        const hoy = Utils.hoyISO();
        const offset = (Utils.diaSemana(hoy) + 6) % 7; // 0 = lunes
        const inicio = Utils.sumarDias(hoy, -offset);
        $('cg-dias').innerHTML = Array.from({ length: SEMANAS * 7 }, (_, i) => {
            const iso = Utils.sumarDias(inicio, i);
            const dia = Number(iso.slice(8));
            if (iso < hoy) return `<span class="dia-cal pasado" aria-hidden="true">${dia}</span>`;
            const etiqueta = iso === hoy ? 'Hoy' : Utils.fechaLarga(iso);
            return `<button type="button" class="dia-cal${iso === estado.fecha ? ' active' : ''}${iso === hoy ? ' hoy' : ''}" data-fecha="${iso}" aria-pressed="${iso === estado.fecha}" aria-label="${Utils.esc(etiqueta)}">${dia}${iso === hoy ? '<small>hoy</small>' : ''}</button>`;
        }).join('');
    }

    async function cargarHorarios() {
        $('cg-horas').innerHTML = '<div class="skeleton"></div>';
        try {
            ctx = await Booking.cargarContexto(estado.fecha, estado.fecha);
        } catch (e) {
            $('cg-horas').innerHTML = `<p class="vacio">${Utils.esc(e.message)}</p>`;
            return;
        }
        if (estado.hora !== null && Booking.estadoHora(ctx, estado.cancha, estado.fecha, estado.hora) !== 'libre') estado.hora = null;
        renderHorarios();
    }

    function renderHorarios() {
        const cfg = Config.get();
        if (ctx.cerradas.has(estado.fecha)) {
            $('cg-horas').innerHTML = `<p class="aviso-cerrado"><strong>El complejo está cerrado ese día.</strong> ${Utils.esc(ctx.cerradas.get(estado.fecha) || '')}</p>`;
            $('cg-duracion').innerHTML = '';
            renderResumen();
            return;
        }
        const tramo = estado.hora !== null ? (Booking.horasConsecutivas(estado.hora, estado.horas) || [estado.hora]) : [];
        $('cg-horas').innerHTML = Config.horarios().map((h) => {
            const e = Booking.estadoHora(ctx, estado.cancha, estado.fecha, h);
            if (e === 'libre') {
                const marcado = tramo.includes(h);
                return `<button type="button" class="slot libre${marcado ? ' seleccionado' : ''}" data-hora="${h}" aria-pressed="${marcado}">${Utils.hhmm(h)}</button>`;
            }
            const texto = { ocupado: 'Ocupado', fijo: 'Fijo', reservando: 'Ocupado', vencido: 'Pasó' }[e] || '';
            return `<button type="button" class="slot ${e}" disabled>${Utils.hhmm(h)}<small>${texto}</small></button>`;
        }).join('');
        $('cg-duracion').innerHTML = cfg.maxHorasReserva > 1
            ? Array.from({ length: cfg.maxHorasReserva }, (_, i) => `<button type="button" class="opcion-duracion${estado.horas === i + 1 ? ' active' : ''}" data-horas="${i + 1}" aria-pressed="${estado.horas === i + 1}">${i + 1} hora${i ? 's' : ''}</button>`).join('')
            : '';
        renderResumen();
    }

    function calculo() {
        const cancha = Config.canchaPorId(estado.cancha);
        if (!cancha || estado.hora === null) return null;
        const p = Booking.calcularPrecio(cancha, estado.horas);
        const tipo = $('cg-pago').value;
        const pagado = tipo === 'senia' ? p.senia : tipo === 'otro' ? Math.min(Math.max(0, Number($('cg-monto').value) || 0), p.total) : 0;
        return { cancha, total: p.total, senia: p.senia, pagado, resta: p.total - pagado };
    }

    function renderResumen() {
        const tipo = $('cg-pago').value;
        $('cg-monto-campo').hidden = tipo !== 'otro';
        document.querySelectorAll('#cg-pago-opciones [data-pago]').forEach((b) => {
            b.classList.toggle('active', b.dataset.pago === tipo);
            b.setAttribute('aria-pressed', String(b.dataset.pago === tipo));
        });
        const c = calculo();
        const seniaBtn = document.querySelector('#cg-pago-opciones [data-pago="senia"]');
        seniaBtn.textContent = c ? `Pagó la seña (${Utils.moneda(c.senia)})` : 'Pagó la seña';
        $('cg-resumen').innerHTML = c
            ? `<strong>${Utils.esc(c.cancha.nombre)}</strong> · ${Utils.esc(Utils.fechaAmigable(estado.fecha))} · ${Booking.rango({ hora_inicio: estado.hora, horas: estado.horas })}<br>
               Total ${Utils.moneda(c.total)} · Pagó ${Utils.moneda(c.pagado)} · <strong>Resta ${Utils.moneda(c.resta)}</strong>`
            : 'Elegí un horario libre.';
        $('cg-guardar').disabled = !c;
    }

    async function guardar() {
        const error = $('cg-error');
        const mostrar = (m) => { error.textContent = m; error.hidden = !m; };
        const nombre = $('cg-nombre').value.trim();
        const telefono = Utils.digitos($('cg-tel').value);
        if (nombre.length < 2) { mostrar('Escribí el nombre de quien reserva.'); $('cg-nombre').focus(); return; }
        if (telefono && (telefono.length < 8 || telefono.length > 13)) { mostrar('Revisá el WhatsApp: con característica, sin 0 ni 15.'); $('cg-tel').focus(); return; }
        const c = calculo();
        if (!c) { mostrar('Elegí un horario libre.'); return; }
        mostrar('');

        const notas = ['Cargado desde el panel', $('cg-notas').value.trim()].filter(Boolean).join('. ');
        let r;
        try {
            r = await UI.conBoton($('cg-guardar'), 'Guardando…', () => Db.rpc('crear_reserva', { p: {
                cancha_id: estado.cancha, fecha: estado.fecha, hora: Utils.hhmm(estado.hora), horas: estado.horas,
                nombre, telefono, metodo: 'manual', senia: c.pagado, notas
            } }));
        } catch (e) {
            mostrar(e.message);
            cargarHorarios();
            return;
        }
        Admin.olvidarClientes();
        mostrarListo(r, c);
        Admin.refrescar();
    }

    function mostrarListo(r, c) {
        const cfg = Config.get();
        const link = `${location.origin}/${Booking.linkReserva(r, r.token)}`;
        const mensaje = `¡Hola ${r.cliente_nombre.split(' ')[0]}! Te confirmamos tu turno en ${cfg.nombreComplejo} ⚽\n`
            + `📅 ${Utils.fechaLarga(r.fecha)}, de ${Booking.rango(r)}\n🏟️ ${r.cancha_nombre}\n`
            + (c.pagado ? `💵 Seña recibida: ${Utils.moneda(c.pagado)}\n` : '')
            + `💰 Resto a pagar en la cancha: ${Utils.moneda(c.resta)}\n`
            + `Tu comprobante: ${link}`;
        const wa = r.cliente_telefono ? Utils.linkWhatsApp(r.cliente_telefono, mensaje) : '';

        $('form-cargar').hidden = true;
        $('cg-listo').hidden = false;
        $('cg-listo').innerHTML = `
            <div class="estado-hero tono-ok"><div class="estado-icono" aria-hidden="true">✓</div><h3>Turno guardado</h3>
            <p>${Utils.esc(r.cliente_nombre)} · ${Utils.esc(r.cancha_nombre)} · ${Utils.esc(Utils.fechaAmigable(r.fecha))} · ${Booking.rango(r)}</p></div>
            <div class="acciones-reserva">
                ${wa ? `<a class="btn btn-whatsapp" href="${Utils.esc(wa)}" target="_blank" rel="noopener">Mandarle la confirmación por WhatsApp</a>` : '<p class="hint">No cargaste WhatsApp, así que no se puede mandar la confirmación.</p>'}
                <button type="button" class="btn btn-secundario" data-copiar-link>Copiar link del comprobante</button>
            </div>
            <div class="acciones-reserva">
                <button type="button" class="btn" data-otro>Cargar otro turno</button>
                <button type="button" class="btn btn-secundario" data-ver-grilla>Ver en la grilla</button>
            </div>`;
        $('cg-listo').querySelector('[data-copiar-link]').addEventListener('click', async (e) => {
            e.target.textContent = (await Utils.copiar(link)) ? '¡Link copiado!' : link;
        });
        $('cg-listo').querySelector('[data-otro]').addEventListener('click', () => {
            $('form-cargar').reset();
            $('cg-pago').value = '0';
            estado.hora = null;
            estado.horas = 1;
            render();
        });
        $('cg-listo').querySelector('[data-ver-grilla]').addEventListener('click', () => Admin.activar('grilla'));
        $('cg-listo').scrollIntoView({ block: 'start', behavior: 'smooth' });
    }

    document.addEventListener('DOMContentLoaded', () => {
        if (!$('form-cargar')) return;
        $('cg-canchas').addEventListener('click', (e) => {
            const b = e.target.closest('[data-cancha]');
            if (!b) return;
            estado.cancha = b.dataset.cancha;
            renderCanchas();
            renderHorarios();
        });
        $('cg-dias').addEventListener('click', (e) => {
            const b = e.target.closest('[data-fecha]');
            if (!b) return;
            estado.fecha = b.dataset.fecha;
            estado.hora = null;
            renderDias();
            cargarHorarios();
        });
        $('cg-horas').addEventListener('click', (e) => {
            const b = e.target.closest('[data-hora]');
            if (!b || b.disabled) return;
            const h = Number(b.dataset.hora);
            if (estado.hora === h) { estado.hora = null; renderHorarios(); return; }
            const v = Booking.validarSeleccion(ctx, { canchaId: estado.cancha, fecha: estado.fecha, hora: h, horas: estado.horas });
            if (!v.ok) { UI.toast(estado.horas > 1 ? `Desde las ${Utils.hhmm(h)} no hay ${estado.horas} horas seguidas libres.` : v.mensaje, 'aviso'); return; }
            estado.hora = h;
            renderHorarios();
        });
        $('cg-duracion').addEventListener('click', (e) => {
            const b = e.target.closest('[data-horas]');
            if (!b) return;
            estado.horas = Number(b.dataset.horas);
            if (estado.hora !== null && !Booking.validarSeleccion(ctx, { canchaId: estado.cancha, fecha: estado.fecha, hora: estado.hora, horas: estado.horas }).ok) {
                UI.toast(`Desde las ${Utils.hhmm(estado.hora)} no hay ${estado.horas} horas seguidas libres. Elegí otro horario.`, 'aviso');
                estado.hora = null;
            }
            renderHorarios();
        });
        $('cg-pago-opciones').addEventListener('click', (e) => {
            const b = e.target.closest('[data-pago]');
            if (!b) return;
            $('cg-pago').value = b.dataset.pago;
            renderResumen();
            if (b.dataset.pago === 'otro') $('cg-monto').focus();
        });
        $('cg-monto').addEventListener('input', renderResumen);
        $('cg-nombre').addEventListener('change', () => {
            const c = conocidos.find((x) => x.cliente_nombre === $('cg-nombre').value);
            if (c && !$('cg-tel').value) $('cg-tel').value = c.cliente_telefono;
        });
        $('form-cargar').addEventListener('submit', (e) => { e.preventDefault(); guardar(); });
    });

    // Al refrescarse el panel (cada minuto o cuando entra una reserva) solo se actualizan los horarios libres.
    const refrescar = () => { if (!$('form-cargar').hidden && estado.cancha) cargarHorarios(); };
    Admin.registrar('cargar', { render, refrescar });
    return { abrir };
})();
