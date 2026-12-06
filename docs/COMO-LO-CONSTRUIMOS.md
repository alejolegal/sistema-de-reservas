# Cómo construimos el sistema de reservas (guía para aprender)

Esta guía explica, en lenguaje simple, **cómo se construyó** la web de reservas de Un Show Más, **qué piezas
tiene**, **por qué se tomaron ciertas decisiones** y **qué buenas prácticas** se usaron para que funcione bien.
Sirve para aprender, para encarar futuros proyectos y para poder responder si alguien te pregunta algo técnico.

---

## 1. De dónde partimos y a dónde llegamos

**El punto de partida:** una web hecha con HTML, CSS y JavaScript que guardaba todo en el **navegador** de cada
persona (`localStorage`). Se veía bien, pero tenía un problema de fondo: cada celular tenía **su propia copia** de los
datos. Si Juan reservaba las 20 hs en su celular, Pedro seguía viendo ese horario libre en el suyo. El dueño no veía
las reservas de los clientes. Y el pago con Mercado Pago era simulado.

**La lección:** una web que maneja datos compartidos (reservas, stock, turnos) **necesita un servidor y una base de
datos en común**. El navegador sirve para mostrar e interactuar, no para ser la "fuente de la verdad".

**A dónde llegamos:** una aplicación completa en producción, con base de datos en la nube, cobro real, panel de
gestión, roles de usuario, dominio propio y app descargable.

---

## 2. Las piezas del sistema (y para qué sirve cada una)

Pensalo como un restaurante:

| Pieza | Qué es | En el restaurante sería… | En nuestro proyecto |
|---|---|---|---|
| **Frontend** | Lo que ve y toca el usuario | El salón, la carta, los mozos | HTML + CSS + JavaScript (`index.html`, `js/`, `css/`) |
| **Backend** | Lógica que corre en un servidor, fuera del alcance del usuario | La cocina | Funciones de Vercel (`api/`) |
| **Base de datos** | Donde se guarda todo de forma permanente | La despensa y el libro de pedidos | PostgreSQL en Supabase |
| **Pasarela de pago** | Quien cobra la plata | La caja / el posnet | Mercado Pago (Checkout Pro) |
| **Hosting** | Donde "vive" la web en internet | El local | Vercel |
| **Dominio** | La dirección para encontrarla | La dirección en la calle | `ojedita.com` (comprado en Spaceship) |
| **Repositorio** | Donde se guarda el código y su historial | El recetario con todas sus versiones | GitHub |

### ¿Por qué estas herramientas?
- **Supabase**: da una base de datos PostgreSQL (muy sólida y estándar), cuentas de usuario, "tiempo real" y
  tareas programadas, con un plan gratis generoso. Evita tener que montar y mantener un servidor propio.
- **Vercel**: publica la web automáticamente cada vez que se actualiza el código en GitHub, y permite tener
  **funciones de servidor** ("serverless") sin administrar máquinas.
- **Sin frameworks** (sin React, sin compilación): para un proyecto de este tamaño, HTML + JS puro es más simple,
  más rápido de cargar en celulares y más fácil de mantener. Elegir la herramienta justa es una buena práctica:
  **no usar un camión para llevar una carta**.

---

## 3. Cómo viaja una reserva, paso a paso

1. El cliente abre `ojedita.com`. Vercel le entrega la página (HTML, CSS, JS) desde servidores cercanos (CDN).
2. La página le pregunta a la **base de datos** qué horarios están ocupados (función `ocupacion`). Solo recibe lo
   mínimo necesario (sin datos privados de otros clientes).
3. El cliente elige cancha, día y horario, y toca **Pagar**.
4. El navegador llama a una **función del servidor** (`/api/reservar`). El servidor, que sí tiene las claves
   secretas, crea el intento de reserva y le pide a **Mercado Pago** un link de pago con el monto exacto.
5. El cliente paga en Mercado Pago.
6. Mercado Pago avisa al servidor que el pago se aprobó (esto se llama **webhook**). El servidor **no confía en el
   aviso**: le pregunta a Mercado Pago directamente si ese pago existe y está aprobado.
