// js/inscripcion.js - Inscripción a la Escuelita de fútbol y la Pretemporada, paso a paso.
// Cinco pasos cortos (actividad, datos, contacto, salud, confirmar). Lo escrito se guarda en el
// navegador mientras dura la visita, así no se pierde si se recarga la página.

(() => {
    const $app = () => document.getElementById('insc-app');
    const esc = Utils.esc;
    const CLAVE = 'inscBorrador';
    const PASOS = [
        { id: 'actividad', titulo: 'Elegí la actividad' },
        { id: 'persona', titulo: 'Datos de quien participa' },
        { id: 'contacto', titulo: 'Contacto' },
        { id: 'salud', titulo: 'Salud y emergencia' },
        { id: 'confirmar', titulo: 'Horario y autorizaciones' }
    ];
    const VINCULOS = ['Madre', 'Padre', 'Tutor/a', 'Abuela/o', 'Tía/o', 'Hermana/o mayor', 'Otro familiar'];
    const TURNOS = { manana: 'Mañana', tarde: 'Tarde', indistinto: 'Me da igual' };
    const GENEROS = { femenino: 'Femenino', masculino: 'Masculino' };

    let paso = 0;
    let d = {};

    function cargarBorrador() {
        try { d = JSON.parse(sessionStorage.getItem(CLAVE)) || {}; } catch (_) { d = {}; }
        if (!d.turno) d.turno = 'indistinto';
    }
    function guardarBorrador() { try { sessionStorage.setItem(CLAVE, JSON.stringify(d)); } catch (_) { /* opcional */ } }

    const act = () => Escuela.ACTIVIDADES[d.actividad];
    const edad = () => Escuela.edad(d.nacimiento || '');
    const menor = () => { const e = edad(); return e !== null && e < 18; };
    const nombrePila = () => (d.nombre || '').trim().split(/\s+/)[0] || '';
    const tel = (v) => Utils.digitos(v).replace(/^0+/, '').replace(/^549?/, '');
    const telOk = (v) => tel(v).length === 10; // característica + número, sin 0 ni 15 (10 números)

    // ---------- Bloques reutilizables ----------
    function htmlCondiciones() {
        return `<ul class="insc-condiciones">
            <li><strong>Primera clase gratis</strong><span>Para conocer la propuesta.</span></li>
            <li><strong>Mañana o tarde</strong><span>El horario se asigna al cerrar la inscripción.</span></li>
            <li><strong>${esc(Utils.moneda(Escuela.MENSUALIDAD))} por mes</strong><span>Solo si después decidís seguir.</span></li>
        </ul>`;
    }

    const campo = (id, etiqueta, valor, extra = '', ayuda = '') =>
        `<div class="field"><label for="${id}">${etiqueta}</label><input id="${id}" value="${esc(valor || '')}" ${extra}>${ayuda ? `<small class="ayuda-campo">${ayuda}</small>` : ''}</div>`;

    // ---------- Pasos ----------
    const vistas = {
        actividad() {
            const opcion = (clave) => {
                const a = Escuela.ACTIVIDADES[clave];
                return `<button type="button" class="insc-opcion${d.actividad === clave ? ' elegida' : ''}" data-actividad="${clave}" aria-pressed="${d.actividad === clave}">
                    <span class="insc-opcion-marca" aria-hidden="true"></span>
                    <strong>${esc(a.nombre)}</strong>
                    <span class="insc-opcion-para">${esc(a.para)}</span>
                    <span class="insc-opcion-texto">${esc(a.texto)}</span>
                </button>`;
            };
            return `<p class="insc-intro">¿Dónde se quiere inscribir? Si sos madre, padre o tutor, elegí la Escuelita para anotar a tu hijo o hija.</p>
                <div class="insc-opciones">${opcion('escuelita')}${opcion('pretemporada')}</div>
                ${htmlCondiciones()}`;
        },
        persona() {
            const quien = d.actividad === 'escuelita' ? 'del chico o la chica que va a participar' : 'de quien va a participar';
            const e = edad();
            const g = (v, t) => `<button type="button" class="insc-sino${d.genero === v ? ' elegida' : ''}" data-genero="${v}" aria-pressed="${d.genero === v}">${t}</button>`;
            return `<p class="insc-intro">Completá los datos ${quien}.</p>
                <div class="insc-genero"><span class="insc-genero-titulo">Categoría</span><div class="insc-sinos">${g('femenino', 'Femenino')}${g('masculino', 'Masculino')}</div></div>
                <div class="form-grid cols-2">
                    ${campo('i-nombre', 'Nombre', d.nombre, 'type="text" autocomplete="given-name" maxlength="60" required')}
                    ${campo('i-apellido', 'Apellido', d.apellido, 'type="text" autocomplete="family-name" maxlength="60" required')}
                    ${campo('i-dni', 'DNI', d.dni, 'type="text" inputmode="numeric" maxlength="11" required placeholder="Sin puntos"')}
                    <div class="field"><label for="i-nac">Fecha de nacimiento</label><input id="i-nac" type="date" value="${esc(d.nacimiento || '')}" max="${Utils.hoyISO()}" min="1920-01-01" required>
                        <small class="ayuda-campo" id="i-edad">${e !== null && e >= 0 ? `Tiene ${e} años.` : 'Tocá para elegir la fecha.'}</small></div>
                    ${campo('i-dom', 'Domicilio', d.domicilio, 'type="text" autocomplete="street-address" maxlength="120" required placeholder="Calle y número"')}
                    ${campo('i-loc', 'Barrio o localidad', d.localidad, 'type="text" maxlength="60" required')}
                </div>`;
        },
        contacto() {
            if (menor()) {
                return `<p class="insc-intro">Como ${esc(nombrePila())} es menor de edad, necesitamos los datos de su madre, padre o tutor. Por este WhatsApp te vamos a avisar el horario.</p>
                    <div class="form-grid cols-2">
                        ${campo('i-tnom', 'Nombre y apellido del adulto', d.tutor_nombre, 'type="text" autocomplete="name" maxlength="80" required')}
                        ${campo('i-tdni', 'DNI del adulto', d.tutor_dni, 'type="text" inputmode="numeric" maxlength="11" required placeholder="Sin puntos"')}
                        <div class="field"><label for="i-tvin">Vínculo</label><select id="i-tvin" required><option value="">Elegí</option>${VINCULOS.map((v) => `<option${d.tutor_vinculo === v ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
                        ${campo('i-tel', 'WhatsApp', d.telefono, 'type="tel" autocomplete="tel" inputmode="numeric" required placeholder="Ej: 3794123456"', 'Con característica, sin 0 ni 15.')}
                        ${campo('i-email', 'Email (opcional)', d.email, 'type="email" autocomplete="email" maxlength="120"')}
                    </div>`;
            }
            return `<p class="insc-intro">Por este WhatsApp te vamos a avisar el horario y la fecha del primer encuentro.</p>
                <div class="form-grid cols-2">
                    ${campo('i-tel', 'WhatsApp', d.telefono, 'type="tel" autocomplete="tel" inputmode="numeric" required placeholder="Ej: 3794123456"', 'Con característica, sin 0 ni 15.')}
                    ${campo('i-email', 'Email (opcional)', d.email, 'type="email" autocomplete="email" maxlength="120"')}
                </div>`;
        },
        salud() {
            const sn = (v, t) => `<button type="button" class="insc-sino${d.lesion === v ? ' elegida' : ''}" data-lesion="${v}" aria-pressed="${d.lesion === v}">${t}</button>`;
            return `<div class="insc-bloque">
                    <h3>¿Tiene alguna lesión o problema de salud?</h3>
                    <p class="muted">Por ejemplo: una lesión de rodilla, asma, problemas de corazón, una operación reciente. Nos sirve para cuidarlo durante las clases.</p>
                    <div class="insc-sinos">${sn(false, 'No')}${sn(true, 'Sí')}</div>
                    <div class="field" id="i-lesion-box"${d.lesion === true ? '' : ' hidden'}><label for="i-lesion">Contanos cuál</label><textarea id="i-lesion" rows="3" maxlength="500" placeholder="Qué lesión o problema tiene y desde cuándo">${esc(d.lesion_detalle || '')}</textarea></div>
                    ${campo('i-obra', 'Obra social (opcional)', d.obra_social, 'type="text" maxlength="60" placeholder="Si no tiene, dejalo vacío"')}
                </div>
                <div class="insc-bloque">
                    <h3>Contacto de emergencia</h3>
                    <p class="muted">A quién llamamos si pasa algo durante la clase.</p>
                    ${menor() ? '<button type="button" class="btn btn-secundario btn-chico" data-copiar-tutor>Usar los datos del adulto responsable</button>' : ''}
                    <div class="form-grid cols-2">
                        ${campo('i-enom', 'Nombre', d.emergencia_nombre, 'type="text" maxlength="80" required')}
                        ${campo('i-etel', 'Teléfono', d.emergencia_telefono, 'type="tel" inputmode="numeric" required placeholder="Ej: 3794123456"')}
                    </div>
                </div>`;
        },
        confirmar() {
            const t = (v) => `<button type="button" class="insc-sino${d.turno === v ? ' elegida' : ''}" data-turno="${v}" aria-pressed="${d.turno === v}">${TURNOS[v]}</button>`;
            const quien = menor() ? esc(nombrePila()) : '';
            const textoSalud = menor()
                ? `Como madre, padre o tutor, declaro que ${quien} está en condiciones de salud para hacer actividad física y que participa con pleno conocimiento de su condición física. Entiendo que las clases son guiadas y controladas, pero implican esfuerzo físico y los riesgos propios del deporte. Informé en esta inscripción cualquier lesión o problema de salud, y libero a ${esc(Config.get().nombreComplejo)} de responsabilidad por lesiones no informadas o propias de la práctica normal de la actividad.`
                : `Declaro que estoy en condiciones de salud para hacer actividad física y que participo con pleno conocimiento de mi condición física. Entiendo que las clases son guiadas y controladas, pero implican esfuerzo físico y los riesgos propios del deporte. Informé en esta inscripción cualquier lesión o problema de salud, y libero a ${esc(Config.get().nombreComplejo)} de responsabilidad por lesiones no informadas o propias de la práctica normal de la actividad.`;
            const textoImagen = `Autorizo a ${esc(Config.get().nombreComplejo)} a usar fotos y videos ${menor() ? `de ${quien}` : 'míos'} tomados durante las clases para difundir la Escuelita de fútbol y la Pretemporada en sus redes y medios.`;
            const chk = (id, marcado, titulo, texto) => `<label class="insc-check${marcado ? ' marcado' : ''}"><input type="checkbox" id="${id}"${marcado ? ' checked' : ''}><span><strong>${titulo}</strong>${texto}</span></label>`;
            return `<div class="insc-bloque">
                    <h3>¿Qué horario te queda mejor?</h3>
                    <p class="muted">Es solo una preferencia: el horario se asigna cuando cierre la inscripción y te avisamos por WhatsApp.</p>
                    <div class="insc-sinos tres">${t('manana')}${t('tarde')}${t('indistinto')}</div>
                </div>
                <div class="insc-bloque">
                    <h3>Autorizaciones</h3>
                    ${chk('i-ok-salud', d.acepta_salud, 'Salud y responsabilidad', textoSalud)}
                    ${chk('i-ok-imagen', d.acepta_imagen, 'Uso de imagen', textoImagen)}
                </div>
                <details class="insc-resumen"><summary>Revisá los datos antes de confirmar</summary>${htmlResumen()}</details>`;
        }
    };

    function htmlResumen() {
        const fila = (k, v) => (v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '');
        const e = edad();
        return `<dl>
            ${fila('Actividad', act()?.nombre)}
            ${fila('Grupo', GENEROS[d.genero])}
            ${fila('Participante', `${d.nombre || ''} ${d.apellido || ''}`.trim())}
            ${fila('DNI', d.dni)}
            ${fila('Nacimiento', d.nacimiento ? `${d.nacimiento.split('-').reverse().join('/')} (${e} años)` : '')}
            ${fila('Domicilio', [d.domicilio, d.localidad].filter(Boolean).join(', '))}
            ${menor() ? fila('Adulto responsable', `${d.tutor_nombre || ''} (${d.tutor_vinculo || ''}) · DNI ${d.tutor_dni || ''}`) : ''}
            ${fila('WhatsApp', d.telefono)}
            ${fila('Email', d.email)}
            ${fila('Lesión o problema de salud', d.lesion ? d.lesion_detalle : 'No')}
            ${fila('Obra social', d.obra_social)}
            ${fila('Emergencia', `${d.emergencia_nombre || ''} · ${d.emergencia_telefono || ''}`)}
        </dl>`;
    }

    // ---------- Leer y validar cada paso ----------
    const val = (id) => (document.getElementById(id)?.value ?? '').trim();
    const validar = {
        actividad() {
            if (!d.actividad) return ['Elegí una de las dos actividades.'];
            return null;
        },
        persona() {
            Object.assign(d, { nombre: val('i-nombre'), apellido: val('i-apellido'), dni: Utils.digitos(val('i-dni')), nacimiento: val('i-nac'), domicilio: val('i-dom'), localidad: val('i-loc') });
            if (!d.genero) return ['Elegí Femenino o Masculino.', null];
            if (d.nombre.length < 2) return ['Completá el nombre.', 'i-nombre'];
            if (d.apellido.length < 2) return ['Completá el apellido.', 'i-apellido'];
            if (d.dni.length < 7 || d.dni.length > 9) return ['Revisá el DNI: solo números, sin puntos.', 'i-dni'];
            const e = edad();
            if (e === null || e < 0 || d.nacimiento < '1920-01-01') return ['Elegí la fecha de nacimiento.', 'i-nac'];
            if (e < act().edadMin) {
                return [d.actividad === 'escuelita'
                    ? 'La Escuelita de fútbol es desde los 7 años.'
                    : 'La Pretemporada es desde los 12 años. Para chicos más chicos está la Escuelita de fútbol (volvé al paso 1).', 'i-nac'];
            }
            if (d.domicilio.length < 3) return ['Completá el domicilio.', 'i-dom'];
            if (d.localidad.length < 2) return ['Completá el barrio o la localidad.', 'i-loc'];
            return null;
        },
        contacto() {
            Object.assign(d, { telefono: Utils.digitos(val('i-tel')), email: val('i-email') });
            if (menor()) {
                Object.assign(d, { tutor_nombre: val('i-tnom'), tutor_dni: Utils.digitos(val('i-tdni')), tutor_vinculo: val('i-tvin') });
                if (d.tutor_nombre.length < 3) return ['Completá el nombre y apellido del adulto responsable.', 'i-tnom'];
                if (d.tutor_dni.length < 7 || d.tutor_dni.length > 9) return ['Revisá el DNI del adulto: solo números, sin puntos.', 'i-tdni'];
                if (!d.tutor_vinculo) return ['Elegí el vínculo con el chico o la chica.', 'i-tvin'];
            }
            if (!telOk(d.telefono)) return ['Revisá el WhatsApp: tienen que ser 10 números, con característica y sin 0 ni 15 (ej: 3794123456).', 'i-tel'];
            if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return ['Revisá el email o dejalo vacío.', 'i-email'];
            return null;
        },
        salud() {
            Object.assign(d, { lesion_detalle: val('i-lesion'), obra_social: val('i-obra'), emergencia_nombre: val('i-enom'), emergencia_telefono: Utils.digitos(val('i-etel')) });
            if (d.lesion !== true && d.lesion !== false) return ['Contanos si tiene alguna lesión o problema de salud (Sí o No).', null];
            if (d.lesion && d.lesion_detalle.length < 3) return ['Contanos qué lesión o problema de salud tiene.', 'i-lesion'];
            if (d.emergencia_nombre.length < 2) return ['Completá el nombre del contacto de emergencia.', 'i-enom'];
            if (!telOk(d.emergencia_telefono)) return ['Revisá el teléfono de emergencia: tienen que ser 10 números, con característica y sin 0 ni 15.', 'i-etel'];
            return null;
        },
        confirmar() {
            d.acepta_salud = !!document.getElementById('i-ok-salud')?.checked;
            d.acepta_imagen = !!document.getElementById('i-ok-imagen')?.checked;
            if (!d.acepta_salud) return ['Para inscribirte tenés que aceptar la declaración de salud y responsabilidad.', 'i-ok-salud'];
            if (!d.acepta_imagen) return ['Para inscribirte tenés que aceptar la autorización de uso de imagen.', 'i-ok-imagen'];
            return null;
        }
    };

    // ---------- La cancha: la pelota avanza un paso por cada etapa hasta el arco ----------
    let pasoPrevio = 0;
    function htmlCancha(n) {
        const total = PASOS.length;
        const pos = (k) => (k / total) * 100;           // el último paso deja la pelota en el área; el gol es al confirmar
        const desde = pos(pasoPrevio);
        pasoPrevio = n;
        return `<div class="insc-cancha" role="progressbar" aria-valuemin="1" aria-valuemax="${total}" aria-valuenow="${n + 1}" aria-label="Paso ${n + 1} de ${total}">
            <span class="insc-cancha-linea" aria-hidden="true"></span><span class="insc-cancha-arco" aria-hidden="true"></span>
            ${PASOS.map((_, k) => `<span class="insc-cancha-hito${k < n ? ' hecho' : ''}${k === n ? ' actual' : ''}" style="left:${pos(k) + 100 / total / 2}%" aria-hidden="true"></span>`).join('')}
            <span class="insc-cancha-pelota" style="--desde:${desde + 100 / total / 2}%; --hasta:${pos(n) + 100 / total / 2}%" aria-hidden="true"></span>
        </div>`;
    }

    // ---------- Pintar ----------
    function render(enfocar = true) {
        const p = PASOS[paso];
        const ultimo = paso === PASOS.length - 1;
        $app().innerHTML = `
            <div class="insc-cab">
                <p class="insc-paso">Paso ${paso + 1} de ${PASOS.length}${act() && paso > 0 ? ` · ${esc(act().nombre)}` : ''}</p>
                ${htmlCancha(paso)}
                <h1 id="insc-titulo" tabindex="-1">${esc(p.id === 'contacto' && menor() ? 'Adulto responsable' : p.titulo)}</h1>
            </div>
            <form id="insc-form" novalidate>
                <div class="insc-cuerpo">${vistas[p.id]()}</div>
                <p class="error-msg" id="insc-error" role="alert" hidden></p>
                <div class="insc-nav">
                    ${paso > 0 ? '<button type="button" class="btn btn-secundario" data-atras>Atrás</button>' : '<a class="btn btn-secundario" href="#" data-salir>Volver</a>'}
                    <button type="submit" class="btn${ultimo ? ' btn-confirmar' : ''}" id="insc-siguiente">${ultimo ? 'Confirmar' : 'Siguiente'}</button>
                </div>
            </form>`;
        if (enfocar) {
            document.getElementById('insc-titulo').focus({ preventScroll: true });
            window.scrollTo({ top: 0, behavior: UI.sinMovimiento() ? 'auto' : 'smooth' });
        }
    }

    function mostrarError(msg, id) {
        const e = document.getElementById('insc-error');
        e.textContent = msg;
        e.hidden = false;
        const campoEl = id && document.getElementById(id);
        if (campoEl) { campoEl.focus(); campoEl.closest('.field, .insc-check')?.classList.add('con-error'); }
        else e.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }

    async function siguiente() {
        const p = PASOS[paso];
        document.querySelectorAll('.con-error').forEach((x) => x.classList.remove('con-error'));
        const error = validar[p.id]();
        guardarBorrador();
        if (error) { mostrarError(error[0], error[1]); return; }
        UI.tic();
        if (paso < PASOS.length - 1) { paso += 1; render(); return; }
        await enviar();
    }

    async function enviar() {
        const boton = document.getElementById('insc-siguiente');
        boton.disabled = true;
        boton.textContent = 'Enviando…';
        try {
            if (DEMO) { await Utils.esperar(700); listo({ numero: 'DEMO' }); return; }
            const res = await Db.rpc('crear_inscripcion', { p: {
                actividad: d.actividad, nombre: d.nombre, apellido: d.apellido, dni: d.dni, fecha_nacimiento: d.nacimiento,
                domicilio: d.domicilio, localidad: d.localidad, telefono: tel(d.telefono), email: d.email || '',
                tutor_nombre: menor() ? d.tutor_nombre : '', tutor_dni: menor() ? d.tutor_dni : '', tutor_vinculo: menor() ? d.tutor_vinculo : '',
                obra_social: d.obra_social || '', emergencia_nombre: d.emergencia_nombre, emergencia_telefono: tel(d.emergencia_telefono),
                lesion: !!d.lesion, lesion_detalle: d.lesion ? d.lesion_detalle : '', turno_preferido: d.turno, genero: d.genero,
                acepta_salud: true, acepta_imagen: true
            } });
            listo(res);
        } catch (err) {
            boton.disabled = false;
            boton.textContent = 'Confirmar';
            mostrarError(err.message || 'No se pudo enviar. Probá de nuevo.');
        }
    }

    function listo(res) {
        const a = act();
        const titulo = menor() ? `¡${esc(d.nombre)} ya es parte de la Academia!` : '¡Ya sos parte de la Academia!';
        $app().innerHTML = `
            <div class="insc-listo">
                <div class="insc-gol" aria-hidden="true"><span class="insc-gol-red"></span><span class="insc-gol-pelota"></span></div>
                <h1 tabindex="-1" id="insc-titulo">${titulo}</h1>
                <p class="insc-listo-sub">Inscripción confirmada en <strong>${esc(a.nombre)}</strong>.${DEMO ? ' <em>(Simulación: no se guardó nada.)</em>' : ''}</p>
                <p class="insc-numero">Número de inscripción <strong>${esc(res.numero)}</strong></p>
                <h3>Qué sigue</h3>
                <ol class="insc-sigue">
                    <li>Cuando cierre la inscripción te escribimos por WhatsApp al <strong>${esc(d.telefono)}</strong> con el horario (mañana o tarde).</li>
                    <li>Arrancamos con un <strong>primer encuentro gratis</strong> para que conozcas cómo vamos a trabajar y el proyecto.</li>
                    <li>Después decidís si seguís: <strong>${esc(Utils.moneda(Escuela.MENSUALIDAD))} por mes</strong>.</li>
                </ol>
                <div class="insc-nav columna">
                    <button type="button" class="btn" data-otra>Inscribir a otra persona</button>
                    <a class="btn btn-secundario" href="index.html">Ir a reservar una cancha</a>
                </div>
            </div>`;
        pasoPrevio = 0;
        document.getElementById('insc-titulo').focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: 'auto' });
        UI.confeti?.();
        // Para anotar a un hermano: se conservan contacto, domicilio y emergencia.
        const conservar = ['telefono', 'email', 'tutor_nombre', 'tutor_dni', 'tutor_vinculo', 'domicilio', 'localidad', 'emergencia_nombre', 'emergencia_telefono', 'actividad'];
        d = Object.fromEntries(conservar.filter((k) => d[k]).map((k) => [k, d[k]]));
        d.turno = 'indistinto';
        guardarBorrador();
    }

    // ---------- Portada de la Academia y navegación ----------
    const DEMO = new URLSearchParams(location.search).get('demo') === '1';
    const puede = () => DEMO || Escuela.abierta();

    function pintarPortada() {
        const cta = document.getElementById('aca-cta');
        const nota = document.getElementById('aca-cta-nota');
        const reloj = document.getElementById('aca-reloj');
        if (puede()) {
            cta.textContent = 'Inscribirme';
            cta.classList.remove('esperando');
            nota.textContent = 'Te lleva 2 minutos.';
            reloj.hidden = true;
            return true;
        }
        const falta = Math.max(0, Escuela.ABRE - Date.now());
        const sg = Math.floor(falta / 1000);
        const partes = [[Math.floor(sg / 86400), 'días'], [Math.floor(sg / 3600) % 24, 'horas'], [Math.floor(sg / 60) % 60, 'min'], [sg % 60, 'seg']];
        reloj.hidden = false;
        reloj.innerHTML = `<p>Las inscripciones abren el ${esc(Escuela.textoApertura)}</p><div>${partes.map(([n, t]) => `<span><b>${String(n).padStart(2, '0')}</b>${t}</span>`).join('')}</div>`;
        cta.textContent = 'Inscripciones muy pronto';
        cta.classList.add('esperando');
        nota.textContent = 'Volvé a esta página hoy a las 12 h.';
        return false;
    }

    function mostrar() {
        const enForm = location.hash === '#inscribirme' && puede();
        document.getElementById('aca-landing').hidden = enForm;
        document.getElementById('aca-form').hidden = !enForm;
        if (enForm) {
            if (!$app().firstElementChild) { cargarBorrador(); paso = 0; pasoPrevio = 0; }
            render(false);
            window.scrollTo({ top: 0, behavior: 'auto' });
        } else if (location.hash === '#inscribirme') {
            history.replaceState(null, '', location.pathname + location.search);
            document.getElementById('aca-reloj').scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
    }

    // ---------- Eventos ----------
    document.addEventListener('submit', (e) => {
        if (e.target.id !== 'insc-form') return;
        e.preventDefault();
        siguiente();
    });
    document.addEventListener('click', (e) => {
        const t = e.target;
        const op = t.closest('[data-actividad]');
        if (op && op.tagName === 'BUTTON') {
            d.actividad = op.dataset.actividad; guardarBorrador(); UI.tic();
            document.querySelectorAll('[data-actividad]').forEach((b) => { const si = b === op; b.classList.toggle('elegida', si); b.setAttribute('aria-pressed', String(si)); });
            document.getElementById('insc-error').hidden = true;
            return;
        }
        const ls = t.closest('[data-lesion]');
        if (ls) {
            d.lesion = ls.dataset.lesion === 'true'; UI.tic();
            document.querySelectorAll('[data-lesion]').forEach((b) => { const si = b === ls; b.classList.toggle('elegida', si); b.setAttribute('aria-pressed', String(si)); });
            const box = document.getElementById('i-lesion-box');
            box.hidden = !d.lesion;
            if (d.lesion) document.getElementById('i-lesion').focus();
            guardarBorrador();
            return;
        }
        const ge = t.closest('[data-genero]');
        if (ge) {
            d.genero = ge.dataset.genero; UI.tic();
            document.querySelectorAll('[data-genero]').forEach((b) => { const si = b === ge; b.classList.toggle('elegida', si); b.setAttribute('aria-pressed', String(si)); });
            guardarBorrador();
            document.getElementById('insc-error').hidden = true;
            return;
        }
        const tu = t.closest('[data-turno]');
        if (tu) {
            d.turno = tu.dataset.turno; UI.tic();
            document.querySelectorAll('[data-turno]').forEach((b) => { const si = b === tu; b.classList.toggle('elegida', si); b.setAttribute('aria-pressed', String(si)); });
            guardarBorrador();
            return;
        }
        if (t.closest('[data-copiar-tutor]')) {
            document.getElementById('i-enom').value = d.tutor_nombre || '';
            document.getElementById('i-etel').value = d.telefono || '';
            return;
        }
        if (t.closest('[data-atras]')) {
            const p = PASOS[paso];
            if (p.id !== 'actividad') { try { validar[p.id](); } catch (_) { /* solo guarda lo escrito */ } guardarBorrador(); }
            paso -= 1; render(); return;
        }
        if (t.closest('[data-otra]')) { paso = 0; pasoPrevio = 0; render(); return; }
        if (t.closest('[data-salir]')) { e.preventDefault(); history.replaceState(null, '', location.pathname + location.search); mostrar(); return; }
        const cta = t.closest('#aca-cta');
        if (cta && !puede()) { e.preventDefault(); document.getElementById('aca-reloj').scrollIntoView({ block: 'center', behavior: 'smooth' }); UI.tic(); }
    });
    document.addEventListener('change', (e) => {
        if (e.target.id === 'i-nac') {
            const ed = Escuela.edad(e.target.value);
            const ayuda = document.getElementById('i-edad');
            if (ayuda) ayuda.textContent = ed !== null && ed >= 0 ? `Tiene ${ed} años.` : 'Tocá para elegir la fecha.';
        }
        if (e.target.matches('.insc-check input')) e.target.closest('.insc-check').classList.toggle('marcado', e.target.checked);
    });

    window.addEventListener('hashchange', mostrar);
    document.addEventListener('DOMContentLoaded', () => UI.arrancar('academia', () => {
        document.getElementById('aca-demo').hidden = !DEMO;
        if (DEMO) document.querySelectorAll('a[href="#inscribirme"]').forEach((a) => { a.href = '?demo=1#inscribirme'; });
        document.getElementById('aca-precio').textContent = Utils.moneda(Escuela.MENSUALIDAD);
        if (!pintarPortada()) {
            const t = setInterval(() => { if (pintarPortada()) clearInterval(t); }, 1000);
        }
        UI.revelar('.aca-programa, .aca-como');
        mostrar();
    }));
})();
