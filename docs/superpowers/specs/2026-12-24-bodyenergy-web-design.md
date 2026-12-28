# BodyEnergy: sistema de cobros y web (diseño)

Fecha: 2026-12-24 · Estado: borrador para aprobación

> Este documento reemplaza al plan anterior (`twinkling-sprouting-hummingbird.md`), que ya no existe. Las referencias a ese plan en los `CLAUDE.md` deben apuntar acá.

## 1. Para qué es

Body Energy es un gimnasio chico exclusivo para mujeres (entrenamiento personalizado, un profesor y una instructora; ~50–200 alumnas). Hoy los cobros de la membresía no están automatizados. Se quiere:

1. Que las alumnas entren a una página (por link o escaneando un QR en el gimnasio) y paguen desde el celular.
2. Que al celular del dueño le llegue un aviso: "pagó tal persona".
3. Que cuando una membresía esté por vencer, a la alumna le llegue un aviso para que renueve.

Éxito = el dueño deja de perseguir pagos a mano: las alumnas pagan solas, él se entera al instante y el sistema les recuerda los vencimientos.

## 2. Objetivos, no-objetivos y anti-objetivos

**Objetivos**
- Pago de la membresía desde el celular, por link o QR, con Mercado Pago.
- Renovación automática de la membresía cuando Mercado Pago confirma el pago.
- Aviso al dueño por Telegram en cada pago aprobado.
- Recordatorio automático por email a la alumna: 3 días antes del vencimiento, el día del vencimiento y el día después.
- Panel del dueño: resumen, alumnas, planes, pagos y QR imprimible.
- Identidad visual de Body Energy (ver §8).

**No-objetivos (por ahora)**
- WhatsApp (tiene costo por mensaje; queda como fase posterior).
- Que las alumnas se registren solas o tengan usuario y contraseña.
- Débito automático o suscripciones recurrentes de Mercado Pago.
- Control de asistencia, reservas de turnos, rutinas.
- Sitio institucional o landing de marketing.

**Anti-objetivos (sería un fracaso aunque funcione)**
- Que la página pública exponga datos de otras alumnas (con un DNI ajeno solo se ve nombre de pila, plan, vencimiento y monto).
- Que un pago se acredite dos veces, o que se renueve una membresía sin que el pago esté realmente aprobado.
- Que la misma alumna reciba el mismo recordatorio repetido.
- Que el costo mensual supere ~USD 5.
- Que el dueño necesite saber de computación para operarlo (todo desde el panel, usable desde el celular).

## 3. Restricciones

- **Costo:** ~USD 5/mes en total (solo el hosting de la API siempre encendida). Base de datos (Neon) y Telegram en planes gratuitos (o Postgres de Railway, que usa crédito del mismo plan); email por Resend (plan gratuito).
- **País:** Argentina. Moneda ARS, identificación por DNI, zona horaria configurable (por defecto `America/Argentina/Cordoba`).
- **Idioma:** todo en español (rioplatense, "vos": "Pagá tu membresía"), código incluido.
- **Frontend (se mantiene):** React 19 + Vite + TypeScript + Tailwind 4 + React Router + TanStack Query (`frontend/`).
- **Backend: Node + TypeScript (decisión del usuario, reemplaza a .NET).** Node 24 LTS en producción (en la máquina local hay Node 26, compatible), **Fastify** (con `@fastify/static`, `@fastify/rate-limit`, `@fastify/jwt`), **Drizzle ORM** + PostgreSQL en Neon (con migraciones de `drizzle-kit`), **Zod** para validar entradas, el SDK oficial `mercadopago`, **Nodemailer** (SMTP; en Railway, Resend por HTTPS, ver §9), la API HTTP de Telegram con `fetch`, `bcryptjs` para contraseñas y **croner** para el job diario con zona horaria. Tests con **Vitest**. Las librerías concretas son mi propuesta; quien construye puede cambiar alguna por una equivalente sin cambiar el diseño.
- **Un solo repo (decisión del usuario)** en `C:\projects\Body.Energy`, con **npm workspaces**:
  - `frontend/`: la app React (ya existe).
  - `backend/`: la API Node. **El scaffold .NET actual se borra** (está vacío, sin lógica ni commits).
  - `shared/`: esquemas Zod y tipos TypeScript del contrato (requests y responses), importados por los dos. **Reemplaza a `frontend/src/lib/types.ts` mantenido a mano**: si cambia el contrato y no coincide, falla la compilación.
  - Hoy `frontend/` y `backend/` tienen cada uno su `.git` sin commits ni remotos: se borran y se hace `git init` en la raíz, con un `.gitignore` raíz. `requerimientos.md` y `docs/` quedan versionados. Los dos `CLAUDE.md` se reemplazan por uno en la raíz que describa el nuevo stack.
