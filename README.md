# Un Show Más · Sistema de reservas de canchas

Web de reservas del complejo **Un Show Más Fútbol 5** con **seña por Mercado Pago**, **base de datos en la
nube** (Supabase) y **panel de gestión** para el dueño y el personal. En producción desde el 1/12/2026.

- **Web:** https://ojedita.com (también `https://sistema-de-reservas-virid.vercel.app`)
- **Panel:** https://ojedita.com/admin
- **Repositorio:** `alejolegal/sistema-de-reservas` · rama de trabajo `claude/ecstatic-keller-di259z` → PR a `main`
  → Vercel publica solo.

> Para seguir trabajando en un chat nuevo: leé también **`CLAUDE.md`** (reglas de trabajo y precauciones)
> y la sección **7. Cómo retomar en un chat nuevo**.

---

## 1. Qué hace

### Clientes (web pública)
- Eligen cancha, día (tira deslizable con flechas en PC) y horario libre; ven precio, seña y resto.
- Reservan **sin cuenta** (nombre + WhatsApp) o con cuenta (puntos + historial).
- **Pagan seña + comisión de Mercado Pago** (hoy $5.000 + $500). La web aclara que la comisión la cobra
  Mercado Pago, no el complejo. El checkout muestra dos renglones.
- **"Gana el que paga primero":** ir a pagar **no aparta** el horario. Se reserva al instante cuando se acredita
  el pago. Si dos pagan el mismo horario, entra el primero y al segundo **se le devuelve la plata automáticamente**.
- Si vuelven de Mercado Pago sin pagar, el intento se descarta al instante. El link de pago vence en 20 min.
- Comprobante (`reserva.html?id=…&t=…`): código, estado, agendar en Google Calendar, avisar al grupo,
  cómo llegar, cancelar (según política), y estados especiales ("lo pagó otro antes", "suspendido por clima").
- "Mis reservas" funciona sin cuenta (guarda las reservas hechas desde ese celular).
- Torneos: página "En desarrollo" con botón de WhatsApp para anotarse a novedades.
- **Descargar la app** (`instalar.html`): opción **"Descargar app" en el menú principal** (se oculta si ya está
  instalada), link en el pie y aviso cerrable en el inicio del celular. Pasos para Android (Chrome) e iPhone (Safari):
  se marcan y muestran primero los del celular detectado (en computadora no se marca ninguno); en Android con Chrome hay botón de descarga directa
  (`beforeinstallprompt`). Es una PWA: `manifest.webmanifest` + íconos de `assets/img/marca/`; no necesita tiendas.
- **Confirmar turno (compacto):** primero los datos (nombre y WhatsApp si no tiene cuenta), después un cuadro
  "Pagás ahora / En la cancha" y la política en una línea. El resto (gana quien paga primero, comisión, no hace falta
  cuenta de Mercado Pago, reservar por WhatsApp) está plegado en **"Cómo funciona el pago"**.
- **Promo de temporada** (`ajustes.datos.promo`, se edita en Ajustes y cobros): precio especial por hora en una cancha
  para los turnos que se **juegan** entre dos fechas. La web muestra un aviso grande al entrar (una vez por visita),
  un cartel con cuenta regresiva, el precio tachado en la tarjeta y la etiqueta "Promo" en los días que aplica.
  La base cobra lo mismo (`precio_hora_en`, migración 010), también en turnos cargados a mano y turnos fijos.
- **Fiestas:** del 1/12 al 6/1 las páginas públicas cambian solas a una **paleta navideña** (rojo, dorado, verde pino y
  crema): un script corto en el `<head>` pone la clase `fiestas` en `<html>` antes de pintar y `css/main.css` cambia las
  variables (sin costo de rendimiento). Además: guirnalda de luces (solo CSS), "Felices fiestas" y logo con gorro
  `assets/img/marca/logo-navidad-640.webp`. El panel de gestión no cambia. Se apaga sola el 7/1.
- **Tarjetas de canchas parejas:** en computadora las tres miden lo mismo y no cambian de tamaño al elegir horario
  (el resumen del turno ocupa su lugar desde el principio; en celular ese lugar vacío se oculta).

### Panel (`/admin`)
| Pestaña | Dueño | Control |
|---|---|---|
| **Grilla del día** (canchas × horas, en vivo, cobro de saldo, asistencia, notas, suspender el día) | ✅ | ✅ |
| **Cargar turno** (reservas por WhatsApp/teléfono/mostrador; calendario 2 semanas; confirmación por WhatsApp) | ✅ | ✅ |
| **Agenda** (lista con filtros, 25 por página) | ✅ | ✅ |
| **Clientes** (todos los que reservaron, 25 por página, WhatsApp) | ✅ (+ roles y contraseñas) | ✅ solo ver |
| **Turnos fijos** semanales (se generan 8 semanas, renovación nocturna) | ✅ | ❌ |
| **Estadísticas** (facturación, mapa de calor, por cancha, origen, top clientes, clima) | ✅ | ❌ |
| **Canchas y horarios** / **Ajustes y cobros** | ✅ | ❌ |

