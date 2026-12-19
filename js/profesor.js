// js/profesor.js - Panel del profesor de la Academia (rol "profesor"; el dueño también entra).
// Alumnos (ficha, horario, estado, WhatsApp), asistencia por clase, cuotas del mes y resumen.
// La seguridad la pone la base (RLS: es_academia()); esto solo arma la pantalla.

const Profesor = (() => {
    const $ = (id) => document.getElementById(id);
    const esc = Utils.esc;
    const ACT = { escuelita: 'Escuelita', pretemporada: 'Pretemporada' };
    const HOR = { manana: 'Mañana', tarde: 'Tarde' };
    const PREF = { manana: 'Mañana', tarde: 'Tarde', indistinto: 'Me da igual' };
    const GEN = { femenino: 'Femenino', masculino: 'Masculino' };
    const ESTADO = {
        inscripto: ['Nuevo, sin contactar', 'badge-pendiente'],
        contactado: ['Contactado', 'badge-pendiente'],
        activo: ['Alumno activo', 'badge-activa'],
        baja: ['Baja', 'badge-cancelada']
    };
    const METODO = { efectivo: 'Efectivo', transferencia: 'Transferencia', otro: 'Otro' };

    let alumnos = [];
    let pagos = [];
    let asistencias = [];
    let tab = 'alumnos';
    const f = { act: '', hor: '', buscar: '', pagina: 1, asAct: 'escuelita', asHor: '', cuVer: '', cuPagina: 1 };
    let marcas = {};          // asistencia en edición: id -> true/false

    const mesActual = () => Utils.hoyISO().slice(0, 7);
    const periodo = (mes) => `${mes}-01`;
    const nombreMes = (mes) => Utils.capitalizar(new Date(`${mes}-15T12:00:00Z`).toLocaleDateString('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' }));
    // Opciones de mes: el que viene y los últimos 12 (en castellano)
    function opcionesMes(elegido) {
        const res = [];
        for (let i = -1; i < 12; i++) {
            const d = new Date(`${mesActual()}-15T12:00:00Z`);
            d.setUTCMonth(d.getUTCMonth() - i);
            const m = d.toISOString().slice(0, 7);
            res.push(`<option value="${m}"${m === elegido ? ' selected' : ''}>${esc(nombreMes(m))}</option>`);
        }
        return res.join('');
    }
    const edad = (a) => Escuela.edad(a.fecha_nacimiento);
    const vigentes = () => alumnos.filter((a) => a.estado !== 'baja');
    const pagoDe = (id, mes) => pagos.find((p) => p.inscripcion_id === id && p.periodo === periodo(mes));
    const saludoDe = (a) => (a.tutor_nombre ? a.tutor_nombre.split(' ')[0] : a.nombre.split(' ')[0]);

    function asistenciaDe(id, dias = 30) {
        const desde = Utils.sumarDias(Utils.hoyISO(), -dias);
        const regs = asistencias.filter((x) => x.inscripcion_id === id && x.fecha >= desde);
        return { vino: regs.filter((x) => x.presente).length, total: regs.length };
    }

    // ---------- Datos ----------
    async function cargar() {
        const desde = Utils.sumarDias(Utils.hoyISO(), -200);
        [alumnos, pagos, asistencias] = await Promise.all([
            Db.todas(() => Db.sb.from('inscripciones').select('*').order('apellido').order('nombre')),
            Db.todas(() => Db.sb.from('academia_pagos').select('*').order('fecha', { ascending: false })),
            Db.todas(() => Db.sb.from('academia_asistencias').select('*').gte('fecha', desde))
        ]);
    }

    async function recargar() {
        try { await cargar(); } catch (e) { UI.toast(e.message, 'error'); return; }
        pintar();
    }

    function pintar() {
        pintarKpis();
        if (tab === 'alumnos') pintarAlumnos();
        else if (tab === 'asistencia') pintarAsistencia();
        else if (tab === 'cuotas') pintarCuotas();
        else pintarResumen();
    }

    // ---------- Resumen de arriba ----------
    function pintarKpis() {
        const v = vigentes();
        const activos = v.filter((a) => a.estado === 'activo');
        const mes = mesActual();
        const delMes = pagos.filter((p) => p.periodo === periodo(mes));
        const nuevos = v.filter((a) => a.estado === 'inscripto').length;
        const desde = Utils.sumarDias(Utils.hoyISO(), -30);
        const regs = asistencias.filter((x) => x.fecha >= desde);
        const pct = regs.length ? Math.round((regs.filter((x) => x.presente).length / regs.length) * 100) : null;
        const kpi = (valor, etiqueta, extra = '', delta = '') => `<div class="kpi ${extra}"><strong>${valor}</strong><span>${etiqueta}</span>${delta}</div>`;
        $('profe-kpis').innerHTML =
            kpi(activos.length, 'Alumnos activos', '', `<em class="delta">${v.length} anotados en total</em>`) +
            kpi(nuevos, 'Nuevos sin contactar', nuevos ? 'kpi-alerta' : '') +
            kpi(Utils.moneda(delMes.reduce((s, p) => s + p.monto, 0)), `Cuotas de ${nombreMes(mes).split(' ')[0].toLowerCase()}`, '', `<em class="delta">${delMes.length} de ${activos.length} pagaron</em>`) +
            kpi(pct === null ? '—' : `${pct}%`, 'Asistencia últimos 30 días');
    }

    // ---------- Alumnos ----------
    function filtrarAlumnos() {
        const t = f.buscar.trim().toLowerCase();
        return vigentes().filter((a) => (!f.act || a.actividad === f.act)
            && (!f.hor || (f.hor === 'sin' ? !a.horario : a.horario === f.hor))
            && (!t || [a.nombre, a.apellido, `${a.nombre} ${a.apellido}`, a.dni, a.telefono, a.tutor_nombre].some((x) => String(x || '').toLowerCase().includes(t))));
    }

    function pintarAlumnos() {
        const lista = filtrarAlumnos();
        const caja = $('pa-lista');
        if (!lista.length) { caja.innerHTML = `<p class="vacio">${alumnos.length ? 'No hay alumnos con estos filtros.' : 'Todavía no hay inscriptos.'}</p>`; return; }
        const mes = mesActual();
        const pag = UI.paginador({ total: lista.length, pagina: f.pagina, porPagina: 25, etiqueta: 'alumnos' });
        f.pagina = pag.pagina;
        caja.innerHTML = `<table class="tabla tabla-clic">
            <thead><tr><th>Alumno</th><th>Actividad</th><th>Cuota del mes</th><th>Asistencia</th><th>Estado</th><th>Contacto</th></tr></thead>
            <tbody>${lista.slice(pag.desde, pag.hasta).map((a) => {
                const e = ESTADO[a.estado] || ESTADO.inscripto;
                const p = pagoDe(a.id, mes);
                const cuota = p ? `<span class="mini mini-verde">✓ Pagó</span>` : a.estado === 'activo' ? '<span class="mini mini-rojo">Debe</span>' : '<small class="muted">Todavía no</small>';
                const as = asistenciaDe(a.id);
                const wa = Utils.linkWhatsApp(a.telefono, `Hola ${saludoDe(a)}, te escribimos de la Academia ${Config.get().nombreComplejo}.`);
                return `<tr data-alumno="${esc(a.id)}" tabindex="0">
                    <td data-label="Alumno"><strong>${esc(a.apellido)}, ${esc(a.nombre)}</strong><br><small>${a.genero ? `${GEN[a.genero]} · ` : ''}${edad(a)} años${a.lesion ? ' · <b class="profe-lesion">Lesión</b>' : ''}</small></td>
                    <td data-label="Actividad">${esc(ACT[a.actividad])}<br><small>${a.horario ? `Horario: ${HOR[a.horario]}` : `Prefiere: ${esc(PREF[a.turno_preferido] || '')}`}</small></td>
                    <td data-label="Cuota del mes">${cuota}</td>
                    <td data-label="Asistencia">${as.total ? `${as.vino} de ${as.total}` : '<small class="muted">Sin clases</small>'}</td>
                    <td data-label="Estado"><span class="badge ${e[1]}">${e[0]}</span></td>
                    <td data-label="Contacto" class="celda-acciones">${wa ? `<a class="btn btn-whatsapp btn-sm" href="${esc(wa)}" target="_blank" rel="noopener" data-no-ficha>WhatsApp</a>` : esc(a.telefono)}</td>
                </tr>`;
            }).join('')}</tbody></table>${pag.html}`;
    }

    function ficha(id) {
        const a = alumnos.find((x) => x.id === id);
        if (!a) return;
        const fila = (k, v) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '');
        const susPagos = pagos.filter((p) => p.inscripcion_id === id).sort((x, y) => y.periodo.localeCompare(x.periodo));
        const as = asistenciaDe(id, 200);
        const sel = (idSel, opciones, valor) => `<select id="${idSel}">${Object.entries(opciones).map(([k, t]) => `<option value="${k}"${k === (valor || '') ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
        const wa = Utils.linkWhatsApp(a.telefono, `Hola ${saludoDe(a)}, te escribimos de la Academia ${Config.get().nombreComplejo}.`);
        const mes = mesActual();
        UI.modal({
            titulo: `${a.nombre} ${a.apellido}`,
            cuerpo: `<dl class="ticket-datos compacto">
                ${fila('Actividad', esc(ACT[a.actividad]))}
                ${fila('Categoría', esc(GEN[a.genero] || 'Sin dato'))}
                ${fila('Edad', `${edad(a)} años (${esc(a.fecha_nacimiento.split('-').reverse().join('/'))})`)}
                ${fila('DNI', esc(a.dni))}
                ${fila('WhatsApp', esc(a.telefono))}
                ${a.tutor_nombre ? fila('Adulto responsable', esc(`${a.tutor_nombre} (${a.tutor_vinculo || ''})`)) : ''}
                ${fila('Lesión o problema de salud', a.lesion ? `<b class="profe-lesion">${esc(a.lesion_detalle || 'Sí')}</b>` : 'No')}
                ${fila('Emergencia', esc(`${a.emergencia_nombre} · ${a.emergencia_telefono}`))}
                ${fila('Horario que prefiere', esc(PREF[a.turno_preferido] || ''))}
                ${fila('Asistencia', as.total ? `Vino a ${as.vino} de ${as.total} clases` : 'Todavía sin clases registradas')}
                ${fila('Cuotas pagas', susPagos.length ? susPagos.map((p) => esc(nombreMes(p.periodo.slice(0, 7)))).join(', ') : 'Ninguna todavía')}
            </dl>
            <div class="form-grid cols-2 profe-ficha-form">
                <div class="field"><label for="fa-estado">Estado</label>${sel('fa-estado', { inscripto: 'Nuevo, sin contactar', contactado: 'Contactado', activo: 'Alumno activo (ya viene)', baja: 'Baja' }, a.estado)}</div>
                <div class="field"><label for="fa-horario">Horario asignado</label>${sel('fa-horario', { '': 'Sin asignar', manana: 'Mañana', tarde: 'Tarde' }, a.horario)}</div>
            </div>
            <div class="field"><label for="fa-notas">Notas</label><input type="text" id="fa-notas" maxlength="300" value="${esc(a.notas || '')}" placeholder="Ej: viene con el hermano, posición, objetivos"></div>`,
            botones: [
                ...(wa ? [{ texto: 'WhatsApp', clase: 'btn-whatsapp', accion: () => { window.open(wa, '_blank', 'noopener'); return false; } }] : []),
                ...(!pagoDe(a.id, mes) ? [{ texto: `Cobrar ${nombreMes(mes).split(' ')[0].toLowerCase()}`, clase: 'btn-secundario', accion: () => { setTimeout(() => registrarPago(a, mes), 0); } }] : []),
                { texto: 'Guardar', accion: (c, b) => guardarFicha(a, c, b) }
            ]
        });
    }

    async function guardarFicha(a, ctl, boton) {
        const cambios = {
            estado: ctl.el.querySelector('#fa-estado').value,
            horario: ctl.el.querySelector('#fa-horario').value || null,
            notas: ctl.el.querySelector('#fa-notas').value.trim()
        };
        return UI.conBoton(boton, 'Guardando…', async () => {
            try {
                await Db.q(Db.sb.from('inscripciones').update(cambios).eq('id', a.id));
                UI.toast('Ficha actualizada.');
                ctl.cerrar();
                recargar();
            } catch (e) { UI.toast(e.message, 'error'); }
            return false;
        });
    }

    // ---------- Cobro de cuota ----------
    function registrarPago(a, mes) {
        UI.modal({
            titulo: `Cuota de ${a.nombre} ${a.apellido}`,
            cuerpo: `<div class="form-grid cols-2">
                <div class="field"><label for="rp-mes">Mes que paga</label><select id="rp-mes">${opcionesMes(mes)}</select></div>
                <div class="field"><label for="rp-monto">Monto</label><input type="number" id="rp-monto" inputmode="numeric" min="0" step="500" value="${Escuela.MENSUALIDAD}"></div>
                <div class="field"><label for="rp-metodo">Cómo pagó</label><select id="rp-metodo">${Object.entries(METODO).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>
                <div class="field"><label for="rp-fecha">Fecha del cobro</label><input type="date" id="rp-fecha" value="${Utils.hoyISO()}" max="${Utils.hoyISO()}"></div>
            </div>
            <div class="field"><label for="rp-notas">Nota (opcional)</label><input type="text" id="rp-notas" maxlength="200" placeholder="Ej: descuento por hermano"></div>`,
            botones: [
                { texto: 'Volver', clase: 'btn-secundario' },
                { texto: 'Registrar cobro', accion: (c, b) => guardarPago(a, c, b) }
            ]
        });
    }

    async function guardarPago(a, ctl, boton) {
        const q = (s) => ctl.el.querySelector(s).value;
        const mes = q('#rp-mes');
        const monto = Math.round(Number(q('#rp-monto')));
        if (!/^\d{4}-\d{2}$/.test(mes)) { UI.toast('Elegí el mes.', 'error'); return false; }
        if (!Number.isFinite(monto) || monto < 0) { UI.toast('Revisá el monto.', 'error'); return false; }
        return UI.conBoton(boton, 'Guardando…', async () => {
            try {
                await Db.q(Db.sb.from('academia_pagos').insert({
                    inscripcion_id: a.id, periodo: periodo(mes), monto, metodo: q('#rp-metodo'), fecha: q('#rp-fecha') || Utils.hoyISO(), notas: q('#rp-notas').trim() || null
                }));
                if (a.estado !== 'activo' && a.estado !== 'baja') await Db.q(Db.sb.from('inscripciones').update({ estado: 'activo' }).eq('id', a.id));
                UI.toast(`Cobro registrado: ${Utils.moneda(monto)}.`);
                UI.tic();
                ctl.cerrar();
                recargar();
            } catch (e) {
                UI.toast(/duplicate|unique/i.test(e.message) ? `La cuota de ${nombreMes(mes)} ya estaba registrada.` : e.message, 'error');
            }
            return false;
        });
    }

    async function anularPago(p) {
        const a = alumnos.find((x) => x.id === p.inscripcion_id);
        const ok = await UI.confirmar('Anular cobro', `Se borra el cobro de ${esc(Utils.moneda(p.monto))} de ${esc(a ? `${a.nombre} ${a.apellido}` : 'este alumno')} (${esc(nombreMes(p.periodo.slice(0, 7)))}). Usalo solo si se cargó por error.`, { textoOk: 'Anular cobro', peligro: true });
        if (!ok) return;
        try {
            await Db.q(Db.sb.from('academia_pagos').delete().eq('id', p.id));
            UI.toast('Cobro anulado.');
            recargar();
        } catch (e) { UI.toast(e.message, 'error'); }
    }

    // ---------- Asistencia ----------
    function alumnosDelGrupo() {
        return vigentes().filter((a) => a.actividad === f.asAct && (!f.asHor || a.horario === f.asHor));
    }

    function cargarMarcas() {
        const fecha = $('as-fecha').value;
        marcas = {};
        asistencias.filter((x) => x.fecha === fecha).forEach((x) => { marcas[x.inscripcion_id] = x.presente; });
    }

    function pintarAsistencia() {
        const fecha = $('as-fecha').value;
        const lista = alumnosDelGrupo();
        const caja = $('as-lista');
        if (!lista.length) { caja.innerHTML = '<p class="vacio">No hay alumnos en este grupo. Asignales horario desde su ficha.</p>'; return; }
        const yaTomada = lista.some((a) => a.id in marcas);
        const vinieron = lista.filter((a) => marcas[a.id] === true).length;
        caja.innerHTML = `<div class="profe-as-cabecera">
                <p><strong>${esc(Utils.fechaLarga(fecha))}</strong> · ${lista.length} alumnos${yaTomada ? ` · <span class="mini mini-verde">Ya tomada: vinieron ${vinieron}</span>` : ''}</p>
                <button type="button" class="btn btn-secundario btn-chico" data-todos>Marcar todos presentes</button>
            </div>
            <ul class="profe-as-lista">${lista.map((a) => `<li>
                <span><strong>${esc(a.apellido)}, ${esc(a.nombre)}</strong>${a.lesion ? ' <b class="profe-lesion">Lesión</b>' : ''}<br><small>${a.horario ? HOR[a.horario] : 'Sin horario'} · ${edad(a)} años</small></span>
                <span class="insc-sinos profe-as-botones">
                    <button type="button" class="insc-sino${marcas[a.id] === true ? ' elegida' : ''}" data-marca="${esc(a.id)}" data-v="1" aria-pressed="${marcas[a.id] === true}">Vino</button>
                    <button type="button" class="insc-sino falto${marcas[a.id] === false ? ' elegida' : ''}" data-marca="${esc(a.id)}" data-v="0" aria-pressed="${marcas[a.id] === false}">Faltó</button>
                </span>
            </li>`).join('')}</ul>
            <div class="profe-as-pie"><button type="button" class="btn" id="as-guardar">Guardar asistencia</button></div>`;
    }

    async function guardarAsistencia(boton) {
        const fecha = $('as-fecha').value;
        if (!Utils.esFechaValida(fecha) || fecha > Utils.hoyISO()) { UI.toast('Elegí un día de hoy para atrás.', 'error'); return; }
        const filas = alumnosDelGrupo().filter((a) => a.id in marcas).map((a) => ({ inscripcion_id: a.id, fecha, presente: marcas[a.id] }));
        if (!filas.length) { UI.toast('Marcá al menos un alumno.', 'error'); return; }
        await UI.conBoton(boton, 'Guardando…', async () => {
            try {
                await Db.q(Db.sb.from('academia_asistencias').upsert(filas, { onConflict: 'inscripcion_id,fecha' }));
                UI.toast(`Asistencia guardada: vinieron ${filas.filter((x) => x.presente).length} de ${filas.length}.`);
                UI.tic();
                await cargar();
                cargarMarcas();
                pintar();
            } catch (e) { UI.toast(e.message, 'error'); }
        });
    }

    // ---------- Cuotas ----------
    function filasCuotas() {
        const mes = $('cu-mes').value || mesActual();
        const conPago = new Set(pagos.filter((p) => p.periodo === periodo(mes)).map((p) => p.inscripcion_id));
        return alumnos.filter((a) => conPago.has(a.id) || a.estado === 'activo')
            .map((a) => ({ a, p: pagoDe(a.id, mes) }))
            .sort((x, y) => (!!x.p - !!y.p) || x.a.apellido.localeCompare(y.a.apellido));
    }

    function pintarCuotas() {
        const mes = $('cu-mes').value || mesActual();
        const todas = filasCuotas();
        const pagaron = todas.filter((x) => x.p);
        const deben = todas.filter((x) => !x.p);
        const kpi = (v, t, extra = '') => `<div class="kpi ${extra}"><strong>${v}</strong><span>${t}</span></div>`;
        $('cu-kpis').innerHTML = kpi(Utils.moneda(pagaron.reduce((s, x) => s + x.p.monto, 0)), `Cobrado en ${nombreMes(mes)}`)
            + kpi(pagaron.length, 'Pagaron')
            + kpi(deben.length, 'Deben', deben.length ? 'kpi-alerta' : '')
            + kpi(Utils.moneda(deben.length * Escuela.MENSUALIDAD), 'Falta cobrar (aprox.)');
        const lista = todas.filter((x) => !f.cuVer || (f.cuVer === 'pago' ? x.p : !x.p));
        const caja = $('cu-lista');
        if (!lista.length) {
            caja.innerHTML = `<p class="vacio">${todas.length ? 'No hay alumnos con este filtro.' : 'Todavía no hay alumnos activos. Cuando alguien empiece a venir, marcalo como "Alumno activo" en su ficha (o cobrale la cuota y queda activo solo).'}</p>`;
            return;
        }
        const pag = UI.paginador({ total: lista.length, pagina: f.cuPagina, porPagina: 25, etiqueta: 'alumnos' });
        f.cuPagina = pag.pagina;
        const cfg = Config.get();
        caja.innerHTML = `<table class="tabla">
            <thead><tr><th>Alumno</th><th>Actividad</th><th>Cuota</th><th>Acciones</th></tr></thead>
            <tbody>${lista.slice(pag.desde, pag.hasta).map(({ a, p }) => {
                const wa = !p && Utils.linkWhatsApp(a.telefono, `Hola ${saludoDe(a)}, te escribimos de la Academia ${cfg.nombreComplejo}. Te recordamos la cuota de ${nombreMes(mes).toLowerCase()}${a.tutor_nombre ? ` de ${a.nombre}` : ''}: ${Utils.moneda(Escuela.MENSUALIDAD)}. Gracias.`);
                return `<tr>
                    <td data-label="Alumno"><strong>${esc(a.apellido)}, ${esc(a.nombre)}</strong><br><small>${esc(a.telefono)}</small></td>
                    <td data-label="Actividad">${esc(ACT[a.actividad])}${a.horario ? `<br><small>${HOR[a.horario]}</small>` : ''}</td>
                    <td data-label="Cuota">${p ? `<span class="mini mini-verde">✓ ${esc(Utils.moneda(p.monto))}</span><br><small>${esc(METODO[p.metodo])} · ${esc(Utils.fechaCorta(p.fecha))}</small>` : '<span class="mini mini-rojo">Debe</span>'}</td>
                    <td data-label="Acciones" class="celda-acciones">${p
                        ? `<button type="button" class="btn btn-secundario btn-sm" data-anular="${esc(p.id)}">Anular</button>`
                        : `<button type="button" class="btn btn-sm" data-cobrar="${esc(a.id)}">Cobrar</button>${wa ? ` <a class="btn btn-whatsapp btn-sm" href="${esc(wa)}" target="_blank" rel="noopener">Recordar</a>` : ''}`}</td>
                </tr>`;
            }).join('')}</tbody></table>${pag.html}`;
    }

    function excelCuotas() {
        const mes = $('cu-mes').value || mesActual();
        const enc = ['Apellido', 'Nombre', 'Actividad', 'Horario', 'WhatsApp', 'Estado de la cuota', 'Monto', 'Cómo pagó', 'Fecha del cobro', 'Nota'];
        const datos = filasCuotas().map(({ a, p }) => [a.apellido, a.nombre, ACT[a.actividad], HOR[a.horario] || '', a.telefono,
            p ? 'Pagó' : 'Debe', p ? p.monto : '', p ? METODO[p.metodo] : '', p ? p.fecha.split('-').reverse().join('/') : '', p?.notas || '']);
        Utils.descargar(`cuotas_academia_${mes}.csv`, Utils.csv([enc, ...datos]), 'text/csv');
    }

    // ---------- Resumen ----------
    function pintarResumen() {
        const v = vigentes();
        const barras = (titulo, items, fmt = (x) => x) => {
            const max = Math.max(1, ...items.map((i) => i[1]));
            return `<div class="insc-stat"><h3>${titulo}</h3>${items.map(([k, n]) => `<div class="insc-barra"><span class="insc-barra-k">${esc(k)}</span><span class="insc-barra-v"><i style="width:${Math.round((n / max) * 100)}%"></i></span><b>${esc(fmt(n))}</b></div>`).join('')}</div>`;
        };
        const meses = [];
        for (let i = 5; i >= 0; i--) {
            const d = new Date(`${mesActual()}-15T12:00:00Z`);
            d.setUTCMonth(d.getUTCMonth() - i);
            meses.push(d.toISOString().slice(0, 7));
        }
        const ingresos = meses.map((m) => [nombreMes(m).replace(/ de /, ' ').replace(/(\w{3})\w*/, '$1'), pagos.filter((p) => p.periodo === periodo(m)).reduce((s, p) => s + p.monto, 0)]);
        const clases = [...new Set(asistencias.map((x) => x.fecha))].sort().slice(-6);
        const porClase = clases.map((fe) => [Utils.fechaCorta(fe), asistencias.filter((x) => x.fecha === fe && x.presente).length]);
        const cuenta = (fn) => v.filter(fn).length;
        $('re-caja').innerHTML = `<h2 class="perfil-sec-title">Cómo viene la Academia</h2>
            <div class="insc-stats">
                ${barras('Cuotas cobradas por mes', ingresos, (n) => Utils.moneda(n))}
                ${barras('Alumnos por grupo', [['Escuelita mañana', cuenta((a) => a.actividad === 'escuelita' && a.horario === 'manana')], ['Escuelita tarde', cuenta((a) => a.actividad === 'escuelita' && a.horario === 'tarde')], ['Pretemporada mañana', cuenta((a) => a.actividad === 'pretemporada' && a.horario === 'manana')], ['Pretemporada tarde', cuenta((a) => a.actividad === 'pretemporada' && a.horario === 'tarde')], ['Sin horario', cuenta((a) => !a.horario)]])}
                ${barras('De inscripto a alumno', [['Nuevos', cuenta((a) => a.estado === 'inscripto')], ['Contactados', cuenta((a) => a.estado === 'contactado')], ['Alumnos activos', cuenta((a) => a.estado === 'activo')], ['Bajas', alumnos.length - v.length]])}
                ${barras('Presentes en las últimas clases', porClase.length ? porClase : [['Sin clases todavía', 0]])}
                ${barras('Categoría', [['Femenino', cuenta((a) => a.genero === 'femenino')], ['Masculino', cuenta((a) => a.genero === 'masculino')]])}
                ${barras('Salud', [['Con lesión o problema', cuenta((a) => a.lesion)], ['Sin lesiones', cuenta((a) => !a.lesion)]])}
            </div>
            <p class="muted">La cuota es de ${esc(Utils.moneda(Escuela.MENSUALIDAD))} por mes. Los números se actualizan solos con cada cobro y cada asistencia.</p>`;
    }

    // ---------- Arranque y eventos ----------
    function activarTab(clave) {
        tab = clave;
        document.querySelectorAll('[data-ptab]').forEach((t) => {
            const si = t.dataset.ptab === clave;
            t.classList.toggle('active', si);
            t.setAttribute('aria-selected', String(si));
            $(`ppanel-${t.dataset.ptab}`).hidden = !si;
        });
        if (clave === 'asistencia') cargarMarcas();
        pintar();
    }

    function segmentado(idCont, alCambiar) {
        $(idCont).addEventListener('click', (e) => {
            const b = e.target.closest('button[data-v]');
            if (!b) return;
            $(idCont).querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
            alCambiar(b.dataset.v);
        });
    }

    async function iniciar() {
        if (!Auth.requerirAcademia()) return;
        const u = Auth.usuario();
        $('contenido').hidden = false;
        $('profe-saludo').textContent = `Hola, ${(u.nombre || '').split(' ')[0] || 'profe'}`;
        $('as-fecha').value = Utils.hoyISO();
        $('as-fecha').max = Utils.hoyISO();
        $('cu-mes').innerHTML = opcionesMes(mesActual());

        document.querySelector('.admin-tabs').addEventListener('click', (e) => { const t = e.target.closest('[data-ptab]'); if (t) activarTab(t.dataset.ptab); });
        segmentado('pa-act', (v) => { f.act = v; f.pagina = 1; pintarAlumnos(); });
        segmentado('pa-hor', (v) => { f.hor = v; f.pagina = 1; pintarAlumnos(); });
        segmentado('as-act', (v) => { f.asAct = v; pintarAsistencia(); });
        segmentado('as-hor', (v) => { f.asHor = v; pintarAsistencia(); });
        segmentado('cu-ver', (v) => { f.cuVer = v; f.cuPagina = 1; pintarCuotas(); });
        $('pa-buscar').addEventListener('input', Utils.debounce((e) => { f.buscar = e.target.value; f.pagina = 1; pintarAlumnos(); }, 200));
        $('as-fecha').addEventListener('change', () => { cargarMarcas(); pintarAsistencia(); });
        $('cu-mes').addEventListener('change', () => { f.cuPagina = 1; pintarCuotas(); });
        $('cu-excel').addEventListener('click', excelCuotas);
        $('pa-telefonos').addEventListener('click', async () => {
            const tels = [...new Set(filtrarAlumnos().map((a) => a.telefono).filter(Boolean))];
            if (!tels.length) { UI.toast('No hay teléfonos en esta lista.', 'error'); return; }
            await Utils.copiar(tels.join('\n'));
            UI.toast(`Copiados ${tels.length} teléfonos. Sirven para armar una lista de difusión en WhatsApp.`);
        });

        $('pa-lista').addEventListener('click', (e) => {
            const pg = e.target.closest('[data-pagina]');
            if (pg) { f.pagina = Number(pg.dataset.pagina); pintarAlumnos(); return; }
            if (e.target.closest('[data-no-ficha]')) return;
            const fila = e.target.closest('[data-alumno]');
            if (fila) ficha(fila.dataset.alumno);
        });
        $('pa-lista').addEventListener('keydown', (e) => { const fila = e.target.closest('[data-alumno]'); if (fila && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ficha(fila.dataset.alumno); } });

        $('as-lista').addEventListener('click', (e) => {
            const m = e.target.closest('[data-marca]');
            if (m) {
                marcas[m.dataset.marca] = m.dataset.v === '1';
                UI.tic();
                m.parentElement.querySelectorAll('[data-marca]').forEach((b) => { const si = b === m; b.classList.toggle('elegida', si); b.setAttribute('aria-pressed', String(si)); });
                return;
            }
            if (e.target.closest('[data-todos]')) { alumnosDelGrupo().forEach((a) => { marcas[a.id] = true; }); pintarAsistencia(); return; }
            if (e.target.closest('#as-guardar')) guardarAsistencia(e.target.closest('#as-guardar'));
        });

        $('cu-lista').addEventListener('click', (e) => {
            const pg = e.target.closest('[data-pagina]');
            if (pg) { f.cuPagina = Number(pg.dataset.pagina); pintarCuotas(); return; }
            const c = e.target.closest('[data-cobrar]');
            if (c) { const a = alumnos.find((x) => x.id === c.dataset.cobrar); if (a) registrarPago(a, $('cu-mes').value || mesActual()); return; }
            const an = e.target.closest('[data-anular]');
            if (an) { const p = pagos.find((x) => x.id === an.dataset.anular); if (p) anularPago(p); }
        });

        await recargar();
        setInterval(() => { if (!document.hidden && !document.querySelector('.modal-overlay') && tab !== 'asistencia') recargar(); }, 60000);
    }

    document.addEventListener('DOMContentLoaded', () => UI.arrancar('profesor', iniciar));
    return { recargar };
})();