- **Credenciales** (Mercado Pago, Telegram, email, JWT, base de datos) solo por variables de entorno.

## 4. Enfoques considerados

| Enfoque | Qué implica | Por qué no / por qué sí |
|---|---|---|
| A. Solo el frontend con datos de prueba | Pantallas completas, nada cobra ni avisa | No cumple ningún requerimiento. Descartado por el usuario. |
| **B. Frontend React + backend propio siempre encendido (elegido)** | Web y API en el mismo servidor | Es lo único que cumple los tres requerimientos de punta a punta. **Elegido por el usuario.** |
| C. Sin servidor propio (Supabase, Firebase, Next.js en Vercel) | Podría costar USD 0 | El plan gratis de Supabase pausa el proyecto por inactividad (webhooks de pago perdidos), y el plan gratis de Vercel no permite uso comercial. Descartado. |

**Lenguaje del backend dentro de B:**

| Opción | A favor | En contra |
|---|---|---|
| .NET (el scaffold que había) | Muy sólido y tipado; `BackgroundService` para el job | Dos lenguajes en el repo, contrato a mano, 5 capas sobredimensionadas, SDK de MP para .NET menos mantenido |
| **Node + TypeScript (elegido por el usuario)** | Un solo lenguaje, tipos compartidos, el SDK de MP más usado, más liviano | Se tira el scaffold .NET (vacío); exige validar entradas con disciplina (Zod) |

Canales: para el dueño se usa Telegram (gratis, instantáneo) en vez de WhatsApp (pago); para las alumnas, email (Resend por HTTPS; Gmail SMTP descartado por el bloqueo de Railway Hobby). El job diario corre dentro del mismo proceso (croner), sin colas ni infraestructura extra.

**Estructura del backend** (decisión mía, liviana para el tamaño del proyecto): `src/routes/` (HTTP: validan con Zod y llaman a servicios), `src/services/` (lógica: membresías, pagos, recordatorios; **funciones puras** para la regla de renovación, el cálculo de estado y la selección de recordatorios), `src/integrations/` (Mercado Pago, Telegram, email, detrás de interfaces simples para poder usar fakes en los tests), `src/db/` (esquema y cliente de Drizzle), `src/jobs/` (recordatorio diario). Las fechas de calendario (`endDate`) se guardan como `date` de Postgres y se manejan como strings `YYYY-MM-DD` calculadas en la zona horaria configurada, nunca como `Date` con hora.

## 5. Cómo funciona (flujos)

### 5.1 Pago de la alumna
1. La alumna escanea el QR del gimnasio o abre el link, y llega a `/pagar`.
2. Ingresa su DNI → `POST /api/public/membresia` devuelve nombre de pila, plan, precio, vencimiento y estado (al día / por vencer / vencida). Si el DNI no existe o la alumna está inactiva: "No encontramos ese DNI, consultá en el gimnasio".
3. Toca "Pagar con Mercado Pago" → `POST /api/pagos/iniciar` crea un `Payment` en estado `Pending` y una preferencia de Checkout Pro (`external_reference = Payment.Id`, `back_urls` a `/pago/exito|pendiente|error`, `notification_url` al webhook). Devuelve `checkoutUrl` y el frontend redirige.
4. La alumna paga dentro de Mercado Pago y vuelve a la página de resultado. Esa página es solo informativa: **nunca** renueva nada.
5. Mercado Pago llama a `POST /api/webhooks/mercadopago`. La API valida `x-signature`, consulta `GET /v1/payments/{id}` (nunca confía en el payload) y hace un upsert por `MpPaymentId` único (Mercado Pago reenvía eventos).
6. Si el pago pasa a `approved` por primera vez: se renueva la membresía con `EndDate = max(hoy, EndDate actual) + duración del plan` y se le manda un Telegram al dueño:
   `💸 Pagó María Gómez · Plan Mensual · $25.000 · vence 15/02/2027`.
