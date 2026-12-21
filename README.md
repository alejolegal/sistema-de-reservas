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
- **Academia Un Show Más** (`academia.html`, `js/inscripcion.js`, `js/escuela.js`; menú "Academia"): Escuelita de
  fútbol (desde 7 años) y Pretemporada (desde 11), **femenino y masculino** (el paso 2 pide la categoría; migración 013). Tiene **identidad propia** (azul noche y verde lima, variables `--aca-*`
  en `css/main.css`, sección ACADEMIA de `css/components.css`; no cambia en fiestas). Portada propia con cuenta regresiva,
  programas y "Cómo funciona"; el botón "Inscribirme" abre el recorrido de 5 pasos (`academia.html#inscribirme`) con una
  cancha como barra de avance y un gol al confirmar. Abre el **16/12/2026 a las 12:00** (migración 012) (antes la base rechaza).
  Menores de 18: datos del adulto responsable. Declaración de salud y responsabilidad + uso de imagen obligatorias.
  Primera clase gratis y $ 25.000 por mes (no se publican días ni fecha de inicio). **Simulación** sin guardar nada:
  `academia.html?demo=1` (link en el panel). `inscripcion.html` redirige a la Academia. En la portada hay un bloque
  de la Academia con un solo botón. El dueño ve los inscriptos en el panel (pestaña **Academia**: buscador, ficha,
  "Marcar contactado", "Dar de baja", notas, filtro por categoría y **Descargar Excel**) con un tablero "Cómo va la
  inscripción" (por actividad y categoría, por día, horario preferido, edades y seguimiento). En el resumen general del
  panel el dueño tiene una franja "Academia" con el total y los de hoy, que lleva a esa pestaña.
- **Panel del profesor** (`profesor.html`, `js/profesor.js`; rol `profesor`, migración 015): Alumnos (ficha, horario
  asignado mañana/tarde, estado Nuevo → Contactado → Alumno activo → Baja, WhatsApp, "Copiar teléfonos" para listas de
  difusión), Asistencia (día + grupo, Vino/Faltó; tabla `academia_asistencias`), Cuotas (por mes; cobrar, anular,
  recordar por WhatsApp, Excel; tabla `academia_pagos`, una por alumno y mes) y Resumen. Pagan cuota los "Alumno activo";
  cobrar la cuota pasa al alumno a activo solo. El profesor NO es personal (`es_staff()`): no ve turnos ni clientes.
  RLS con `es_academia()` (profesor o dueño). El dueño entra al mismo panel y, en la pestaña Academia del suyo, ve las
  cuotas cobradas y quién es el profesor. El profesor se elige en **Clientes → columna Cuenta** (Cliente / Control / Profesor; `cambiar_rol`), con el filtro
  **Equipo** para ver de un vistazo quiénes son Control y Profesor.
- **Rachas** (`rachas.html`, `js/rachas.js`, `js/rachas-pagina.js`; migraciones 016 y 017; menú "Rachas"):
  semanas seguidas (lunes a domingo) jugando al menos un turno confirmado. Va por **número de WhatsApp** (`clave_tel`),
  porque casi todos reservan sin cuenta.
  - **Personal:** `mi_racha` (con cuenta) o `racha_reserva` (con el enlace del turno guardado en el celular).
  - **En grupo (lo principal):** `racha_grupos` + `racha_miembros`. Alguien crea el grupo (`crear_grupo_racha`) y manda
    el link `rachas.html?unirse=CODIGO` por WhatsApp; los amigos se suman con nombre y WhatsApp (`unirse_grupo_racha`),
    sin cuenta. La semana cuenta si **cualquiera** del grupo jugó; se cuenta desde que se creó el grupo
    (`racha_grupo`). Justicia: semana con turno suspendido por lluvia = protegida (no corta); cada amigo invitado que
    se suma y juega da un **comodín** (máx. 2 guardados) que salva una semana. Límites: 20 por grupo, 5 grupos por
    persona, 10 grupos por hora por conexión. El celular guarda los códigos (`localStorage.gruposRacha`).
  - **Sin ranking público** (era injusto para los que juegan poco): se compite por **metas** de 4, 8, 12, 24 y 52
    semanas "por premios y beneficios" (a definir; no prometer premios concretos). `ranking_rachas` quedó sin permisos.
    En el inicio solo se muestra cuántos grupos tienen el fuego encendido (`rachas_resumen`).
  - **Fueguito** (CSS puro, sin emojis ni imágenes; colores `--fuego-*` en `css/main.css`): crece con la racha
    (chico / medio / grande), se apaga en gris con 0 y tiembla en "peligro". Al tocarlo se aviva y suelta chispas.
    **Festejo en pantalla** (`Rachas.celebrar`) la primera vez que se activa una racha y cada vez que sube (se recuerda
    lo visto en `localStorage.rachaVista`), al crear un grupo y al sumarse. Simulación: `rachas.html?demo=1`.
  - **Botón flotante de racha** arriba del de WhatsApp (`Rachas.montarChip`, lo monta `UI.montarRacha` en las páginas
    que cargan `js/rachas.js`: inicio, Mis reservas y turno; no en la propia página Rachas). Chico, como las rachas de las
    redes: solo fueguito + número (la mejor racha entre la personal y la de sus grupos), sin la palabra "Racha". Late hasta que lo tocan la
    primera vez (`localStorage.rachaChipVisto`). Al tocarlo se abre hacia arriba un menú con su racha, sus grupos (con
    "Invitar" por WhatsApp), "Crear mi grupo", "Invitar amigos" y "Ver todo". (Se probó en el encabezado, pero en PC
    desarmaba el menú.) No hay sección grande de Rachas en el inicio.
  - Dónde más se ve: página Rachas, Mis reservas (tu racha, tus grupos, "Invitar a la app") y la página de cada turno.