- **Control** = rol del personal (antes "empleado"). Solo cancela turnos **cargados a mano**; nunca devuelve señas
  ni cancela turnos pagados online (bloqueado también en servidor y base).
- **Suspensión por clima:** desde el detalle del turno o para todo el día (grilla). El turno se cancela, la
  **seña no se devuelve y queda "a favor"**. Luego, en Cargar turno, al escribir el nombre/WhatsApp del cliente se
  sugiere **usar la seña a favor**; el turno nuevo queda vinculado (`reprogramada_de`) y la seña pasa a "usada".
  Si el turno nuevo ya se cargó a mano, el detalle ofrece **"Usar la seña a favor … en este turno"**.
  Aviso de "señas a favor sin usar", filtros en Agenda y resumen en Estadísticas (no cuentan como cancelaciones).
- Avisos en el panel: modo demo/real de pagos, señas a devolver a mano, señas a favor sin usar.

---

## 2. Arquitectura

```
Navegador (HTML + CSS + JS sin compilación; supabase-js 2.119.0 en vendor/)
  │ lee disponibilidad (RPC ocupacion), sesión, panel ───────────► Supabase (Postgres + Auth + Realtime + pg_cron)
  │ reservar / pagar / cancelar ──► Vercel Functions /api (Node 22, ESM)
  │                                      │  service_role ──────────► Supabase
  └── checkout ──► Mercado Pago ◄────────┘  preferencias, webhook, devoluciones
```

- Toda la hora es **Argentina (UTC-3)**, independiente del celular. `Utils` usa fechas "de pared" (campos UTC).
- **Regla anti-superposición en la base:** `EXCLUDE USING gist (cancha_id, fecha, franja)` para estados
  `pendiente_pago` y `confirmada`. El estado `pagando` (intento de Mercado Pago) **no** entra en esa regla.
- Estados de reserva: `pagando` (MP sin pagar, no bloquea) · `pendiente_pago` (solo transferencias) ·
  `confirmada` · `cancelada` · `vencida`. "Jugada" = confirmada que ya terminó (solo visual).
- `pago_estado`: pendiente, aprobado, demo, en_cancha, manual, confirmado_admin, reembolsado,
  reembolso_pendiente, sin_reembolso, **credito** (seña a favor de un turno suspendido).
- Columnas especiales: `cargo_servicio` (comisión MP cobrada), `suspension` (clima/otro), `credito_estado`
  (a_favor/usado), `reprogramada_de` (turno original), `token` (link privado del comprobante).

### Archivos
```
index.html  reserva.html  perfil.html  login.html  admin.html  torneos.html  instalar.html
css/  main.css (tokens de marca y base) · components.css (web pública) · admin.css (panel)
js/   env.js (URL + anon key públicas) · utils.js (hora AR, formato) · db.js (Supabase + /api)
      config.js (ajustes) · auth.js (roles) · booking.js (reglas de reserva, precio, comisión)
      ui.js (modales, avisos, carruseles, paginador, descarga de la app) · app.js · reserva.js · perfil.js · login.js · instalar.js
      admin.js (núcleo, grilla, agenda, detalle, suspensión) · admin-cargar.js · admin-fijos.js
      admin-estadisticas.js · admin-ajustes.js (clientes, canchas, ajustes, exportar)
api/  reservar · pago-demo · verificar-pago · abandonar · mp-webhook · cancelar · admin-clave · estado
      mantener-activa (cron diario) · _lib/ (http, supabase, mercadopago, pagos = aplicar pago + devolución automática)
supabase/migrations/  001 a 010 (ver abajo)
assets/img/  todas las imágenes · marca/ = logo (original SVG no se publica) + favicons + íconos + compartir.jpg
docs/  GUIA-DUENO.md (uso del panel) · GUIA-MERCADOPAGO.md (conectar MP)
scripts/dev.mjs  servidor local que imita Vercel
```

### Migraciones (todas YA aplicadas en producción, en orden)
| # | Qué hace |
|---|---|
| 001 | Esquema completo: tablas, RLS, funciones (crear_reserva, confirmar_pago, ocupacion, ver_reserva, turnos fijos…), pg_cron, datos iniciales |
| 002 | `staff_marcar_devuelta` (registrar devolución manual) |
| 003 | Retención de pago 10 min (luego reemplazada) |
| 004 | Anti-abuso (1 intento por WhatsApp, 2 por IP) — luego aplica solo a transferencias |
| 005 | Rol `empleado` → `control`; turnos fijos solo dueño |
| 006 | **Gana el que paga primero** (estado `pagando`) |
| 007 | **Comisión MP** (`cargo_servicio`, ajuste `comisionMP`) |
| 008 | **Suspensión por clima** (`suspender_reserva`, `usar_credito`, pago_estado `credito`) |
| 009 | `vincular_credito` + al suspender se limpia asistencia/cobro |
| 010 | **Promo de temporada** (`precio_hora_en`; `crear_reserva` y `generar_turnos_fijos` la usan) |

Proyecto desde cero: ejecutar 001→010 en el SQL Editor de Supabase; desactivar "Confirm email" en Auth; registrarse
en la web y `update perfiles set rol = 'duenio' where email = '…';`.