7. Si queda `rejected` o `cancelled`, se registra el estado y no se avisa.

La alumna paga siempre el plan que tiene asignado. Si quiere cambiar de plan, lo cambia el dueño desde el panel.

### 5.2 Pago manual (efectivo o transferencia), decisión mía
Desde el panel, el dueño puede "Registrar pago" a una alumna (método: efectivo o transferencia). Aplica la misma regla de renovación y queda en el historial. Sin esto, quien paga en mano quedaría figurando como vencida y le seguirían llegando recordatorios. No se envía Telegram, porque el que lo carga es el mismo dueño.

### 5.3 Recordatorios de vencimiento
- El job de recordatorios (croner, dentro del proceso de la API) corre una vez por día a las 9:00 de la zona horaria configurada.
- Busca membresías de alumnas activas con email cuyo `EndDate` sea hoy+3 (`PorVencer`), hoy (`VenceHoy`) o ayer (`Vencida`).
- Manda un email con el link a `/pagar`, el plan, el monto y la fecha. Ejemplo de asunto: "María, tu membresía vence el 15/01 💪".
- `NotificationLog` tiene un índice único por (alumna, tipo, EndDate). Si ya existe, no se reenvía. Esto hace que el job sea seguro de reintentar y que, tras una renovación, el ciclo de avisos arranque de nuevo con el nuevo `EndDate`.
- Si el servidor estuvo apagado a las 9:00, al arrancar se ejecuta la corrida del día si no se hizo.

## 6. Datos (tablas de Drizzle; los nombres de columna pueden ir en snake_case)

- **Student:** Id, FirstName, LastName, Dni (único), Email (opcional, pero sin email no hay recordatorio), Phone (opcional, para el futuro WhatsApp), PlanId, IsActive, CreatedAt.
- **Plan:** Id, Name, Price (ARS, entero en pesos; sin centavos), DurationDays (por ejemplo, 30), IsActive.
- **Membership:** Id, StudentId (una vigente por alumna), PlanId, StartDate, EndDate (`date` de Postgres, sin hora).
  - **Carga inicial y correcciones (decisión del usuario):** el formulario de alta y edición de la alumna tiene un campo opcional **"Vence el"**. Si se completa, crea o actualiza la membresía con ese `EndDate` sin generar ningún `Payment`. Así el dueño carga el primer día a las que ya pagaron y corrige errores. Si se deja vacío al dar de alta, la alumna queda "Sin membresía" hasta que pague. Cambiar la fecha a mano también reinicia el ciclo de recordatorios, porque cambia el `EndDate`.
- **Payment:** Id, StudentId, PlanId, Amount, Method (`MercadoPago` | `Efectivo` | `Transferencia`), Status (`Pending` | `Approved` | `Rejected` | `Cancelled`), MpPaymentId (único, nullable), CreatedAt, ApprovedAt.
- **NotificationLog:** Id, StudentId, Type (`PorVencer` | `VenceHoy` | `Vencida` | `PagoDueño`), EndDate, Channel, SentAt. Índice único (StudentId, Type, EndDate).
- **AdminUser:** Id, Email, PasswordHash. Se crea el primero por variable de entorno o seed; no hay pantalla de alta.

**`EndDate` es el último día válido, inclusive** (decisión mía): el día del vencimiento la alumna todavía está al día y puede entrenar; desde el día siguiente está vencida. Con la regla `max(hoy, EndDate) + DurationDays`, si paga el mismo día que vence suma desde ese `EndDate`.

**Pagos duplicados** (decisión mía): cada pago aprobado de Mercado Pago extiende la membresía una vez más, así que pagar dos veces equivale a adelantar dos períodos y no se pierde plata. El Telegram al dueño lo marca: "⚠️ Segundo pago en 24 h: la membresía se extendió hasta …", para que pueda devolverlo si fue un error. El anti-objetivo "acreditar dos veces" se refiere al **mismo** pago (mismo `MpPaymentId`), que se evita con el upsert idempotente.

