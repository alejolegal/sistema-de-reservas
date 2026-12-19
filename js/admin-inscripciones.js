// js/admin-inscripciones.js - Inscriptos a la Escuelita de fútbol y la Pretemporada (solo el dueño).
// Lista con buscador, ficha completa de cada inscripto y descarga en Excel (CSV).

const AdminInscripciones = (() => {
    const $ = (id) => document.getElementById(id);
    const esc = Utils.esc;
    const ACT = { escuelita: 'Escuelita', pretemporada: 'Pretemporada' };
    const TURNO = { manana: 'Mañana', tarde: 'Tarde', indistinto: 'Me da igual' };
    const GENERO = { femenino: 'Femenino', masculino: 'Masculino' };
    const ESTADO = { inscripto: ['Inscripto', 'badge-pendiente'], contactado: ['Contactado', 'badge-pendiente'], activo: ['Alumno activo', 'badge-activa'], baja: ['Baja', 'badge-cancelada'] };
    let filas = [];
    let pagos = [];
    let filtro = '';
    let filtroGenero = '';
    let pagina = 1;

    const edad = (r) => Escuela.edad(r.fecha_nacimiento);
    const fecha = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
    const creada = (r) => { const p = Utils.deInstante(r.creada); return `${fecha(Utils.fechaISO(p))} ${Utils.horaDe(p)}`; };

    async function cargar() {
        [filas, pagos] = await Promise.all([
            Db.todas(() => Db.sb.from('inscripciones').select('*').order('numero', { ascending: false })),
            Db.todas(() => Db.sb.from('academia_pagos').select('inscripcion_id, periodo, monto'))
        ]);
        pintarProfesores();
    }

    async function render() {
        try { await cargar(); } catch (e) { $('lista-inscripciones').innerHTML = `<p class="vacio">${esc(e.message)}</p>`; return; }
        pintar();
    }

    function pintar() {
        pintarResumen();

        const texto = ($('insc-buscar').value || '').trim().toLowerCase();
        const lista = filas.filter((r) => (!filtro || r.actividad === filtro) && (!filtroGenero || r.genero === filtroGenero)
            && (!texto || [r.nombre, r.apellido, `${r.nombre} ${r.apellido}`, r.dni, r.telefono, r.tutor_nombre].some((v) => String(v || '').toLowerCase().includes(texto))));
        if (!lista.length) { $('lista-inscripciones').innerHTML = `<p class="vacio">${filas.length ? 'No hay inscriptos con estos filtros.' : 'Todavía no hay inscriptos.'}</p>`; return; }
        const pag = UI.paginador({ total: lista.length, pagina, porPagina: 25, etiqueta: 'inscriptos' });
        pagina = pag.pagina;
        $('lista-inscripciones').innerHTML = `
            <table class="tabla tabla-clic">
                <thead><tr><th>Nº</th><th>Participante</th><th>Actividad</th><th>Contacto</th><th>Salud</th><th>Estado</th></tr></thead>
                <tbody>${lista.slice(pag.desde, pag.hasta).map((r) => {
                    const e = ESTADO[r.estado] || ESTADO.inscripto;
                    return `<tr data-insc="${esc(r.id)}" tabindex="0">
                        <td data-label="Nº">${esc(r.numero)}</td>
                        <td data-label="Participante"><strong>${esc(r.apellido)}, ${esc(r.nombre)}</strong><br><small>${r.genero ? `${GENERO[r.genero]} · ` : ''}${edad(r)} años · DNI ${esc(r.dni)}</small></td>
                        <td data-label="Actividad">${esc(ACT[r.actividad])}<br><small>Prefiere: ${esc(TURNO[r.turno_preferido])}</small></td>
                        <td data-label="Contacto">${esc(r.telefono)}${r.tutor_nombre ? `<br><small>${esc(r.tutor_nombre)} (${esc(r.tutor_vinculo || '')})</small>` : ''}</td>
                        <td data-label="Salud">${r.lesion ? `<strong>Sí</strong><br><small>${esc(r.lesion_detalle || '')}</small>` : 'Sin lesiones'}</td>
                        <td data-label="Estado"><span class="badge ${e[1]}">${e[0]}</span></td>
                    </tr>`;
                }).join('')}</tbody>
            </table>${pag.html}`;
    }

    // Tablero: cuántos hay, de qué actividad y categoría, cuántos faltan contactar y cómo vienen día a día.
    function pintarResumen() {
        const activas = filas.filter((r) => r.estado !== 'baja');
        const hoy = Utils.hoyISO();
        const diaDe = (r) => Utils.fechaISO(Utils.deInstante(r.creada));
        const deHoy = activas.filter((r) => diaDe(r) === hoy).length;
        const cuenta = (fn) => activas.filter(fn).length;
        const sinContactar = cuenta((r) => r.estado === 'inscripto');
        const delMes = pagos.filter((p) => p.periodo === `${hoy.slice(0, 7)}-01`);
        const kpi = (v, t, extra = '', delta = '') => `<div class="kpi ${extra}"><strong>${v}</strong><span>${t}</span>${delta}</div>`;
        $('insc-kpis').innerHTML = kpi(activas.length, 'Inscriptos en total', '', deHoy ? `<em class="delta sube">${deHoy} hoy</em>` : '')
            + kpi(cuenta((r) => r.genero === 'femenino'), 'Femenino')
            + kpi(cuenta((r) => r.genero === 'masculino'), 'Masculino')
            + kpi(sinContactar, 'Falta escribirles', sinContactar ? 'kpi-alerta' : '')
            + kpi(Utils.moneda(delMes.reduce((s, p) => s + p.monto, 0)), 'Cuotas cobradas este mes', '', `<em class="delta">${delMes.length} de ${cuenta((r) => r.estado === 'activo')} alumnos activos</em>`);

        const caja = $('insc-resumen');
        if (!caja) return;
        if (!activas.length) { caja.innerHTML = ''; caja.hidden = true; return; }
        caja.hidden = false;
        const barras = (titulo, items, fmt = (x) => x) => {
            const max = Math.max(1, ...items.map((i) => i[1]));
            return `<div class="insc-stat"><h3>${titulo}</h3>${items.map(([k, v]) => `<div class="insc-barra"><span class="insc-barra-k">${esc(k)}</span><span class="insc-barra-v"><i style="width:${Math.round((v / max) * 100)}%"></i></span><b>${esc(fmt(v))}</b></div>`).join('')}</div>`;
        };
        const porActGen = (a) => {
            const de = activas.filter((r) => r.actividad === a);
            return [['Total', de.length], ['Femenino', de.filter((r) => r.genero === 'femenino').length], ['Masculino', de.filter((r) => r.genero === 'masculino').length]];
        };
        const sinDato = cuenta((r) => !r.genero);
        const dias = {};
        activas.forEach((r) => { const k = diaDe(r); dias[k] = (dias[k] || 0) + 1; });
        const porDia = Object.keys(dias).sort().slice(-7).map((k) => [k === hoy ? 'Hoy' : Utils.fechaCorta(k), dias[k]]);
        caja.innerHTML = `<h2 class="perfil-sec-title">Cómo va la inscripción</h2>
            <div class="insc-stats">
                ${barras('Escuelita', porActGen('escuelita'))}
                ${barras('Pretemporada', porActGen('pretemporada'))}
                ${barras('Inscriptos por día', porDia)}
                ${barras('Horario que prefieren', Object.keys(TURNO).map((k) => [TURNO[k], cuenta((r) => r.turno_preferido === k)]))}
                ${barras('Seguimiento', [['Falta escribirles', sinContactar], ['Ya contactados', cuenta((r) => r.estado === 'contactado')], ['Alumnos activos', cuenta((r) => r.estado === 'activo')], ['Dados de baja', filas.length - activas.length]])}
                ${barras('Cuotas cobradas por mes', ultimosMeses().map((m) => [m.nombre, pagos.filter((p) => p.periodo === `${m.clave}-01`).reduce((s, p) => s + p.monto, 0)]), Utils.moneda)}
            </div>
            ${sinDato ? `<p class="muted">${sinDato} ${sinDato === 1 ? 'inscripto se anotó' : 'inscriptos se anotaron'} antes de que el formulario preguntara la categoría (femenino o masculino): conviene preguntárselo cuando les escriban y anotarlo en las notas.</p>` : ''}`;
    }

    function ultimosMeses(n = 4) {
        const res = [];
        for (let i = n - 1; i >= 0; i--) {
            const d = new Date(`${Utils.hoyISO().slice(0, 7)}-15T12:00:00Z`);
            d.setUTCMonth(d.getUTCMonth() - i);
            res.push({ clave: d.toISOString().slice(0, 7), nombre: Utils.capitalizar(d.toLocaleDateString('es-AR', { month: 'long', timeZone: 'UTC' })) });
        }
        return res;
    }

    // Profesor/es de la Academia: el dueño los asigna por email (la cuenta tiene que existir).
    async function pintarProfesores() {
        const caja = $('insc-profes');
        if (!caja || caja.contains(document.activeElement)) return;   // no borrar lo que se está escribiendo
        let profes = [];
        try { profes = await Db.rpc('profesores'); } catch (_) { /* sin permiso o sin conexión */ }
        caja.innerHTML = `<div class="panel-cabecera">
                <div>
                    <h2 class="perfil-sec-title">Profesor de la Academia</h2>
                    <p class="muted">${profes.length
                        ? `Tienen acceso al panel del profesor: ${profes.map((p) => `<strong>${esc(p.nombre)}</strong> (${esc(p.email)})`).join(', ')}.`
                        : 'Todavía no hay ningún profesor asignado. El profesor se registra en la web y después lo asignás acá o en Clientes (columna Cuenta, opción Profesor).'}
                    Ve a sus alumnos, cobra cuotas y toma asistencia; no ve turnos ni la plata de las canchas.</p>
                </div>
                <div class="filtros">
                    <a class="btn" href="profesor.html">Abrir panel del profesor</a>
                </div>
            </div>
            <form class="profe-asignar" id="form-profe">
                <div class="field"><label for="profe-email">Email del profesor</label><input type="email" id="profe-email" required placeholder="profesor@unshowmas.com" autocomplete="off"></div>
                <button type="submit" class="btn btn-secundario">Darle acceso de profesor</button>
            </form>`;
    }

    function detalle(id) {
        const r = filas.find((x) => x.id === id);
        if (!r) return;
        const cfg = Config.get();
        const fila = (k, v) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '');
        const saludo = r.tutor_nombre ? r.tutor_nombre.split(' ')[0] : r.nombre;
        const wa = Utils.linkWhatsApp(r.telefono, `Hola ${saludo}, te escribimos de ${cfg.nombreComplejo} por la inscripción ${r.tutor_nombre ? `de ${r.nombre} ` : ''}a la ${r.actividad === 'escuelita' ? 'Escuelita de fútbol' : 'Pretemporada'}.`);
        UI.modal({
            titulo: `${r.nombre} ${r.apellido}`,
            cuerpo: `<dl class="ticket-datos compacto">
                ${fila('Nº de inscripción', esc(r.numero))}
                ${fila('Actividad', esc(ACT[r.actividad]))}
                ${fila('Categoría', esc(GENERO[r.genero] || 'Sin dato (se inscribió antes de que se pidiera)'))}
                ${fila('DNI', esc(r.dni))}
                ${fila('Nacimiento', `${fecha(r.fecha_nacimiento)} (${edad(r)} años)`)}
                ${fila('Domicilio', esc(`${r.domicilio}, ${r.localidad}`))}
                ${fila('WhatsApp', esc(r.telefono))}
                ${fila('Email', esc(r.email || ''))}
                ${r.tutor_nombre ? fila('Adulto responsable', esc(`${r.tutor_nombre} (${r.tutor_vinculo || ''}) · DNI ${r.tutor_dni || ''}`)) : ''}
                ${fila('Lesión o problema de salud', r.lesion ? esc(r.lesion_detalle || 'Sí') : 'No')}
                ${fila('Obra social', esc(r.obra_social || ''))}
                ${fila('Emergencia', esc(`${r.emergencia_nombre} · ${r.emergencia_telefono}`))}
                ${fila('Turno que prefiere', esc(TURNO[r.turno_preferido]))}
                ${fila('Autorizaciones', `${r.acepta_salud ? '✓' : '✕'} Salud y responsabilidad · ${r.acepta_imagen ? '✓' : '✕'} Uso de imagen`)}
                ${fila('Se inscribió', esc(creada(r)))}
            </dl>
            <div class="field" style="margin-top:1rem"><label for="insc-notas">Notas internas</label><input type="text" id="insc-notas" maxlength="300" value="${esc(r.notas || '')}" placeholder="Ej: horario asignado, pagó la cuota"></div>`,
            botones: [
                ...(wa ? [{ texto: 'Escribir por WhatsApp', clase: 'btn-whatsapp', accion: () => { window.open(wa, '_blank', 'noopener'); return false; } }] : []),
                r.estado !== 'contactado' ? { texto: 'Marcar contactado', accion: (c) => guardar(r, 'contactado', c) }
                    : { texto: 'Volver a inscripto', clase: 'btn-secundario', accion: (c) => guardar(r, 'inscripto', c) },
                r.estado !== 'baja' ? { texto: 'Dar de baja', clase: 'btn-peligro', accion: (c) => guardar(r, 'baja', c) } : null,
                { texto: 'Guardar notas', clase: 'btn-secundario', accion: (c) => guardar(r, r.estado, c) }
            ].filter(Boolean)
        });
    }

    async function guardar(r, estado, ctl) {
        const notas = ctl.el.querySelector('#insc-notas').value.trim();
        try {
            await Db.q(Db.sb.from('inscripciones').update({ estado, notas }).eq('id', r.id));
            UI.toast('Inscripción actualizada.');
            ctl.cerrar();
            render();
        } catch (e) {
            UI.toast(e.message, 'error');
        }
        return false;
    }

    function excel() {
        const enc = ['Nº', 'Fecha de inscripción', 'Actividad', 'Categoría', 'Apellido', 'Nombre', 'DNI', 'Fecha de nacimiento', 'Edad', 'Domicilio', 'Barrio o localidad',
            'WhatsApp', 'Email', 'Adulto responsable', 'DNI adulto', 'Vínculo', 'Obra social', 'Lesión o problema de salud', 'Detalle',
            'Contacto de emergencia', 'Teléfono de emergencia', 'Turno preferido', 'Acepta salud y responsabilidad', 'Acepta uso de imagen', 'Estado', 'Notas'];
        const datos = filas.filter((r) => (!filtro || r.actividad === filtro) && (!filtroGenero || r.genero === filtroGenero)).slice().sort((a, b) => a.numero - b.numero).map((r) => [
            r.numero, creada(r), ACT[r.actividad], GENERO[r.genero] || '', r.apellido, r.nombre, r.dni, fecha(r.fecha_nacimiento), edad(r), r.domicilio, r.localidad,
            r.telefono, r.email || '', r.tutor_nombre || '', r.tutor_dni || '', r.tutor_vinculo || '', r.obra_social || '', r.lesion ? 'Sí' : 'No', r.lesion_detalle || '',
            r.emergencia_nombre, r.emergencia_telefono, TURNO[r.turno_preferido], r.acepta_salud ? 'Sí' : 'No', r.acepta_imagen ? 'Sí' : 'No', ESTADO[r.estado]?.[0] || r.estado, r.notas || '']);
        Utils.descargar(`inscripciones_${filtro || 'todas'}_${Utils.hoyISO()}.csv`, Utils.csv([enc, ...datos]), 'text/csv');
    }

    document.addEventListener('DOMContentLoaded', () => {
        $('insc-filtro')?.addEventListener('click', (e) => {
            const b = e.target.closest('[data-act]');
            if (!b) return;
            filtro = b.dataset.act; pagina = 1;
            $('insc-filtro').querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
            pintar();
        });
        $('insc-filtro-genero')?.addEventListener('click', (e) => {
            const b = e.target.closest('[data-gen]');
            if (!b) return;
            filtroGenero = b.dataset.gen; pagina = 1;
            $('insc-filtro-genero').querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
            pintar();
        });
        $('insc-buscar')?.addEventListener('input', Utils.debounce(() => { pagina = 1; pintar(); }, 250));
        $('btn-insc-excel')?.addEventListener('click', excel);
        $('insc-profes')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = $('profe-email').value.trim();
            if (!email) return;
            const boton = e.target.querySelector('button[type=submit]');
            await UI.conBoton(boton, 'Asignando…', async () => {
                try {
                    const r = await Db.rpc('asignar_profesor', { p_email: email });
                    UI.toast(`Listo: ${r?.nombre || 'esa cuenta'} ahora es profesor de la Academia.`);
                    pintarProfesores();
                } catch (err) { UI.toast(err.message, 'error'); }
            });
        });
        $('lista-inscripciones')?.addEventListener('click', (e) => {
            const pg = e.target.closest('[data-pagina]');
            if (pg) { pagina = Number(pg.dataset.pagina); pintar(); return; }
            const f = e.target.closest('[data-insc]');
            if (f) detalle(f.dataset.insc);
        });
        $('lista-inscripciones')?.addEventListener('keydown', (e) => { const f = e.target.closest('[data-insc]'); if (f && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); detalle(f.dataset.insc); } });
    });

    Admin.registrar('inscripciones', { render });
    return { render };
})();