### Tareas automáticas
- pg_cron `vencer-pendientes` cada minuto (vence intentos `pagando`/`pendiente_pago`).
- pg_cron `generar-turnos-fijos` diario 04:15 AR.
- Vercel cron `/api/mantener-activa` diario 08:17 AR (evita que el plan gratis de Supabase pause la base).

---

## 3. Infraestructura y configuración actual

| Servicio | Dato |
|---|---|
| Supabase | proyecto `uqmxigfvjnoidcxkubhy` (us-east-2), plan gratis |
| Vercel | proyecto `sistema-de-reservas` (cuenta alejo-legal, plan Hobby), producción desde `main` |
| Dominio | `ojedita.com` en Spaceship (a nombre del desarrollador). DNS: `A @ 216.198.79.1` y `CNAME www → 4d02c50dd4a11872.vercel-dns-017.com`. `www` redirige a la raíz |
| Mercado Pago | credenciales de **producción** del complejo cargadas (cobro real) |

**Variables de entorno en Vercel:** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (sensible), `MP_ACCESS_TOKEN`
(sensible, producción), `SITIO_URL=https://ojedita.com`. Opcional: `MP_WEBHOOK_SECRET`.
Sin `MP_ACCESS_TOKEN` el sistema pasa a **modo demostración** (pago simulado, cartel visible).

**Ajustes actuales del complejo** (se cambian desde el panel): seña $5.000 · comisión MP $500 · link de pago
20 min · cancelar hasta 3 hs antes · **la seña no se devuelve** si el cliente cancela · horario 9 a 24 ·
reserva hasta 7 días antes · máx. 2 horas seguidas · transferencia desactivada · WhatsApp 5493794789285.
Promo de fin de año: **Fútbol 7 a $40.000** (lista $50.000) para turnos del **9 al 16/12/2026**.

**Cuentas:** dueño `admin@unshowmas.com` · control `control@unshowmas.com`. Hay clientes reales registrados.

---

## 4. Marca y tono
- **Sin emojis** en la web, el panel y los mensajes a clientes (tono serio). Solo ✓ / ✕ como íconos de estado.
Colores definidos una sola vez en `css/main.css` (`:root`), tomados del logo (pelota + banda verde):
`--marca #15702c` (botones/títulos) · `--marca-oscuro #0c2a14` (encabezado) · `--acento #3cc80a` (lima, **solo
con texto oscuro**) · `--fondo #f6f8f2` · `--enlace`. Estados (verde/rojo/ámbar) reservados para estados.
Logo nuevo **sin personajes** (se quitaron Mordecai y Rigby por derechos de autor).

---

## 5. Desarrollo local
```bash
SUPABASE_URL=https://uqmxigfvjnoidcxkubhy.supabase.co SUPABASE_SERVICE_ROLE_KEY=… node scripts/dev.mjs
```
Abre `http://localhost:3000`. Sin `MP_ACCESS_TOKEN` corre en modo demo (pago simulado). En el contenedor de
Claude hace falta `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`.

---

## 6. Pendientes y advertencias
- **Renovar el Access Token de Mercado Pago** cuando vuelva el cliente (se pegó en un chat). Se renueva en MP →
  Credenciales de producción → Renovar, y se reemplaza `MP_ACCESS_TOKEN` en Vercel + Redeploy.
- **Legal:** la comisión MP a cargo del cliente podría verse como recargo por tarjeta (Ley 25.065). Si hace falta,
  cambiar el texto a "Cargo por reserva online" (`Booking.TEXTO_COMISION` en `js/booking.js`).
- **Ahorro de comisión:** en la cuenta de MP del complejo conviene elegir acreditación a 30 días (≈1,5–1,8 % + IVA en
  vez de ≈6,3–6,6 % inmediato). No requiere cambios en la web.
- **Planes gratis:** Vercel Hobby es para uso no comercial (pasar a Pro o migrar si se exige). Supabase gratis no tiene
  backups descargables: exportar la "Copia completa (JSON)" desde el panel una vez por mes.
- Nombre "Un Show Más" = nombre de la serie en Latinoamérica: riesgo bajo, pero existe.
- Recuperación de contraseña por mail no disponible (SMTP gratis limitado): el dueño asigna una nueva desde Clientes.

---

## 7. Cómo retomar en un chat nuevo
1. En claude.ai/code abrir una sesión nueva sobre el repositorio `alejolegal/sistema-de-reservas`, eligiendo el
   entorno **"sistema-de-reservas"** (ya tiene permitidos Supabase, Vercel y ojedita.com).
2. Primer mensaje sugerido:
   > Leé el README.md y el CLAUDE.md del proyecto y seguimos desde donde quedamos. Trabajá en la rama
   > `claude/ecstatic-keller-di259z` y publicá con PR a `main` como venimos haciendo.
3. Si hay que tocar la base o Vercel, Claude va a pedir de nuevo los tokens (Supabase: supabase.com/dashboard/account/tokens ·
   Vercel: vercel.com/account/settings/tokens) con el formulario seguro. **Nunca pegarlos en el chat.**
4. Historial de cambios: los PR en GitHub explican cada mejora con sus pruebas.

