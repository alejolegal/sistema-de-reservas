// js/rachas-pagina.js - Página de Rachas: tu racha, tus grupos, crear grupo y sumarse con el link de invitación.

(() => {
    const $ = (id) => document.getElementById(id);
    const esc = Utils.esc;
    const params = new URLSearchParams(location.search);
    const DEMO = params.get('demo') === '1';

    document.addEventListener('DOMContentLoaded', () => UI.arrancar('rachas', iniciar));

    async function iniciar() {
        const u = Auth.usuario();
        if (u) { $('rc-nombre').value = u.nombre || ''; $('rc-tel').value = u.telefono || ''; }
        $('rh-fuego').innerHTML = Rachas.fuego({ actual: 6, jugo_esta_semana: true }, 'gigante');
        $('rp-crear').addEventListener('submit', crear);
        if (DEMO) { demo(); return; }
        const codigo = (params.get('unirse') || '').toUpperCase().trim();
        await Promise.all([pintarMia(), pintarGrupos(), codigo ? invitacion(codigo) : null]);
    }

    async function pintarMia() {
        const r = await Rachas.delVisitante();
        if (!r) return;
        $('rp-mia').innerHTML = Rachas.tarjeta(r);
        Rachas.revisarFestejo('yo', r);
    }

    async function pintarGrupos() {
        let grupos = [];
        try { grupos = await Rachas.misGrupos(); } catch (e) { $('rp-grupos').innerHTML = `<p class="vacio">${esc(e.message)}</p>`; return; }
        $('rp-grupos').innerHTML = grupos.length
            ? grupos.map(Rachas.tarjetaGrupo).join('')
            : '<p class="vacio">Todavía no estás en ningún grupo. Creá uno abajo o pedile el link a un amigo.</p>';
        grupos.forEach((g) => { Rachas.guardarCodigo(g.codigo); Rachas.revisarFestejo(`g:${g.codigo}`, g, g.nombre); });
    }

    async function invitacion(codigo) {
        const caja = $('rp-unirse');
        let g = null;
        try { [g] = await Db.rpc('ver_grupos_racha', { p_codigos: [codigo] }); } catch (_) { /* nada */ }
        caja.hidden = false;
        if (!g) { caja.innerHTML = '<p class="vacio">No encontramos ese grupo. Pedile a tu amigo que te reenvíe el link.</p>'; return; }
        if (Rachas.codigosGuardados().includes(g.codigo)) { caja.innerHTML = `<p>Ya estás en <strong>${esc(g.nombre)}</strong>. Mirá su racha abajo.</p>`; return; }
        const u = Auth.usuario();
        caja.innerHTML = `<div class="rp-invitado">
                ${Rachas.fuego(g)}
                <div><p class="rachas-kicker">Te invitaron</p><h2>${esc(g.nombre)}</h2>
                <p class="muted">${g.miembros.map((m) => esc(m.nombre)).join(', ')} · racha de ${g.actual} ${g.actual === 1 ? 'semana' : 'semanas'}</p></div>
            </div>
            <form id="rp-unirse-form" novalidate>
                <div class="form-grid cols-2">
                    <div class="field"><label for="ru-nombre">Tu nombre</label><input id="ru-nombre" maxlength="60" required autocomplete="name" value="${esc(u?.nombre || '')}"></div>
                    <div class="field"><label for="ru-tel">Tu WhatsApp</label><input id="ru-tel" type="tel" inputmode="numeric" required placeholder="Ej: 3794123456" autocomplete="tel" value="${esc(u?.telefono || '')}"></div>
                </div>
                <button type="submit" class="btn">Sumarme al grupo</button>
            </form>`;
        $('rp-unirse-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            await UI.conBoton(e.submitter || e.target.querySelector('button'), 'Sumándote…', async () => {
                try {
                    const nuevo = await Db.rpc('unirse_grupo_racha', { p_codigo: g.codigo, p_mi_nombre: $('ru-nombre').value, p_telefono: $('ru-tel').value });
                    Rachas.guardarCodigo(nuevo.codigo);
                    caja.innerHTML = `<p>Listo, ya sos parte de <strong>${esc(nuevo.nombre)}</strong>.</p>`;
                    Rachas.celebrar({ titulo: `¡Te sumaste a ${nuevo.nombre}!`, texto: 'Ahora tus turnos también mantienen vivo el fuego del grupo.', n: nuevo.actual, r: nuevo });
                    history.replaceState(null, '', 'rachas.html');
                    pintarGrupos();
                } catch (err) { UI.toast(err.message, 'error'); }
            });
        });
    }

    async function crear(e) {
        e.preventDefault();
        const boton = e.submitter || e.target.querySelector('button');
        if (DEMO) { UI.toast('Esto es una simulación: no se crea nada.'); return; }
        await UI.conBoton(boton, 'Creando…', async () => {
            try {
                const g = await Db.rpc('crear_grupo_racha', { p_nombre: $('rc-grupo').value, p_mi_nombre: $('rc-nombre').value, p_telefono: $('rc-tel').value });
                Rachas.guardarCodigo(g.codigo);
                $('rc-grupo').value = '';
                await pintarGrupos();
                Rachas.celebrar({ titulo: `¡Grupo ${g.nombre} creado!`, texto: 'Invitá a tus amigos por WhatsApp: cada uno que se suma y juega les da un comodín.', n: g.actual, r: g });
                document.querySelector(`[data-grupo="${g.codigo}"]`)?.scrollIntoView({ behavior: UI.sinMovimiento() ? 'auto' : 'smooth', block: 'center' });
            } catch (err) { UI.toast(err.message, 'error'); }
        });
    }

    // Simulación (rachas.html?demo=1): grupos de ejemplo y festejo, sin tocar la base
    function demo() {
        const ej = (codigo, nombre, actual, ultimas, miembros, extra = {}) => ({ codigo, nombre, actual, mejor: actual, jugo_esta_semana: true, turno_esta_semana: false, comodines: 1, ultimas, miembros: miembros.map((n, i) => ({ nombre: n, creador: !i })), ...extra });
        const grupos = [
            ej('DEMO01', 'Los del martes', 6, ['no', 'no', 'si', 'si', 'lluvia', 'si', 'si', 'si'], ['Juan P.', 'Lucas R.', 'Mati G.', 'Nico S.']),
            ej('DEMO02', 'Pádel de los jueves', 3, ['antes', 'antes', 'antes', 'antes', 'antes', 'si', 'comodin', 'si'], ['Sofi M.', 'Caro L.'], { comodines: 0 }),
            ej('DEMO03', 'Fútbol 7 amigos', 2, ['antes', 'antes', 'antes', 'antes', 'antes', 'si', 'si', 'no'], ['Pablo D.', 'Fede A.', 'Tincho B.'], { jugo_esta_semana: false })
        ];
        $('rp-mia').innerHTML = Rachas.tarjeta({ actual: 6, mejor: 6, jugo_esta_semana: true, turno_esta_semana: false, ultimas: [false, false, true, true, true, true, true, true], total_semanas: 6 });
        $('rp-grupos').innerHTML = `<p class="aca-demo">Simulación: así se ven los grupos. No se guarda nada.</p>${grupos.map(Rachas.tarjetaGrupo).join('')}`;
        setTimeout(() => Rachas.celebrar({ titulo: '¡La racha de Los del martes sube a 6 semanas!', texto: Rachas.textoMeta(6), n: 6, r: grupos[0] }), 600);
    }
})();