- **Turnos de la Academia** (migración 018): en **Cargar turno** el paso 1 tiene "Un cliente / La Academia". En modo
  Academia no pide nombre ni cobra, permite hasta 3 horas y repetir el mismo día y hora 4, 8 o 12 semanas
  (`crear_turno_academia`: saltea días cerrados u ocupados y los informa). Columna `reservas.academia`; precio 0.
  En la web el horario se ve **"Academia"** (azul suave con transparencia, como "Ocupado"; clase `.slot.es-academia`, no `.academia` porque esa es la de la página) y el aviso del día dice "La Academia entrena a las …";
  en la grilla del panel se ve como "Academia · Entrenamiento". El primer entrenamiento fue el **lunes 21/12/2026 a las
  9 en la cancha de Fútbol 7** (turno B96B64).
- **Fiestas (temporada navideña, del 1/12 al 6/1):** ver sección **4. Marca y tono → Temporada de fiestas**.
- **Efectos ("que se sienta lindo"):** ver sección **4. Marca y tono → Efectos y movimiento**.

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
| 011 | **Inscripciones** Escuelita y Pretemporada (tabla `inscripciones`, solo la ve el dueño; `crear_inscripcion` con la fecha de apertura) |
| 012 | Apertura de la Academia pasa al miércoles 16/12 a las 12 h |
| 013 | Academia: columna `genero` (femenino/masculino; vacía en las primeras inscripciones) |
| 014 | Pretemporada desde los 11 años |
| 015 | Panel del profesor: rol `profesor`, `academia_pagos`, `academia_asistencias`, horario y estado "activo" |
| 016 | Rachas: `clave_tel`, `racha_de_clave`, `mi_racha`, `racha_reserva`, `ranking_rachas` |
| 017 | Rachas en grupo: `racha_grupos`, `racha_miembros`, comodines, lluvia protegida, `rachas_resumen`; sin ranking |
| 018 | Turnos de la Academia: `reservas.academia`, `crear_turno_academia`, `ocupacion` devuelve `academia` |

Proyecto desde cero: ejecutar 001→018 en el SQL Editor de Supabase; desactivar "Confirm email" en Auth; registrarse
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

### Temporada de fiestas (diciembre 2026, vuelve sola al diseño tradicional)
- **Cuándo:** del **1/12 al 6/1** (hora de Argentina). El **7/1 la web vuelve sola al estilo tradicional** (verde de la
  marca, logo sin gorro, sin guirnalda ni nieve). No hay que tocar nada; si se quiere cortar antes, cambiar la
  condición del script del `<head>` en las páginas públicas.
- **Cómo funciona:** un script de una línea en el `<head>` de `index`, `reserva`, `perfil`, `login`, `torneos` e
  `instalar` pone la clase `fiestas` en `<html>` antes de pintar (no hay parpadeo verde→rojo) y cambia el color de la
  barra del celular. `css/main.css` (`html.fiestas { … }`) cambia las variables de color: **rojo navideño, dorado,
  verde pino y crema**. El **panel de gestión no cambia**.
- **Detalles:** guirnalda de luces que titila bajo el encabezado (`.site-header::after`), nieve que cae detrás del logo
  (`.hero::before`), "Felices fiestas" arriba del título y logo con gorro (`assets/img/marca/logo-navidad-640.webp`,
  lo pone `app.js → temporadaFiestas`). Las tarjetas de canchas alternan rojo, verde pino y bordó.
- **Piezas para redes** (se entregaron como archivos, no están en el repo): logo navideño con fondo transparente,
  foto de perfil de Instagram en rojo, posteo "Felices fiestas", posteo e historia de la promo de Fútbol 7.

### Promo de temporada
- Se configura en **Ajustes y cobros → Promo de temporada** (cancha, precio, desde, hasta, título, activa). Se guarda en
  `ajustes.datos.promo` y aplica a los turnos cuya **fecha de juego** cae entre "desde" y "hasta".
- La base cobra ese precio (`precio_hora_en`, migración 010) en la web, en turnos cargados a mano, seña a favor y turnos fijos.
- En la web: aviso grande al entrar (una vez por visita), cartel con cuenta regresiva y brillo, precio tachado en la
  tarjeta, etiqueta "Promo" en los días que aplica y ventana de pago con "(con promo)". Termina sola.

