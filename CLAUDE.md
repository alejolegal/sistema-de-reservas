# Instrucciones para Claude (leer antes de trabajar)

Sistema de reservas en **producción con clientes reales** (https://ojedita.com). Contexto completo en `README.md`.
El usuario es el desarrollador (Alejo); el cliente final es el dueño del complejo. Hablar en **español rioplatense**,
simple y sin tecnicismos innecesarios (el dueño y el personal no son técnicos).

## Forma de trabajo
- Trabajar en la rama `claude/ecstatic-keller-di259z`. Cada cambio: commit → push → PR a `main` → merge
  (el usuario dio autorización total para publicar) → Vercel publica solo en ~1 min → verificar en ojedita.com
  (si algo parece viejo, puede ser la caché de Vercel unos segundos).
- GitHub: usar `gh api` REST (no hay `gh pr`). Crear PR: `gh api repos/alejolegal/sistema-de-reservas/pulls -f title=… -f head=… -f base=main -F body=@archivo`;
  merge: `gh api -X PUT …/pulls/N/merge -f merge_method=merge -f sha=<sha completo>`.
- Cambios de base de datos: nuevo archivo `supabase/migrations/0NN_nombre.sql` y aplicarlo con la API de
  administración de Supabase (`POST https://api.supabase.com/v1/projects/uqmxigfvjnoidcxkubhy/database/query`).
  Si una función ya existe, partir de su última versión (ej. `crear_reserva` está en 007).
- Accesos: los tokens de Supabase (cuenta) y de Vercel **vencen**; pedir uno nuevo con el formulario seguro de
  credenciales (nunca por el chat). La clave `service_role` se obtiene de la API de Supabase y no se imprime.
- Probar en el navegador con Playwright (celular y escritorio) antes de publicar. Revisar capturas.

## ⚠️ Precauciones con datos reales (muy importante)
- **Nunca probar sobre fechas con reservas reales.** Usar fechas lejanas sin reservas (ej. 2027) y verificar antes
  con un `select count(*)`. Una vez se suspendieron 5 turnos reales por probar en "ayer": se restauraron.
- Datos de prueba siempre marcados (`notas = 'PRUEBA-…'`) y usuarios temporales `@example.com`; borrarlos al terminar.
- No borrar reservas ni perfiles reales. No tocar la seña/política sin que el usuario lo pida.
- No mandar WhatsApp ni cobrar nada real en pruebas (el sistema solo arma links de WhatsApp).
- Nada de secretos en el código ni en el chat (MP token y service_role solo en Vercel).

## Reglas de negocio clave (no romper)
- Gana el que paga primero (estado `pagando` no bloquea; devolución automática al segundo: `api/_lib/pagos.js`).
- Comisión MP (`comisionMP`) solo en pagos online; seña descuenta del total; turnos manuales sin comisión.
- Rol `control`: grilla, cargar turno, agenda, clientes (solo ver). Solo cancela turnos manuales; nunca devuelve.
- Suspensión por clima: seña queda "a favor" → `usar_credito` / `vincular_credito`.
- **Sin emojis** en textos de la web, del panel ni en mensajes a clientes (el dueño quiere un tono serio). Solo ✓ / ✕ como íconos de estado.
- Temporada de fiestas (1/12 al 6/1): paleta navideña automática (`html.fiestas` en `css/main.css`); después se vuelve
  solo al diseño tradicional verde. Efectos/animaciones: sección EFECTOS de `css/components.css` (solo opacidad/transform).
- Academia (Escuelita y Pretemporada): mundo aparte con identidad propia (azul noche + verde lima, variables `--aca-*`);
  no mostrar días ni fecha de inicio de clases. Rol `profesor` con su panel (`profesor.html`: alumnos, asistencia,
  cuotas); nunca probar escribiendo cuotas/asistencias sobre alumnos reales (simular la base en Playwright).
  A futuro: que los alumnos vean planes y progreso en la web, configurado por el profesor.
- Rachas (semanas seguidas jugando, por número de WhatsApp; personales y en grupo con comodines): sin ranking público
  (el dueño lo pidió así, era injusto); se compite por metas "por premios y beneficios", nunca prometer premios concretos.
  Fueguito y festejos solo con CSS (opacidad/transform), sin emojis.
- Diseño: colores solo vía variables de `css/main.css`; grillas parejas (sin campos sueltos); sin barras de
  desplazamiento visibles (carruseles con flechas/deslizar); paginador `UI.paginador` para listas largas.