7. Si está todo bien, la base confirma el turno. Si otra persona pagó ese horario un segundo antes, la base lo
   impide y el servidor **devuelve la plata automáticamente** al segundo.
8. El panel del dueño se actualiza solo (**tiempo real**) y muestra "Nueva reserva pagada".

---

## 4. Conceptos técnicos explicados simple

**Cliente y servidor.** El cliente es el navegador del usuario: cualquiera puede ver y modificar lo que corre ahí.
El servidor es una computadora que controlamos nosotros. Regla de oro: **todo lo importante se valida en el
servidor o en la base**, nunca solo en el navegador.

**API.** Una "ventanilla" con reglas claras para pedirle cosas a un sistema. Nuestro `/api/reservar` es una API;
Mercado Pago y Supabase también exponen las suyas.

**Base de datos relacional (PostgreSQL).** Guarda la información en tablas relacionadas (reservas, canchas,
perfiles…). Permite reglas que se cumplen siempre, sin importar quién escriba los datos.

**Restricciones (constraints).** Reglas dentro de la base. La más importante del proyecto: **"una cancha no puede
tener dos turnos superpuestos"** (`EXCLUDE USING gist`). Aunque dos personas paguen en el mismo segundo, la base
deja entrar a una sola. Poner las reglas críticas en la base es más seguro que confiar en el código.