Estado de una alumna (se calcula, no se guarda): **Al día** (vence en más de 3 días), **Por vencer** (en 3 días o menos), **Vencida** (EndDate < hoy), **Sin membresía**.

## 7. API

Públicas (con rate limiting por IP, por ejemplo 10 req/min en `/public/*`):
- `POST /api/public/membresia` `{ documento }` → `{ firstName, planName, price, endDate, planId, estado }`
- `POST /api/pagos/iniciar` `{ documento }` → `{ checkoutUrl }`. El plan sale de la alumna; se ignora cualquier plan enviado desde el cliente.
- `POST /api/webhooks/mercadopago`
- `POST /api/auth/login` `{ email, password }` → `{ token }` (JWT, ~7 días)

Admin (JWT):
- `GET /api/admin/resumen` → cantidades al día / por vencer / vencidas, cobrado en el mes, últimos pagos
- `GET|POST|PUT /api/admin/alumnas` (+ filtro por estado y búsqueda por nombre o DNI). Dar de baja = `IsActive=false`; no se borran.
- `GET|POST|PUT /api/admin/planes`
- `GET /api/admin/pagos` (filtro por mes y estado) · `POST /api/admin/pagos/manual` `{ studentId, method }`
- `POST /api/admin/telegram/prueba` → manda un mensaje de prueba al dueño

Todos los cuerpos y respuestas se definen como esquemas Zod en `shared/`; el backend los usa para validar y el frontend para tipar. Cambio respecto del frontend actual: `/pagos/iniciar` deja de recibir `planId`, `MembershipSummary` suma `estado`, y `frontend/src/lib/types.ts` se reemplaza por imports de `shared/`.

## 8. Pantallas e identidad visual

### 8.1 Identidad (de las referencias en `assets/`)
- **Rojo Body Energy** `#FF3030` (del logo; en la merch aparece algo más profundo, ~`#E02A2A`, que sirve para hover o estados presionados). Color principal: encabezados, botones y bloques de marca.
- **Crema** `#FFE9A0` (texto del logo): texto sobre rojo y acentos.
- **Blanco / blanco hueso** para fondos de contenido; **casi negro** `#1A1A1A` para el texto (la shaker negra y el logo "Cross Training" usan negro).
- **Tipografía:** títulos en una display condensada, en negrita y en mayúsculas, parecida al logo (candidatas gratuitas: *Bebas Neue*, *Anton*, *Oswald*; elige quien construye la más parecida). "GIMNASIO" como sobretítulo fino con mucho espaciado entre letras. Texto común en una sans legible (Inter o la del sistema).
- **Recursos gráficos:** el logo rojo (`assets/logo-rojo.png`) como cabecera y favicon/ícono; la mascota del conejo con la pesa (en `assets/botellas-merch.jpg`) como detalle en las pantallas de éxito y vacío, si se puede recortar con calidad (si no, se omite); la foto del equipo running (`assets/equipo-running.jpg`) como imagen de fondo opcional en la cabecera de `/pagar`, con un velo rojo.
- **Frases de marca** de la merch para los textos: "Entrená con energía", "Recargá tu energía".
- **Tono:** cercano, femenino, motivador. "¡Hola, María!", "¡Listo! Ya recargaste tu energía 💪".

### 8.2 Público (mobile-first, se usa desde el celular)
`/pagar`:
```
┌────────────────────────┐
│███ rojo #FF3030 ███████│
│     G I M N A S I O    │  ← crema, fina, espaciada
│      BODY ENERGY       │  ← crema, display condensada
│   Recargá tu energía   │
│████████████████████████│
│  Pagá tu membresía     │  ← fondo claro
│  [ Tu DNI          ]   │
│  [      BUSCAR     ]   │  ← botón rojo
│                        │
│  ┌──────────────────┐  │
│  │ ¡Hola, María!    │  │
│  │ Plan Mensual     │  │
│  │ $25.000          │  │
│  │ Vence 15/01      │  │
│  │ ● Por vencer     │  │  ← badge verde/ámbar/rojo
│  │ [PAGAR CON MP]   │  │
│  └──────────────────┘  │
└────────────────────────┘
```
`/pago/exito|pendiente|error`: misma cabecera, mensaje grande, mascota en el de éxito y botón "Volver".

