// js/instalar.js - Página "Instalar la app": muestra los pasos según el celular y,
// en Android/Chrome, un botón que instala la app directamente.

document.addEventListener('DOMContentLoaded', () => UI.arrancar('instalar', () => {
    const $ = (id) => document.getElementById(id);
    document.querySelectorAll('[data-nombre]').forEach((el) => { el.textContent = Config.get().nombreComplejo; });

    if (UI.appInstalada()) { $('instalada').hidden = false; return; }

    // Pasos del celular de la persona primero
    const so = UI.sistemaCelular();
    if (so === 'ios') $('pasos-ios').parentElement.prepend($('pasos-ios'));
    document.getElementById(so === 'ios' ? 'pasos-ios' : 'pasos-android').classList.add('destacado');

    const boton = $('btn-instalar');
    const mostrarBoton = () => { boton.hidden = !UI.puedeInstalar(); };
    mostrarBoton();
    window.addEventListener('app-instalable', mostrarBoton);
    boton.addEventListener('click', async () => {
        const ok = await UI.instalar();
        if (ok) { boton.hidden = true; $('instalada').hidden = false; }
    });
}));