### Efectos y movimiento
Objetivo: que reservar sea cómodo y lindo, y que la gente vuelva. Todo está al final de `css/components.css`
(sección **EFECTOS**) y en `UI.revelar / UI.contar / UI.tic / UI.confeti` (`js/ui.js`).
- **Tocar:** botones, horarios, días y duración se "hunden" un poco al apretar; en computadora se elevan al pasar el mouse.
  En Android hay una vibración cortita al elegir (en iPhone no vibra).
- **Elegir horario:** el horario hace un pequeño "pop", el **resumen se despliega** y los montos **hacen la cuenta**
  (suben desde $0 hasta el valor; al cambiar de horario van del valor anterior al nuevo). El botón "Reservar" late dos veces.
- **Cambiar de día:** los horarios entran en cascada.
- **Deslizar:** las tarjetas y secciones aparecen suaves al entrar en pantalla; el encabezado toma sombra al bajar.
- **Ventanas:** entran con un pequeño "pop"; la de la promo resalta la tarjeta de la cancha al tocar "Reservar".
- **Reserva confirmada:** lluvia de papelitos en el comprobante (en fiestas, rojos, dorados y verdes).
- **Rendimiento:** solo se animan opacidad y transform (los resuelve la placa de video, andan en celulares viejos), sin
  librerías. Si el celular tiene activado **"reducir movimiento"**, `main.css` apaga todas las animaciones.
- **Tamaño de las tarjetas:** se probó dejarlas todas del mismo alto, pero se eligió que el resumen se despliegue al
  elegir horario (las tarjetas pueden quedar de distinto alto en computadora).

---

## 5. Desarrollo local
```bash
SUPABASE_URL=https://uqmxigfvjnoidcxkubhy.supabase.co SUPABASE_SERVICE_ROLE_KEY=… node scripts/dev.mjs
```
Abre `http://localhost:3000`. Sin `MP_ACCESS_TOKEN` corre en modo demo (pago simulado). En el contenedor de
Claude hace falta `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`.

---

## 6. Pendientes y advertencias
- **Academia:** la fecha de apertura está en dos lugares (`js/escuela.js` y `crear_inscripcion` en la base); si se
  cambia, cambiar los dos. No tiene fecha de cierre todavía.
- **A futuro (pedido del cliente), Academia interactiva:** que los alumnos entren a la sección Academia y vean sus planes
  de entrenamiento, para qué sirve cada uno y su progreso (estadísticas que cambian), todo configurable por el profesor
  desde su panel. Ya existe la base (alumnos, asistencias, cuotas).
- **Rachas:** falta definir premios y beneficios por meta. Ideas pendientes: avisos de "racha en peligro" por
  WhatsApp, medallas por meta, ver/gestionar grupos desde el panel del dueño (hoy solo por base). El WhatsApp de los
  miembros no se verifica (alguien podría anotarse con un número ajeno; impacto bajo).
- **Academia, más adelante:** "alumno del mes", pruebas físicas mensuales con gráfico de progreso, fotos de clases.
- **Después de las fiestas (7/1/2027):** la web vuelve sola al diseño tradicional (verde). Conviene entrar a
  ojedita.com ese día y confirmar que se ve en verde. Si para fin de 2027 se quiere repetir, solo hay que cambiar el año
  del logo/piezas si hiciera falta: el script del `<head>` se activa todos los diciembres.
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
**Estado al 21/12/2026 (último PR: turnos de la Academia y botón de racha en el encabezado).** Todo lo de arriba está publicado y funcionando.
Datos reales a cuidar: inscriptos de la Academia (17+), reservas desde el 1/12. Equipo actual: profesor **Brahim Noel
Zarza** (rol `profesor`); control: "Control alquiler" e Ismael Aquino. Los roles se cambian en Panel → Clientes.
Excepciones de cobro hechas a mano (quedan en `notas` del turno): Edgar Guerrero (E944D5, 1,5 h), Micaela Barreto
(CFD192, 30 min por cancha resbalosa: $12.500).

1. En claude.ai/code abrir una sesión nueva sobre el repositorio `alejolegal/sistema-de-reservas`, eligiendo el
   entorno **"sistema-de-reservas"** (ya tiene permitidos Supabase, Vercel y ojedita.com).
2. Primer mensaje sugerido:
   > Leé el README.md y el CLAUDE.md del proyecto y seguimos desde donde quedamos. Trabajá en la rama
   > `claude/ecstatic-keller-di259z` y publicá con PR a `main` como venimos haciendo.
3. Si hay que tocar la base o Vercel, Claude va a pedir de nuevo los tokens (Supabase: supabase.com/dashboard/account/tokens ·
   Vercel: vercel.com/account/settings/tokens) con el formulario seguro. **Nunca pegarlos en el chat.**
4. Historial de cambios: los PR en GitHub explican cada mejora con sus pruebas.

