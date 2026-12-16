// js/admin-inscripciones.js - Inscriptos a la Escuelita de fútbol y la Pretemporada (solo el dueño).
// Lista con buscador, ficha completa de cada inscripto y descarga en Excel (CSV).

const AdminInscripciones = (() => {
    const $ = (id) => document.getElementById(id);
    const esc = Utils.esc;
    const ACT = { escuelita: 'Escuelita', pretemporada: 'Pretemporada' };
    const TURNO = { manana: 'Mañana', tarde: 'Tarde', indistinto: 'Me da igual' };
    const ESTADO = { inscripto: ['Inscripto', 'badge-pendiente'], contactado: ['Contactado', 'badge-activa'], baja: ['Baja', 'badge-cancelada'] };
    let filas = [];
    let filtro = '';
    let pagina = 1;

    const edad = (r) => Escuela.edad(r.fecha_nacimiento);
    const fecha = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
    const creada = (r) => { const p = Utils.deInstante(r.creada); return `${fecha(Utils.fechaISO(p))} ${Utils.horaDe(p)}`; };

    async function cargar() {
        filas = await Db.todas(() => Db.sb.from('inscripciones').select('*').order('numero', { ascending: false }));
    }

    async function render() {
        try { await cargar(); } catch (e) { $('lista-inscripciones').innerHTML = `<p class="vacio">${esc(e.message)}</p>`; return; }
        pintar();
    }

    function pintar() {
        const activas = filas.filter((r) => r.estado !== 'baja');
        const kpi = (v, t) => `<div class="kpi"><strong>${v}</strong><span>${t}</span></div>`;
        $('insc-kpis').innerHTML = kpi(activas.length, 'inscriptos')
            + kpi(activas.filter((r) => r.actividad === 'escuelita').length, 'Escuelita')
            + kpi(activas.filter((r) => r.actividad === 'pretemporada').length, 'Pretemporada')
            + kpi(activas.filter((r) => r.lesion).length, 'con lesión o problema de salud');

        const texto = ($('insc-buscar').value || '').trim().toLowerCase();
        const lista = filas.filter((r) => (!filtro || r.actividad === filtro)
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
                        <td data-label="Participante"><strong>${esc(r.apellido)}, ${esc(r.nombre)}</strong><br><small>${edad(r)} años · DNI ${esc(r.dni)}</small></td>
                        <td data-label="Actividad">${esc(ACT[r.actividad])}<br><small>Prefiere: ${esc(TURNO[r.turno_preferido])}</small></td>
                        <td data-label="Contacto">${esc(r.telefono)}${r.tutor_nombre ? `<br><small>${esc(r.tutor_nombre)} (${esc(r.tutor_vinculo || '')})</small>` : ''}</td>
                        <td data-label="Salud">${r.lesion ? `<strong>Sí</strong><br><small>${esc(r.lesion_detalle || '')}</small>` : 'Sin lesiones'}</td>
                        <td data-label="Estado"><span class="badge ${e[1]}">${e[0]}</span></td>
                    </tr>`;
                }).join('')}</tbody>
            </table>${pag.html}`;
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
        const enc = ['Nº', 'Fecha de inscripción', 'Actividad', 'Apellido', 'Nombre', 'DNI', 'Fecha de nacimiento', 'Edad', 'Domicilio', 'Barrio o localidad',
            'WhatsApp', 'Email', 'Adulto responsable', 'DNI adulto', 'Vínculo', 'Obra social', 'Lesión o problema de salud', 'Detalle',
            'Contacto de emergencia', 'Teléfono de emergencia', 'Turno preferido', 'Acepta salud y responsabilidad', 'Acepta uso de imagen', 'Estado', 'Notas'];
        const datos = filas.filter((r) => !filtro || r.actividad === filtro).slice().sort((a, b) => a.numero - b.numero).map((r) => [
            r.numero, creada(r), ACT[r.actividad], r.apellido, r.nombre, r.dni, fecha(r.fecha_nacimiento), edad(r), r.domicilio, r.localidad,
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
        $('insc-buscar')?.addEventListener('input', Utils.debounce(() => { pagina = 1; pintar(); }, 250));
        $('btn-insc-excel')?.addEventListener('click', excel);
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