**Condición de carrera.** Lo que pasa cuando dos personas hacen lo mismo al mismo tiempo (ej. pagar el mismo
horario). Se resuelve con restricciones en la base y con actualizaciones condicionales ("cambiá esto solo si
todavía está sin pagar").

**Seguridad por filas (RLS).** Reglas de Supabase que deciden qué filas puede ver o tocar cada usuario. Un cliente
solo ve sus reservas; el perfil Control no puede cambiar precios; un visitante anónimo no puede leer nada privado.
**Se probó "atacando" el sistema** como intruso y como cliente tramposo.

**Clave pública y clave secreta.** La "anon key" de Supabase es pública a propósito: está en el código de la web,
y lo que protege los datos son las reglas RLS. Las **claves secretas** (la "service_role" de Supabase y el token de
Mercado Pago) **solo viven en el servidor**, nunca en el navegador ni en el chat.

**Variables de entorno.** El lugar donde se guardan las claves secretas en Vercel (`MP_ACCESS_TOKEN`, etc.). El
código las lee, pero no están escritas en él. Así se pueden cambiar sin tocar el código y no quedan en GitHub.

**Webhook.** Un aviso automático que un sistema le manda a otro cuando pasa algo (Mercado Pago avisando "se aprobó
un pago"). Buena práctica: **verificar siempre** el aviso consultando a la fuente.

**Idempotencia.** Que repetir una acción no cause efectos duplicados. Si Mercado Pago manda el mismo aviso dos
veces, el turno no se confirma dos veces ni se devuelve dos veces la plata.

**Migraciones.** Cada cambio en la estructura de la base se guarda como un archivo numerado
(`supabase/migrations/001…009`). Así se sabe exactamente cómo llegó la base a su estado actual y se puede recrear
desde cero.

**Zona horaria.** Los servidores trabajan en hora universal (UTC). Si no se cuida, a las 21 hs de Argentina el
sistema "cree" que ya es el día siguiente. Todo el sistema trabaja explícitamente en hora argentina.

**Tareas programadas (cron).** Procesos que corren solos cada cierto tiempo: vencer pagos no completados cada
minuto, generar turnos fijos cada noche y "despertar" la base todos los días para que el plan gratis no la pause.

**DNS y dominio.** El DNS es la "guía telefónica" de internet: traduce `ojedita.com` a la dirección de los
servidores de Vercel. Por eso cargamos los registros **A** y **CNAME** en Spaceship.

**HTTPS.** El candado del navegador: la conexión va cifrada. Vercel genera el certificado automáticamente.

**Caché y CDN.** Copias de la web guardadas en servidores de todo el mundo para que cargue rápido. Por eso a veces
un cambio tarda unos segundos en verse ("Ctrl + F5" fuerza a pedir la versión nueva).

**PWA (Progressive Web App).** Una web que se puede "descargar" como app desde el navegador, sin Play Store ni App
Store. Necesita un archivo `manifest.webmanifest` (nombre, colores, íconos).

**Git, ramas y Pull Requests.** Git guarda cada versión del código. Trabajamos en una **rama** aparte y cada mejora
entra a la rama principal (`main`) mediante un **Pull Request** que describe qué se hizo y cómo se probó. Al
aceptarlo, Vercel publica solo. Hay un historial de 20 PR que cuentan la historia del proyecto.

---

## 5. Buenas prácticas que se usaron (y por qué)

### Seguridad
- **Nunca secretos en el navegador ni en el código.** Solo en variables de entorno del servidor.
- **Validar en el servidor y en la base**, no solo en la pantalla. Esconder un botón no es seguridad.
- **Mínimo privilegio:** cada rol puede hacer solo lo que necesita (cliente, Control, dueño).
- **Verificar los pagos contra la fuente** (Mercado Pago), nunca creer lo que manda el navegador o el aviso.
- **Si una clave se expone, renovarla.** (El token que se pegó en el chat queda pendiente de renovar.)

### Datos y lógica de negocio
- **Reglas críticas en la base de datos** (no superposición, permisos, cálculos de seña y comisión).
- **Cambios de base versionados** (migraciones numeradas).
- **No duplicar plata:** la seña a favor por clima queda vinculada al turno nuevo; las estadísticas no la cuentan dos veces.
- **Registrar eventos de pago** (tabla `eventos_pago`) para poder auditar qué pasó.

### Experiencia de usuario
- **Pensado para el celular primero** (la mayoría reserva desde el teléfono).
- **Textos claros, sin tecnicismos**, y un tono serio (sin emojis).
- **Transparencia:** se explica la seña, la comisión de Mercado Pago, la política de cancelación y qué pasa si otro
  paga antes.
- **Accesibilidad:** contraste de colores verificado, botones grandes para el dedo, navegación con teclado.
- **Diseño ordenado:** colores definidos una sola vez (variables de marca), grillas parejas, sin barras de
  desplazamiento feas, listas largas paginadas.
- **Siempre una salida:** si alguien no puede pagar online, botón directo a WhatsApp con su turno ya escrito.

### Forma de trabajo
- **Probar antes de publicar:** cada cambio se probó en un navegador real automatizado (Playwright), en tamaño
  celular y computadora, mirando capturas y errores.
- **Probar la seguridad "atacando"**: como visitante anónimo y como cliente tramposo.
- **Publicación automática y trazable:** commit → Pull Request → publicación en Vercel → verificación en la web.
- **Documentar:** README (qué es y cómo está armado), CLAUDE.md (reglas para seguir trabajando), guías para el
  dueño y para Mercado Pago, y esta guía.

### Operación
- **Que nada se "duerma":** tarea diaria para que la base gratis no se pause.
- **Respaldos:** exportar una copia completa desde el panel una vez por mes.
- **Medir:** las estadísticas mostraron 12 reservas por web contra 4 por WhatsApp en la primera semana. Medir permite
  tomar decisiones con datos.

---

## 6. Errores que tuvimos y qué aprendimos

Equivocarse es parte del trabajo; lo importante es detectarlo rápido, corregirlo y no repetirlo.

| Qué pasó | Lección |
|---|---|
| Si alguien tocaba "Ingresar" antes de que la página terminara de cargar, el formulario fallaba. | Pensar en internet lento: deshabilitar botones hasta que todo esté listo. |
| Botones que debían estar ocultos aparecían igual (un estilo "pisaba" el ocultamiento). | Probar en distintos dispositivos y revisar capturas, no solo el código. |
| Un cambio "no se veía" en la web publicada. | Era la caché: esperar unos segundos o forzar la recarga. |
| Una prueba de "suspender por clima" se hizo sobre un día con **reservas reales** y las suspendió. Se restauraron en minutos y ningún cliente recibió nada. | **Nunca probar sobre datos reales.** Usar fechas sin reservas, marcar los datos de prueba y borrarlos al final. Quedó como regla en `CLAUDE.md`. |
| Los accesos (tokens) a Supabase y Vercel vencieron varias veces. | Es normal y es bueno por seguridad: se piden de nuevo con un formulario seguro. |
| Un turno se reasignó "a mano" antes de que existiera la función de seña a favor. | Prever los casos de transición: se agregó un botón para vincular después. |

---

## 7. Glosario rápido (para cuando te pregunten)

- **Stack:** el conjunto de tecnologías del proyecto. El nuestro: HTML/CSS/JS + Vercel Functions (Node.js) + Supabase (PostgreSQL) + Mercado Pago.
- **Frontend / Backend:** la parte que ve el usuario / la parte que corre en el servidor.
- **Serverless:** funciones de servidor que corren a demanda, sin administrar una máquina.
- **Base de datos relacional / SQL:** tablas relacionadas y el lenguaje para consultarlas.
- **RLS (Row Level Security):** permisos fila por fila dentro de la base.
- **Webhook:** aviso automático entre sistemas.
- **Variables de entorno:** configuración y secretos guardados fuera del código.
- **Deploy:** publicar una versión nueva.
- **Repositorio / commit / rama / Pull Request:** dónde vive el código / un cambio guardado / una línea de trabajo paralela / la propuesta para sumar cambios a la principal.
- **DNS / dominio / HTTPS:** la guía de direcciones / el nombre / la conexión cifrada.
- **PWA:** web que se puede descargar como app.
- **CDN / caché:** copias distribuidas para que cargue rápido.
- **Cron:** tarea programada.
- **Idempotencia:** repetir una acción no duplica el efecto.
- **Condición de carrera:** dos acciones simultáneas que compiten por lo mismo.

---

## 8. Cómo encarar tu próximo proyecto (checklist)

1. **Entender el problema real** antes que la tecnología: ¿qué le duele al cliente? (acá: reservas dobles y el WhatsApp desbordado).
2. **Definir quién usa el sistema** y qué puede hacer cada uno (roles).
3. **Elegir un stack simple** que alcance y sobre: no sobredimensionar.
4. **Datos compartidos → base de datos y servidor.** Nada importante solo en el navegador.
5. **Reglas críticas en la base** y validación en el servidor.
6. **Secretos fuera del código** desde el primer día.
7. **Cuentas a nombre del cliente** (dominio, pagos, base): así el negocio es de él.
8. **Probar en celular y computadora**, y probar la seguridad.
9. **Publicar en pasos chicos**, cada uno documentado.
10. **Documentar** para que cualquiera (o vos en seis meses) pueda continuar.
11. **Medir** después de lanzar y mejorar con datos.

---

## 9. Para seguir aprendiendo

Temas que vale la pena estudiar, en este orden:

1. **HTML, CSS y JavaScript básico** (MDN Web Docs, gratis y en español).
2. **Git y GitHub** (ramas, commits, pull requests).
3. **SQL básico** (SELECT, INSERT, UPDATE, relaciones entre tablas).
4. **Cómo funciona la web**: HTTP, DNS, HTTPS, cliente/servidor.
5. **Supabase** (su documentación tiene guías muy claras) y **seguridad por filas**.
6. **Integración de pagos**: la documentación de Mercado Pago Developers (Checkout Pro y webhooks).
7. **Seguridad web básica**: OWASP Top 10 (los errores de seguridad más comunes).
8. **Accesibilidad**: pautas WCAG (contraste, teclado, lectores de pantalla).

Y lo más importante: **leer el código de este proyecto** con esta guía al lado. Cada archivo tiene comentarios en
español que explican qué hace.