### 8.3 Panel del dueño (`/admin`, responsive, cómodo en el celular)
- Barra superior roja con el logo; en el celular, navegación abajo (Resumen · Alumnas · Pagos · Más).
- **Login:** email y contraseña.
- **Resumen:** tarjetas "Al día / Por vencer / Vencidas / Cobrado este mes", y la lista de las que vencen en los próximos 7 días con el botón "Registrar pago".
- **Alumnas:** buscador, filtro por estado, lista con badge de estado; alta y edición (nombre, apellido, DNI, email, teléfono, plan, **vence el**); "Registrar pago"; dar de baja.
- **Planes:** lista, alta y edición (nombre, precio, duración en días, activo).
- **Pagos:** historial por mes con alumna, monto, método, estado y fecha; total del mes.
- **QR:** QR grande hacia `/pagar`, listo para imprimir como cartel A4 con el logo y "Escaneá y pagá tu cuota" (ya existe una versión básica en `admin/QR.tsx`).
- **Más / Configuración:** botón "Probar aviso de Telegram" e instrucciones para vincular el bot.

PWA instalable (manifest e ícono con el logo) para que el dueño tenga el panel como app en el celular.

## 9. Despliegue

- **Dominio propio (decisión del usuario, 2026-12-28):** se usa un dominio propio apuntado al servicio con Custom Domain de Railway (CNAME + TXT). Hosting en **Railway Hobby** (~USD 5/mes); Postgres en el mismo proyecto de Railway (o Neon gratis).
  - **Una sola publicación (decisión del usuario):** la API Fastify sirve el build de React (`frontend/dist`) con `@fastify/static`, con fallback a `index.html` para toda ruta que no empiece con `/api`. Un solo Dockerfile (o build de Node del host) compila `shared`, `frontend` y `backend`. La web y `/api` comparten origen: no hace falta CORS ni `VITE_API_URL` en producción (el proxy de Vite queda solo para desarrollo). La dirección pública es el subdominio gratuito del host de la API (por ejemplo `bodyenergy.up.railway.app`). **El nombre del subdominio se fija antes de imprimir el cartel del QR y no se cambia después.**
  - Emails de recordatorio por **Resend sobre HTTPS** (con el dominio propio verificado). **Se descartó el SMTP de Gmail** porque Railway Hobby bloquea el SMTP saliente (puertos 25/465/587). Los emails van en texto simple con poco HTML y un solo link, para reducir el riesgo de spam. Implementación pendiente (Task 12); mientras tanto los emails solo se loguean.
  - El envío de email queda detrás de una interfaz, así que cambiar de proveedor no toca la lógica.
- API + web: un host siempre encendido de ~USD 5/mes (Railway, Fly.io, Render o similar; elige quien construye). Tiene que estar siempre encendido por el webhook y el job de las 9:00.
- Base de datos: Postgres de Railway en el mismo proyecto (recomendado) o Neon, plan gratuito. Migraciones con `drizzle-kit`, aplicadas al arrancar o en el deploy.
- Telegram: el dueño crea el bot con @BotFather y le escribe una vez. `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID` van por variables de entorno.
- Mercado Pago: credenciales de producción de la cuenta del gimnasio; se prueba primero con las credenciales y los usuarios de prueba.

## 10. Calidad y pruebas

- Vitest en `backend/` con fakes de Mercado Pago, notificadores y reloj (y una base de prueba o repositorios en memoria para los servicios): regla de renovación (anticipada, vencida, sin membresía), idempotencia del webhook (mismo evento dos veces, `pending` → `approved`), selección de recordatorios y no duplicación, cálculo del estado.
- `npm run build`, `npm run lint` y `npm test` limpios desde la raíz (`tsc` estricto en los tres workspaces); prueba manual del flujo completo con el sandbox de Mercado Pago.

## 11. Queda a criterio de quien construye

Elección exacta de la tipografía display, host de la API dentro del presupuesto, librería de componentes (o ninguna) sobre Tailwind, detalles internos de carpetas dentro de la estructura de §4, reemplazo de alguna librería de §3 por una equivalente, detalles del rate limiting, textos finales de los emails dentro del tono de §8.1.
