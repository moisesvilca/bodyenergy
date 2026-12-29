# BodyEnergy: plan de implementación

> **Nota (2026-12-29):** el usuario decidió quitar Telegram por ahora ("veremos si notificamos más adelante"). El aviso al dueño sigue pasando por `OwnerNotifier` pero solo se registra en el log; no hay `telegram.ts`, ni variables `TELEGRAM_*`, ni `POST /api/admin/telegram/prueba`. Donde este plan nombra Telegram, es historia del diseño original.

> **Cambios del 2026-12-28 (Task 19):** hosting en **Railway Hobby** con Postgres de Railway (o Neon); **dominio propio** decidido por el usuario; Railway Hobby bloquea el SMTP saliente, así que los recordatorios por email van con **Resend sobre HTTPS** (Task 12) y el SMTP de Gmail queda descartado; se agregan `railway.json`, apagado ordenado (SIGTERM/SIGINT) y `.gitattributes` (LF). Las tareas no se reescriben.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sistema de cobros de Body Energy. Las alumnas pagan su membresía con Mercado Pago desde el celular (link/QR); el dueño recibe un Telegram por cada pago; las alumnas reciben recordatorios por email; el dueño administra todo desde un panel con la identidad visual del gimnasio.

**Architecture:** Monorepo con npm workspaces: `shared/` (contrato Zod), `backend/` (Fastify + Drizzle, sirve también el build de React) y `frontend/` (React existente). La lógica de fechas y renovación son funciones puras; las integraciones (Mercado Pago, Telegram, email, reloj) entran por interfaces para usar fakes en los tests. La base es PostgreSQL: Neon en producción y PGlite (Postgres embebido) en desarrollo y en tests, sin Docker.

**Tech Stack:** Node 24 LTS (local: 26), TypeScript, Fastify 5 (`@fastify/static`, `@fastify/rate-limit`, `@fastify/jwt`), Drizzle ORM + `drizzle-kit` + `pg` / `@electric-sql/pglite`, Zod 4, `mercadopago` (SDK v2), Nodemailer, croner, bcryptjs, tsup, tsx, Vitest. Frontend: React 19, Vite, Tailwind 4, React Router 7, TanStack Query 5, qrcode.react, `@fontsource/bebas-neue`, `@fontsource-variable/inter`, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-24-bodyenergy-web-design.md` (leer antes de empezar; las imágenes de marca están en `docs/superpowers/specs/assets/`).

## Global Constraints

- Costo total ~USD 5/mes: un solo servicio siempre encendido (API + web). Neon, Telegram y Gmail en sus planes gratuitos.
- País Argentina: moneda ARS en **pesos enteros**, identificación por DNI, zona horaria por defecto `America/Argentina/Cordoba` (configurable por `TZ_GIMNASIO`).
- Textos de UI, emails, Telegram, comentarios y mensajes de commit en español rioplatense ("vos": "Pagá tu membresía"). Los identificadores siguen el estilo del código existente: inglés para entidades y campos (`firstName`, `endDate`), español para las rutas de la API y los valores de enum (`al_dia`, `aprobado`).
- Credenciales solo por variables de entorno; nunca se commitean (`.env` en `.gitignore`).
- `endDate` es el **último día válido, inclusive**. Renovación: `endDate = max(hoy, endDate actual) + plan.durationDays`.
- Las fechas de calendario son strings `YYYY-MM-DD` calculadas en la zona horaria del gimnasio; **nunca** se usa `new Date('YYYY-MM-DD')` para mostrarlas ni para compararlas.
- La API pública solo expone nombre de pila, plan, precio, vencimiento y estado.
- Nunca se confía en el payload del webhook: se valida `x-signature` y se consulta el pago a Mercado Pago.
- Colores: rojo `#FF3030`, rojo oscuro `#E02A2A`, crema `#FFE9A0`, tinta `#1A1A1A`. Títulos en Bebas Neue; el resto en Inter.
- Puerto de la API en desarrollo: 3000. Vite hace proxy de `/api` hacia ahí.

**Ajustes menores respecto del spec (decididos en este plan):**
- `MembresiaResponse` no incluye `planId`, porque la alumna ya no elige plan.
- No se registra el tipo `PagoDueño` en `notificationLogs`: la idempotencia del aviso al dueño la da la transición a `aprobado`, que ocurre una sola vez.
- Los estados de pago se guardan con los valores en español del contrato (`pendiente`, `aprobado`, …). Se agrega `devuelto` para reembolsos y contracargos, que **no** revierten la membresía pero sí le avisan al dueño.
- La mascota del conejo se omite.

## Review Focus

1. **Fecha corrida un día:** `2027-01-15` tiene que mostrarse como `15/01/2027` en Argentina (UTC−3), y "hoy" a las 23:30 hora local tiene que ser el día local, no el de UTC. Lo cubren el test de `formatFecha` (Task 14) y el de `todayIn` cerca de la medianoche (Task 3).
2. **DNI tipeado con puntos o espacios** (`30.123.456`, ` 30123456 `): tiene que encontrar a la alumna, y un DNI con letras tiene que dar 400, no 500. Lo cubren los tests de la Task 3 y de la Task 8.
3. **DNI duplicado al dar de alta:** 409 con el mensaje "Ya existe una alumna con ese DNI", que se muestra en el formulario. Lo cubren los tests de la Task 7 y de la Task 17.
4. **Webhook repetido, fuera de orden o de otro tópico** (por ejemplo `merchant_order`): renueva una sola vez y nunca responde 500. Lo cubren los tests de la Task 10.
5. **Telegram o Gmail caídos:** el pago igual se acredita, y el recordatorio fallido se reintenta en la próxima corrida. Lo cubren los tests de la Task 10 y de la Task 12.

---

## Mapa de archivos

```
/                       package.json (workspaces), .gitignore, CLAUDE.md, README.md, Dockerfile, .dockerignore
shared/src/             index.ts, contract.ts           ← esquemas Zod + tipos inferidos
backend/
  drizzle.config.ts, tsup.config.ts, vitest.config.ts, tsconfig.json, .env.example
  drizzle/              migraciones SQL generadas
  src/server.ts         arranque real (config → db → integraciones → app → scheduler)
  src/app.ts            buildApp(deps): FastifyInstance
  src/config.ts         loadConfig(env)
  src/errors.ts         HttpError + manejador de errores
  src/domain/           dates.ts, membership.ts, dni.ts     ← funciones puras
  src/db/               schema.ts, client.ts
  src/integrations/     types.ts, mercadopago.ts, mpSignature.ts, telegram.ts, email.ts, console.ts, index.ts
  src/services/         auth.ts, students.ts, plans.ts, payments.ts, reports.ts, reminders.ts, messages.ts
  src/routes/           auth.ts, public.ts, webhooks.ts, admin.ts
  src/jobs/             scheduler.ts
  test/                 helpers.ts, fakes.ts, *.test.ts
frontend/src/
  lib/                  api.ts, format.ts, navigation.ts, queries.ts
  components/           BrandHeader.tsx, EstadoBadge.tsx, ui.tsx, AdminGuard.tsx
  pages/public/         Pagar.tsx, Resultado.tsx
  pages/admin/          AdminLayout.tsx, Login.tsx, Dashboard.tsx, Alumnas.tsx, AlumnaForm.tsx, alumnaForm.ts,
                        Planes.tsx, Pagos.tsx, QR.tsx, Config.tsx
  test/                 setup.ts
frontend/public/        brand/logo.png, brand/equipo.jpg, icons/icon-192.png, icons/icon-512.png, manifest.webmanifest
```

---

### Task 1: Monorepo y repo git único

**Files:**
- Delete: `backend/` completo (scaffold .NET), `frontend/.git/`, `frontend/CLAUDE.md`, `frontend/dist/` (`frontend/src/lib/types.ts` se borra recién en la Task 14).
- Create: `package.json`, `.gitignore`, `CLAUDE.md` (raíz)
- Modify: `frontend/package.json` (nombre `@bodyenergy/frontend`)

- [ ] **Step 1: Confirmar que no hay nada que perder.** Correr `git -C frontend log` y `git -C backend log`. Lo esperado es "does not have any commits yet" en los dos, y `git -C <dir> remote -v` vacío. Si alguno tiene commits o un remoto, frenar y avisarle al usuario.
- [ ] **Step 2: Borrar** `backend/` (entero), `frontend/.git` y `frontend/CLAUDE.md`.
- [ ] **Step 3: Crear `package.json` raíz:** `"name": "bodyenergy"`, `"private": true`, `"type": "module"`, `"workspaces": ["shared", "frontend"]`, `"engines": { "node": ">=24" }`. El workspace `backend` se agrega en la Task 3, cuando exista la carpeta. Scripts:
  - `dev`: `npm run dev -w frontend`. En la Task 3 pasa a `concurrently -n api,web -c red,yellow "npm run dev -w backend" "npm run dev -w frontend"`, y se suma `concurrently` como dev dependency.
  - `build`: `npm run typecheck -w shared && npm run build -w frontend`. En la Task 3 se le agrega `&& npm run build -w backend`.
  - `test`: `npm run test --workspaces --if-present`
  - `lint`: `npm run lint --workspaces --if-present`
- [ ] **Step 4: Crear `.gitignore` raíz:** `node_modules`, `dist`, `.env`, `.env.*` (salvo `!.env.example`), `backend/.data/`, `*.log`, `.DS_Store`, `.vscode/*` (salvo `!.vscode/extensions.json`), `.idea`. Borrar `frontend/.gitignore`, que queda cubierto por este.
- [ ] **Step 5: Crear `CLAUDE.md` raíz.** Reemplaza a los dos anteriores. Contenido mínimo:
  - qué es el proyecto (un párrafo de §1 del spec);
  - que el spec y este plan son la fuente de verdad, con sus paths;
  - la estructura de workspaces;
  - los comandos `npm run dev | build | test | lint`;
  - que el código y la conversación van en español;
  - que el contrato vive en `shared/` y no se duplica.

  Se completa en la Task 19.
- [ ] **Step 6:** `git init -b main` en la raíz, y después `npm install`. Lo esperado es que instale sin errores, con un único `package-lock.json` en la raíz (borrar `frontend/package-lock.json` y `frontend/node_modules` antes del install).
- [ ] **Step 7: Verificar** con `npm run build -w frontend`, que tiene que compilar como antes.
- [ ] **Step 8: Commit.**
  ```bash
  git add -A
  git commit -m "Monorepo con workspaces; se elimina el scaffold .NET"
  ```

### Task 2: Contrato compartido (`shared/`)

**Files:**
- Create: `shared/package.json`, `shared/tsconfig.json`, `shared/src/contract.ts`, `shared/src/index.ts`, `shared/src/contract.test.ts`

**Interfaces:**
- Produces (exportados desde `@bodyenergy/shared`): el esquema Zod y su tipo `z.infer` con el mismo nombre en PascalCase para cada uno de estos:

| Esquema | Forma |
|---|---|
| `estadoSchema` | `z.enum(['al_dia','por_vencer','vencida','sin_membresia'])` |
| `fechaSchema` | `z.string().regex(/^\d{4}-\d{2}-\d{2}$/)` |
| `membresiaRequestSchema` | `{ documento: string (1..20) }` |
| `membresiaResponseSchema` | `{ firstName, planName, price: int, endDate: fecha \| null, estado }` |
| `iniciarPagoRequestSchema` | `{ documento: string (1..20) }` |
| `iniciarPagoResponseSchema` | `{ checkoutUrl: url }` |
| `loginRequestSchema` | `{ email: email, password: string min 1 }` |
| `loginResponseSchema` | `{ token: string }` |
| `planSchema` | `{ id: int, name: string 1..60, price: int > 0, durationDays: int 1..366, isActive: boolean }` |
| `planInputSchema` | `planSchema.omit({ id })` con `isActive` default `true` |
| `alumnaSchema` | `{ id, firstName, lastName, dni, email: string \| null, phone: string \| null, planId, planName, isActive, endDate: fecha \| null, estado }` |
| `alumnaInputSchema` | `{ firstName 1..60, lastName 1..60, dni: string 1..20, email: email \| null (el string vacío se convierte en null), phone: string \| null (ídem), planId: int, endDate: fecha \| null, isActive: boolean default true }` |
| `pagoMetodoSchema` | `z.enum(['mercadopago','efectivo','transferencia'])` |
| `pagoEstadoSchema` | `z.enum(['pendiente','aprobado','rechazado','cancelado','devuelto'])` |
| `pagoSchema` | `{ id: uuid, studentId, alumnaNombre, planName, amount: int, method, status, createdAt: ISO string, approvedAt: ISO string \| null }` |
| `pagosResponseSchema` | `{ pagos: pago[], totalAprobado: int }` |
| `pagoManualRequestSchema` | `{ studentId: int, method: z.enum(['efectivo','transferencia']) }` |
| `pagoManualResponseSchema` | `{ endDate: fecha }` |
| `resumenResponseSchema` | `{ alDia, porVencer, vencidas, sinMembresia, cobradoMes: int, proximos: alumna[], ultimosPagos: pago[] }` |
| `errorResponseSchema` | `{ error: string }` |

- [ ] **Step 1: `shared/package.json`:** `"name": "@bodyenergy/shared"`, `"type": "module"`, `"exports": { ".": "./src/index.ts" }` (solo fuente TS: Vite, tsx y tsup lo incluyen en sus bundles). Dependencia: `zod@^4`. Scripts: `typecheck` (`tsc --noEmit`) y `test` (`vitest run`). En `tsconfig.json`: `strict`, `module: ESNext`, `moduleResolution: Bundler`, `erasableSyntaxOnly`, `noEmit`.
- [ ] **Step 2: Escribir los tests en `contract.test.ts`:**
  - `alumnaInputSchema.parse({ ...válida, email: '' }).email === null`, y lo mismo para `phone: ''`;
  - `alumnaInputSchema` sin `isActive` da `isActive === true`;
  - `fechaSchema.safeParse('15/01/2027').success === false`;
  - `planInputSchema.safeParse({ name: 'Mensual', price: 0, durationDays: 30 }).success === false`.
- [ ] **Step 3:** Correr `npm test -w shared`. Lo esperado es que falle (módulo inexistente).
- [ ] **Step 4: Implementar** `contract.ts` según la tabla, e `index.ts` con `export * from './contract'`.
- [ ] **Step 5:** Correr `npm test -w shared` y `npm run typecheck -w shared`. Lo esperado es PASS.
- [ ] **Step 6: Commit.** `git add shared package-lock.json` y luego `git commit -m "Contrato compartido con Zod"`.

### Task 3: Dominio puro (fechas, estado, renovación, DNI)

**Files:**
- Create: `backend/package.json`, `backend/tsconfig.json`, `backend/vitest.config.ts`, `backend/src/domain/dates.ts`, `backend/src/domain/membership.ts`, `backend/src/domain/dni.ts`, `backend/test/domain.test.ts`

**Interfaces:**
- Produces:
  - `todayIn(timeZone: string, now: Date): string`: usa `Intl.DateTimeFormat('en-CA', { timeZone })` y devuelve `YYYY-MM-DD`.
  - `addDays(date: string, days: number): string`: aritmética en UTC.
  - `diffDays(a: string, b: string): number`: `a - b` en días.
  - `renewEndDate(currentEnd: string | null, today: string, durationDays: number): string`
  - `membershipStatus(endDate: string | null, today: string): Estado`
  - `reminderTypeFor(endDate: string, today: string): 'por_vencer' | 'vence_hoy' | 'vencida' | null`
  - `normalizeDni(raw: string): string | null`: saca puntos, espacios y guiones; un resultado válido tiene 7 u 8 dígitos; si no, devuelve `null`.

- [ ] **Step 0:** En el `package.json` raíz, agregar `"backend"` a `workspaces` y actualizar los scripts `dev` y `build` como indica la Task 1.
- [ ] **Step 1: `backend/package.json`:** `"name": "@bodyenergy/backend"`, `"type": "module"`. Scripts:
  - `dev`: `tsx watch --env-file-if-exists=.env src/server.ts`
  - `build`: `tsc --noEmit && tsup`
  - `start`: `node dist/server.js`
  - `test`: `vitest run`
  - `lint`: `oxlint src test`
  - `db:generate`: `drizzle-kit generate`

  Dependencias: `@bodyenergy/shared` (`"*"`), `zod`, `fastify`, `@fastify/static`, `@fastify/rate-limit`, `@fastify/jwt`, `drizzle-orm`, `pg`, `@electric-sql/pglite`, `mercadopago`, `nodemailer`, `croner`, `bcryptjs`. Dev: `typescript`, `tsx`, `tsup`, `vitest`, `drizzle-kit`, `oxlint`, `@types/node`, `@types/pg`, `@types/nodemailer`. En `tsconfig.json`: `strict`, `module: ESNext`, `moduleResolution: Bundler`, `target: ES2023`, `noEmit`, `types: ["node"]`, `include: ["src", "test"]`.
- [ ] **Step 2: Escribir los tests en `domain.test.ts`:**
  - `addDays('2027-01-30', 3) === '2027-02-02'`; `addDays('2028-02-28', 1) === '2028-02-29'`; `diffDays('2027-01-15', '2027-01-10') === 5`.
  - `todayIn('America/Argentina/Cordoba', new Date('2027-01-15T02:30:00Z')) === '2027-01-14'` (son las 23:30 locales).
  - `renewEndDate('2027-01-15', '2027-01-10', 30) === '2027-02-14'` (renovación anticipada); `renewEndDate('2027-01-05', '2027-01-10', 30) === '2027-02-09'` (vencida); `renewEndDate(null, '2027-01-10', 30) === '2027-02-09'`; `renewEndDate('2027-01-10', '2027-01-10', 30) === '2027-02-09'` (vence hoy).
  - Con hoy `2027-01-10`, `membershipStatus` da: `null` → `sin_membresia`; `'2027-01-14'` → `al_dia`; `'2027-01-13'` → `por_vencer`; `'2027-01-10'` → `por_vencer`; `'2027-01-09'` → `vencida`.
  - Con hoy `2027-01-10`, `reminderTypeFor` da: `'2027-01-13'` → `por_vencer`; `'2027-01-10'` → `vence_hoy`; `'2027-01-09'` → `vencida`; `'2027-01-12'` → `null`; `'2027-01-08'` → `null`.
  - `normalizeDni(' 30.123.456 ') === '30123456'`; `normalizeDni('1234567') === '1234567'`; `normalizeDni('30a23456') === null`; `normalizeDni('123456') === null`; `normalizeDni('123456789') === null`.
- [ ] **Step 3:** Correr `npm test -w backend`. Lo esperado es FAIL.
- [ ] **Step 4: Implementar** los tres archivos de `src/domain/`.
- [ ] **Step 5:** Correr `npm test -w backend`. Lo esperado es PASS.
- [ ] **Step 6: Commit.** `git commit -m "Dominio: fechas, estado, renovación y DNI"` (con `git add backend package-lock.json`).

### Task 4: Base de datos (esquema Drizzle, migraciones, PGlite/Neon)

**Files:**
- Create: `backend/src/db/schema.ts`, `backend/src/db/client.ts`, `backend/drizzle.config.ts`, `backend/drizzle/*` (generado), `backend/test/db.test.ts`

**Interfaces:**
- Produces:
  - Tablas en `schema.ts`, en snake_case en SQL y camelCase en TS:
    - `plans`: `id serial pk`, `name text`, `price integer`, `durationDays integer`, `isActive boolean default true`.
    - `students`: `id serial`, `firstName`, `lastName`, `dni text unique`, `email text null`, `phone text null`, `planId int fk → plans`, `isActive boolean default true`, `createdAt timestamptz default now`.
    - `memberships`: `id serial`, `studentId int unique fk`, `planId int fk`, `startDate date`, `endDate date`. Las columnas `date` van con `{ mode: 'string' }`.
    - `payments`: `id uuid pk defaultRandom`, `studentId fk`, `planId fk`, `amount integer`, `method text`, `status text`, `mpPaymentId text unique null`, `createdAt timestamptz default now`, `approvedAt timestamptz null`.
    - `notificationLogs`: `id serial`, `studentId fk`, `type text`, `endDate date string`, `channel text`, `sentAt timestamptz default now`, con `uniqueIndex` sobre `(studentId, type, endDate)`.
    - `adminUsers`: `id serial`, `email text unique`, `passwordHash text`.
  - `type Db = PgDatabase<PgQueryResultHKT, typeof schema>`, que es compatible con los dos drivers.
  - `createDb(opts: { databaseUrl?: string; pgliteDir?: string; migrationsDir: string }): Promise<{ db: Db; close(): Promise<void> }>`:
    - con `databaseUrl` usa `pg` Pool + `drizzle-orm/node-postgres`;
    - sin `databaseUrl` usa PGlite (en `pgliteDir`, o en memoria si es `undefined`) + `drizzle-orm/pglite`;
    - en los dos casos aplica las migraciones con el migrator del driver antes de devolver.

- [ ] **Step 1: Escribir los tests en `db.test.ts`.** Usan `createDb({ migrationsDir: 'drizzle' })` en memoria:
  - insertar un plan y una alumna y leerlos;
  - insertar dos alumnas con el mismo `dni` lanza error (unique);
  - insertar dos `notificationLogs` con la misma `(studentId, type, endDate)` y `onConflictDoNothing()` devuelve 0 filas en el segundo `returning()`.
- [ ] **Step 2:** Correr el test. Lo esperado es FAIL.
- [ ] **Step 3: Implementar** `schema.ts` y `drizzle.config.ts` (`dialect: 'postgresql'`, `schema: './src/db/schema.ts'`, `out: './drizzle'`). Correr `npm run db:generate -w backend`; lo esperado es que se cree `drizzle/0000_*.sql`.
- [ ] **Step 4: Implementar** `client.ts`.
- [ ] **Step 5:** Correr `npm test -w backend`. Lo esperado es PASS.
- [ ] **Step 6: Commit.** `git commit -m "Esquema de base de datos y migraciones"`.

### Task 5: Esqueleto de la app (config, errores, fakes, archivos estáticos)

**Files:**
- Create: `backend/src/config.ts`, `backend/src/errors.ts`, `backend/src/integrations/types.ts`, `backend/src/app.ts`, `backend/test/fakes.ts`, `backend/test/helpers.ts`, `backend/test/app.test.ts`, `backend/.env.example`

**Interfaces:**
- Produces:
  - `integrations/types.ts`:
    ```ts
    export type MpStatus = 'approved'|'pending'|'in_process'|'authorized'|'rejected'|'cancelled'|'refunded'|'charged_back'
    export interface MercadoPagoGateway {
      createPreference(i: { paymentId: string; title: string; amount: number; planId: number }): Promise<{ checkoutUrl: string }>
      getPayment(mpPaymentId: string): Promise<{ id: string; status: MpStatus; externalReference: string | null; amount: number }>
    }
    export interface OwnerNotifier { send(text: string): Promise<void> }
    export interface EmailSender { send(m: { to: string; subject: string; text: string }): Promise<void> }
    export interface Clock { now(): Date; today(): string }
    ```
  - `Config` y `loadConfig(env: NodeJS.ProcessEnv): Config`, con estos campos:
    - `isProduction`, `port` (default 3000), `publicUrl` (default dev `http://localhost:5173`), `jwtSecret` (default dev `dev-secret`);
    - `timezone` (`TZ_GIMNASIO`, default `America/Argentina/Cordoba`), `reminderHour` (default 9);
    - `databaseUrl?`, `pgliteDir` (default `.data/pglite`), `migrationsDir` (default `drizzle`), `staticDir` (default `../frontend/dist`);
    - `mp: { accessToken?, webhookSecret? }`, `telegram: { botToken?, chatId? }`;
    - `smtp: { host: 'smtp.gmail.com', port: 465, user?, password?, from? }`, `admin?: { email, password }`.

    En producción es error si falta alguno de `PUBLIC_URL`, `JWT_SECRET`, `DATABASE_URL`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `SMTP_USER`, `SMTP_PASSWORD`. El mensaje tiene que nombrar las variables faltantes.
  - `class HttpError extends Error { constructor(status: number, message: string) }`. El manejador de errores hace:
    - `HttpError` → `{ error }` con su status;
    - `ZodError` → 400 `{ error: 'Datos inválidos' }`;
    - errores de rate limit → 429 `{ error: 'Demasiados intentos. Esperá un minuto.' }`;
    - cualquier otro → 500 `{ error: 'Error interno' }`, y loguea el error.
  - `interface AppDeps { db: Db; config: Config; mp: MercadoPagoGateway; owner: OwnerNotifier; email: EmailSender; clock: Clock }`.
  - `buildApp(deps: AppDeps): Promise<FastifyInstance>`, con `trustProxy: true`. Registra:
    - `@fastify/rate-limit` con `global: false`;
    - las rutas bajo `/api` (que cada task agrega en su archivo de `routes/`);
    - `GET /api/health` → `{ ok: true }`;
    - cualquier `/api/*` desconocido → 404 `{ error: 'No encontrado' }`;
    - si `staticDir` existe, `@fastify/static` y, para el resto de los GET, `index.html` (fallback de SPA).
  - En `test/fakes.ts`:
    - `FakeMp` registra las llamadas y permite `setPayment(id, data)`;
    - `FakeOwner` acumula `messages: string[]` y tiene `fail = true` para simular caída;
    - `FakeEmail` acumula `sent[]` y tiene `failFor: Set<string>`;
    - `FakeClock` tiene `set(nowIso)`, y `today()` usa `todayIn(config.timezone, now)`.
  - `test/helpers.ts`: `createTestContext(overrides?: Partial<Config>): Promise<{ app, db, mp, owner, email, clock, config, close }>`, con PGlite en memoria y el reloj en `2027-01-10T12:00:00-03:00`, más `testConfig()`.

- [ ] **Step 1: Escribir los tests en `app.test.ts`:**
  - `GET /api/health` da 200 `{ ok: true }`;
  - `GET /api/nada` da 404 `{ error: 'No encontrado' }`;
  - con `staticDir` apuntando a un directorio temporal con `index.html` que contiene `<p>spa</p>`, `GET /admin/alumnas` da 200 y el cuerpo contiene `spa`;
  - `loadConfig({ NODE_ENV: 'production' })` lanza un error cuyo mensaje contiene `MP_ACCESS_TOKEN`.
- [ ] **Step 2:** Correr el test. Lo esperado es FAIL.
- [ ] **Step 3: Implementar** los archivos listados. En `.env.example` van todas las variables de `Config`, comentadas en español.
- [ ] **Step 4:** Correr el test. Lo esperado es PASS.
- [ ] **Step 5: Commit.** `git commit -m "Esqueleto de la API con Fastify"`.

### Task 6: Login del dueño

**Files:**
- Create: `backend/src/services/auth.ts`, `backend/src/routes/auth.ts`, `backend/test/auth.test.ts`
- Modify: `backend/src/app.ts` (registrar `@fastify/jwt` con `config.jwtSecret` y el decorador `requireAdmin`), `backend/test/helpers.ts` (agregar `authHeader()`)

**Interfaces:**
- Produces:
  - `ensureAdmin(db, admin?: { email: string; password: string }): Promise<void>`: si viene `admin` y no existe ese email, lo crea con `bcryptjs.hash(pw, 10)`. Si ya existe, no hace nada; no pisa la contraseña.
  - `POST /api/auth/login` (`loginRequestSchema`) → `{ token }`. El JWT lleva `{ sub: adminId }` y `expiresIn: '7d'`. Rate limit de 5 por minuto. Si las credenciales son incorrectas: 401 `{ error: 'Email o contraseña incorrectos' }`.
  - `app.requireAdmin`: es un preHandler; si no hay JWT válido responde 401 `{ error: 'Sesión vencida' }`. Lo usan todas las rutas `/api/admin/*`.
  - En los tests, `authHeader(): Promise<{ authorization: string }>` crea un admin `dueno@test.com`, hace login y devuelve el header.

- [ ] **Step 1: Escribir los tests:**
  - con las credenciales correctas el login da 200 con `token`;
  - con una contraseña incorrecta, 401;
  - el sexto intento en un minuto da 429;
  - `GET /api/admin/planes` sin token da 401, y con `authHeader()` da 200 (esta ruta llega en la Task 7; marcar el test con `it.todo` hasta entonces o registrar una ruta mínima);
  - `ensureAdmin` dos veces con el mismo email deja una sola fila.
- [ ] **Step 2:** Correr el test. Lo esperado es FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** Correr el test. Lo esperado es PASS.
- [ ] **Step 5: Commit.** `git commit -m "Login del dueño con JWT"`.

### Task 7: Planes y alumnas (panel)

**Files:**
- Create: `backend/src/services/plans.ts`, `backend/src/services/students.ts`, `backend/src/routes/admin.ts`, `backend/test/admin-alumnas.test.ts`

**Interfaces:**
- Consumes: `membershipStatus`, `normalizeDni`, `requireAdmin`, `clock.today()`.
- Produces:
  - `GET /api/admin/planes` → `Plan[]`, ordenados por nombre. `POST` (`planInputSchema`) → 201 `Plan`. `PUT /api/admin/planes/:id` → `Plan`, o 404 si no existe.
  - `listStudents(db, today, filtros: { estado?: Estado; q?: string }): Promise<Alumna[]>`. Hace join con el plan y la membresía. `q` busca con `ilike` en nombre, apellido o DNI. Ordena por apellido. Con `estado` filtra después de calcular el estado.
  - `GET /api/admin/alumnas?estado=&q=` → `Alumna[]`. Incluye las inactivas solo si `estado` no viene y llega `incluirInactivas=1`.
  - `POST /api/admin/alumnas` (`alumnaInputSchema`) → 201 `Alumna`:
    - normaliza el DNI; si es inválido, 400 `{ error: 'DNI inválido' }`;
    - si el DNI ya existe, 409 `{ error: 'Ya existe una alumna con ese DNI' }`;
    - si el plan no existe, 400 `{ error: 'Plan inexistente' }`;
    - si viene `endDate`, inserta la membresía `{ startDate: today, endDate }` **sin crear ningún pago**.
  - `PUT /api/admin/alumnas/:id` → `Alumna`. Aplica las mismas validaciones. Si viene `endDate`, hace upsert de la membresía con ese `endDate` (y `planId` = el plan de la alumna). Si `endDate` es `null`, no toca la membresía. `isActive: false` es la baja.
  - No hay DELETE.

- [ ] **Step 1: Escribir los tests.** Todos con `authHeader()` y hoy `2027-01-10`:
  - Crear un plan `{ name: 'Mensual', price: 25000, durationDays: 30 }` da 201.
  - Crear una alumna con `dni: '30.123.456'` y `endDate: '2027-01-12'` da 201 con `dni === '30123456'` y `estado === 'por_vencer'`, y la tabla `payments` sigue vacía.
  - Crearla otra vez con `'30123456'` da 409 con `error === 'Ya existe una alumna con ese DNI'`.
  - `dni: 'abc'` da 400.
  - Una alumna sin `endDate` aparece con `estado === 'sin_membresia'`.
  - `PUT` con `endDate: '2027-03-01'` deja `estado === 'al_dia'`; un `PUT` posterior con `endDate: null` mantiene `'2027-03-01'`.
  - `GET ?estado=por_vencer` devuelve solo la que vence el 12/01.
  - `GET ?q=3012` la encuentra por DNI.
  - `PUT isActive:false` la saca del listado por defecto.
- [ ] **Step 2:** Correr el test. Lo esperado es FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** Correr el test. Lo esperado es PASS. Si en la Task 6 quedó un `it.todo`, se completa ahora.
- [ ] **Step 5: Commit.** `git commit -m "ABM de planes y alumnas"`.

### Task 8: Consulta pública por DNI

**Files:**
- Create: `backend/src/routes/public.ts`, `backend/test/public.test.ts`

**Interfaces:**
- Produces: `POST /api/public/membresia` (`membresiaRequestSchema`) → `MembresiaResponse`. Rate limit de 10 por minuto por IP.
  - Si el DNI normalizado es inválido: 400 `{ error: 'DNI inválido' }`.
  - Si no existe o la alumna está inactiva: 404 `{ error: 'No encontramos ese DNI' }`.
  - `firstName` es el primer nombre: `firstName.split(' ')[0]`.
  - Helper reutilizable: `findActiveStudentByDni(db, dni): Promise<{ student, plan, membership | null } | null>`.

- [ ] **Step 1: Escribir los tests:**
  - una alumna `María José`/`Gómez`, DNI `30123456`, plan Mensual, `endDate '2027-01-13'`. Consultar con `{ documento: '30.123.456' }` da 200 y el cuerpo es **exactamente** `{ firstName: 'María', planName: 'Mensual', price: 25000, endDate: '2027-01-13', estado: 'por_vencer' }` (se compara con `toEqual`, así que una clave de más hace fallar el test);
  - un DNI inexistente da 404;
  - una alumna inactiva da 404;
  - `{ documento: 'hola' }` da 400;
  - la consulta número 11 en un minuto da 429.
- [ ] **Step 2:** Correr el test. Lo esperado es FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** Correr el test. Lo esperado es PASS.
- [ ] **Step 5: Commit.** `git commit -m "Consulta pública de membresía por DNI"`.

### Task 9: Iniciar el pago con Mercado Pago

**Files:**
- Create: `backend/src/services/payments.ts` (primera parte), `backend/test/iniciar-pago.test.ts`
- Modify: `backend/src/routes/public.ts`

**Interfaces:**
- Consumes: `findActiveStudentByDni`, `MercadoPagoGateway.createPreference`.
- Produces:
  - `startPayment(deps, dni): Promise<{ checkoutUrl }>`:
    - inserta `payments` con `{ studentId, planId: student.planId, amount: plan.price, method: 'mercadopago', status: 'pendiente' }`;
    - después llama a `createPreference({ paymentId, title: \`Plan ${plan.name} - Body Energy\`, amount: plan.price, planId })`.
  - `POST /api/pagos/iniciar` (`iniciarPagoRequestSchema`) → `{ checkoutUrl }`. Rate limit de 10 por minuto. Los errores de DNI son los mismos que en la Task 8. Si `createPreference` falla, responde 502 `{ error: 'No pudimos conectar con Mercado Pago. Probá de nuevo.' }` y el pago queda en `cancelado`.

- [ ] **Step 1: Escribir los tests:**
  - con `FakeMp` devolviendo `{ checkoutUrl: 'https://mp.test/x' }`: la respuesta es 200 con esa URL; hay un pago `pendiente` con `amount 25000`; y `FakeMp.calls[0]` tiene `paymentId` = id del pago y `amount: 25000`;
  - si el body trae `planId: 999`, se ignora y se usa el plan de la alumna;
  - si `FakeMp` lanza un error, responde 502 y el pago queda `cancelado`.
- [ ] **Step 2:** Correr el test. Lo esperado es FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** Correr el test. Lo esperado es PASS.
- [ ] **Step 5: Commit.** `git commit -m "Inicio de pago con Checkout Pro"`.

### Task 10: Webhook de Mercado Pago (acreditación idempotente + Telegram)

**Files:**
- Create: `backend/src/integrations/mpSignature.ts`, `backend/src/services/messages.ts`, `backend/src/routes/webhooks.ts`, `backend/test/webhook.test.ts`
- Modify: `backend/src/services/payments.ts`

**Interfaces:**
- Produces:
  - `verifyMpSignature(i: { xSignature?: string; xRequestId?: string; dataId: string; secret: string }): boolean`. El header tiene la forma `ts=<ts>,v1=<hex>`. El manifest es `` `id:${dataId.toLowerCase()};request-id:${xRequestId};ts:${ts};` ``. Calcula HMAC-SHA256 con `secret` y compara con `crypto.timingSafeEqual`. Si falta el header o está mal formado, devuelve `false`.
  - `mapMpStatus(s: MpStatus): PagoEstado`:
    - `approved` → `aprobado`;
    - `rejected` → `rechazado`;
    - `cancelled` → `cancelado`;
    - `refunded` y `charged_back` → `devuelto`;
    - el resto → `pendiente`.
  - `processMpPayment(deps, mpPaymentId: string): Promise<void>`. Es idempotente y corre en una transacción:
    1. Consulta `getPayment(mpPaymentId)`. Si `externalReference` no es el uuid de un pago existente, loguea y termina.
    2. Busca el pago por `mpPaymentId` y, si no lo encuentra, el pago referenciado (`SELECT ... FOR UPDATE`). Si el referenciado está libre (sin `mpPaymentId`, o con un estado distinto de `aprobado`), lo toma. Si ya está `aprobado` con otro `mpPaymentId`, inserta un pago nuevo con los mismos alumna y plan, `amount` de MP y este `mpPaymentId`.
    3. Si el estado actual ya es `aprobado` y el nuevo también, no hace nada.
    4. Si pasa a `aprobado`: guarda `approvedAt = now`; renueva la membresía con `renewEndDate(actual, today, plan.durationDays)`, haciendo upsert (al crearla, `startDate = today`); y marca `duplicado = true` si la alumna tiene otro pago `aprobado` con `approvedAt` en las últimas 24 h.
    5. Si pasa de `aprobado` a `devuelto`: guarda el estado y **no** toca la membresía.
    6. **Después del commit** manda el Telegram que corresponda. Si `owner.send` falla, captura el error y loguea; nunca lo propaga.
  - En `messages.ts`, los textos van exactos:
    - `pagoAprobadoMsg({ nombre, apellido, plan, monto, endDate, duplicado })`: `` `💸 Pagó ${nombre} ${apellido} · Plan ${plan} · ${formatARS(monto)} · vence ${dd/mm/aaaa}` ``. Si `duplicado`, se agrega `` `\n⚠️ Segundo pago en 24 h: la membresía se extendió hasta ${dd/mm/aaaa}` ``.
    - `pagoDevueltoMsg({ nombre, apellido, monto })`: `` `⚠️ Se devolvió el pago de ${nombre} ${apellido} (${formatARS(monto)}). Revisá su vencimiento en el panel.` ``
    - `formatARS(n)`: `$` + `n.toLocaleString('es-AR')`, sin decimales.
    - `formatFechaCorta('2027-02-14')`: `'14/02/2027'`, armado con `split('-')`.
  - `POST /api/webhooks/mercadopago`:
    1. `type = query.type ?? body.type`; `dataId = query['data.id'] ?? body.data?.id`.
    2. Si `type !== 'payment'` o no hay `dataId`: 200 `{ ok: true }`.
    3. Si la firma es inválida: 401.
    4. Si no: `await processMpPayment` y 200. Si `processMpPayment` lanza un error, responde 500 para que Mercado Pago reintente.

- [ ] **Step 1: Escribir los tests.** El helper del test firma el pedido como lo hace Mercado Pago, con el `mp.webhookSecret` de `testConfig`. Partimos de una alumna con `endDate '2027-01-12'`, plan de 30 días y hoy `2027-01-10`:
  - `verifyMpSignature` da `true` con la firma correcta y `false` con un `v1` alterado o sin header.
  - Webhook sin firma: 401.
  - Webhook de tipo `merchant_order`: 200, sin llamadas a `getPayment`.
  - Un pago iniciado y MP `approved`: el pago queda `aprobado`, `endDate === '2027-02-11'`, y `owner.messages` es igual a `['💸 Pagó María Gómez · Plan Mensual · $25.000 · vence 11/02/2027']`.
  - El mismo webhook enviado dos veces: `endDate` sigue en `'2027-02-11'` y hay un solo mensaje.
  - Primero `pending` y después `approved` (mismo id): renueva una sola vez.
  - `rejected`: no renueva y no manda mensaje.
  - Segundo pago aprobado con otro id dentro de las 24 h: `endDate === '2027-03-13'` y el mensaje contiene `'⚠️ Segundo pago en 24 h'`.
  - `externalReference` desconocido: 200 y no cambia nada.
  - `owner.fail = true`: 200, y el pago queda aprobado y renovado.
  - De aprobado a `refunded`: `status === 'devuelto'`, `endDate` sin cambios y un mensaje que empieza con `'⚠️ Se devolvió'`.
- [ ] **Step 2:** Correr el test. Lo esperado es FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** Correr el test. Lo esperado es PASS.
- [ ] **Step 5: Commit.** `git commit -m "Webhook de Mercado Pago idempotente con aviso por Telegram"`.

### Task 11: Pago manual, resumen, historial de pagos y prueba de Telegram

**Files:**
- Create: `backend/src/services/reports.ts`, `backend/test/admin-pagos.test.ts`
- Modify: `backend/src/routes/admin.ts`, `backend/src/services/payments.ts`

**Interfaces:**
- Produces:
  - `POST /api/admin/pagos/manual` (`pagoManualRequestSchema`) → `{ endDate }`:
    - inserta un pago `aprobado` con `method` = el que viene en el pedido, `amount = plan.price` y `approvedAt = now`;
    - renueva con la misma función que el webhook (extraer `applyApprovedPayment(tx, payment, today)` en `payments.ts` y usarla desde los dos lados);
    - **no** manda Telegram;
    - si la alumna no existe o está inactiva, 404.
  - `GET /api/admin/pagos?mes=YYYY-MM&estado=` → `{ pagos, totalAprobado }`:
    - si no viene `mes`, usa el actual en la zona horaria del gimnasio;
    - el mes se aplica sobre `createdAt AT TIME ZONE tz`;
    - ordena por `createdAt` descendente;
    - `totalAprobado` es la suma de los aprobados de ese mes según `approvedAt AT TIME ZONE tz`.
  - `GET /api/admin/resumen` → `ResumenResponse`:
    - las cuatro cantidades se calculan sobre las alumnas activas;
    - `cobradoMes` es igual a `totalAprobado` del mes actual;
    - `proximos` son las alumnas activas con `endDate` entre hoy y hoy+7, ordenadas por `endDate`;
    - `ultimosPagos` son los 5 más recientes.
  - `POST /api/admin/telegram/prueba` → 200 `{ ok: true }` después de mandar `'✅ Body Energy: los avisos de pagos llegan a este chat.'`. Si el envío falla, 502 `{ error: 'No se pudo enviar el mensaje de Telegram' }`.

- [ ] **Step 1: Escribir los tests:**
  - El pago manual en `efectivo` para una alumna con `endDate '2027-01-05'` (hoy `2027-01-10`) devuelve `{ endDate: '2027-02-09' }`, aparece en `GET /pagos` con `method 'efectivo'` y `owner.messages` queda vacío.
  - El resumen con 4 alumnas (una al día, una por vencer, una vencida y una sin membresía) da `{ alDia: 1, porVencer: 1, vencidas: 1, sinMembresia: 1 }`; `proximos` tiene solo a la que está por vencer; y `cobradoMes === 25000` después del pago manual.
  - Un pago aprobado el `2027-01-31T23:30-03:00` cuenta en enero, no en febrero.
  - Con `owner.fail`, la prueba de Telegram da 502.
- [ ] **Step 2:** Correr el test. Lo esperado es FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** Correr el test. Lo esperado es PASS.
- [ ] **Step 5: Commit.** `git commit -m "Pago manual, resumen y pagos del mes"`.

### Task 12: Recordatorios de vencimiento por email

**Files:**
- Create: `backend/src/services/reminders.ts`, `backend/test/reminders.test.ts`
- Modify: `backend/src/services/messages.ts`

**Interfaces:**
- Produces:
  - `runReminders(deps: Pick<AppDeps,'db'|'email'|'clock'|'config'>): Promise<{ sent: number; failed: number }>`:
    - recorre las alumnas activas con email y membresía, y para cada una calcula `reminderTypeFor(endDate, today)`;
    - si da un tipo: inserta `notificationLogs { type, endDate, channel: 'email' }` con `onConflictDoNothing().returning()`; si no insertó nada, la saltea;
    - si insertó, manda el email; si el envío falla, borra ese log (para que se reintente en la próxima corrida), suma a `failed` y sigue con la siguiente.
  - `reminderEmail(tipo, { nombre, plan, precio, endDate, link }): { subject, text }`, en `messages.ts`. Los asuntos van exactos:
    - `por_vencer`: `` `${nombre}, tu membresía vence el ${dd/mm} 💪` ``
    - `vence_hoy`: `` `${nombre}, hoy vence tu membresía` ``
    - `vencida`: `` `${nombre}, tu membresía venció ayer` ``

    El cuerpo es texto plano con `¡Hola ${nombre}!`, el plan, el precio, la fecha, `Renovala en un minuto desde acá: ${link}`, y la firma `Recargá tu energía 💪\nGimnasio Body Energy`. `link` = `${config.publicUrl}/pagar`.

- [ ] **Step 1: Escribir los tests.** Hoy `2027-01-10`, con estas alumnas: A vence `2027-01-13`, B `2027-01-10`, C `2027-01-09`, D `2027-01-12`, E `2027-01-13` pero inactiva, y F `2027-01-13` sin email:
  - la primera corrida da `sent === 3` (A, B y C), con los asuntos esperados, por ejemplo `'Ana, tu membresía vence el 13/01 💪'`;
  - la segunda corrida da `sent === 0`;
  - si a A se le cambia `endDate` a `2027-02-13` y el reloj pasa a `2027-02-10`, A vuelve a recibir `por_vencer`;
  - con `email.failFor` conteniendo el mail de B, la primera corrida da `failed === 1`; después se saca B de `failFor` y la siguiente corrida da `sent === 1` para B.
- [ ] **Step 2:** Correr el test. Lo esperado es FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** Correr el test. Lo esperado es PASS.
- [ ] **Step 5: Commit.** `git commit -m "Recordatorios de vencimiento por email"`.

### Task 13: Integraciones reales, scheduler y arranque

**Files:**
- Create: `backend/src/integrations/mercadopago.ts`, `telegram.ts`, `email.ts`, `console.ts`, `index.ts`, `backend/src/jobs/scheduler.ts`, `backend/src/server.ts`, `backend/tsup.config.ts`, `backend/test/integrations.test.ts`

**Interfaces:**
- Produces:
  - `createMercadoPago(cfg: { accessToken; publicUrl }): MercadoPagoGateway`. Usa `MercadoPagoConfig`, `Preference` y `Payment` del SDK v2:
    - `items: [{ id: String(planId), title, quantity: 1, unit_price: amount, currency_id: 'ARS' }]`;
    - `external_reference: paymentId`;
    - `back_urls` a `${publicUrl}/pago/exito|pendiente|error`;
    - `notification_url: ${publicUrl}/api/webhooks/mercadopago`;
    - `auto_return: 'approved'` solo si `publicUrl` empieza con `https://` (Mercado Pago rechaza `localhost`);
    - devuelve `init_point`.
  - `createTelegram(cfg: { botToken; chatId }, fetchFn = fetch): OwnerNotifier`. Hace `POST https://api.telegram.org/bot${botToken}/sendMessage` con el JSON `{ chat_id, text }`; si la respuesta no es OK, lanza un error.
  - `createEmail(smtp): EmailSender`: Nodemailer con `secure: port === 465`.
  - `console.ts`: implementaciones que solo loguean, con el prefijo `[dev]`. La de Mercado Pago devuelve `checkoutUrl = ${publicUrl}/pago/exito`.
  - `createIntegrations(config): { mp, owner, email }`. Por cada integración usa la real si tiene credenciales, y si no la de consola. En producción, `loadConfig` ya garantizó las credenciales.
  - `startReminderSchedule(deps, log): Cron`. Programa `new Cron(\`0 ${reminderHour} * * *\`, { timezone })` con `runReminders`. Además, al arrancar, si la hora local es mayor o igual a `reminderHour`, corre `runReminders` una vez (el log de notificaciones evita duplicados).
  - `server.ts`: `loadConfig(process.env)` → `createDb` → `ensureAdmin` → `buildApp` → `listen({ port, host: '0.0.0.0' })` → `startReminderSchedule`.
  - `tsup.config.ts`: `entry: ['src/server.ts']`, `format: 'esm'`, `target: 'node24'`, `noExternal: ['@bodyenergy/shared']`, `clean: true`.

- [ ] **Step 1: Escribir los tests:**
  - `createTelegram({ botToken: 'T', chatId: '42' }, fetchMock).send('hola')` llama a `https://api.telegram.org/botT/sendMessage` con `{ chat_id: '42', text: 'hola' }`; si `fetchMock` responde 400, la promesa se rechaza;
  - `createIntegrations(testConfig())` sin credenciales devuelve las implementaciones de consola, sin lanzar errores.
- [ ] **Step 2:** Correr el test. Lo esperado es FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Verificar:**
  - `npm test -w backend` tiene que dar PASS en todos los tests;
  - `npm run build -w backend` tiene que generar `backend/dist/server.js`;
  - `npm run lint -w backend` tiene que quedar sin errores;
  - `npm run dev -w backend` con `ADMIN_EMAIL=dueno@local` y `ADMIN_PASSWORD=dev` tiene que loguear que escucha en 3000, y `curl http://localhost:3000/api/health` tiene que devolver `{"ok":true}`.
- [ ] **Step 5: Commit.** `git commit -m "Integraciones reales, scheduler y arranque del servidor"`.

### Task 14: Base del frontend (marca, contrato, cliente HTTP, formatos)

**Files:**
- Delete: `frontend/src/lib/types.ts`
- Create:
  - `frontend/src/lib/format.ts`, `frontend/src/lib/navigation.ts`, `frontend/src/lib/queries.ts`
  - `frontend/src/components/BrandHeader.tsx`, `frontend/src/components/EstadoBadge.tsx`, `frontend/src/components/ui.tsx`
  - `frontend/src/test/setup.ts`, `frontend/src/lib/format.test.ts`, `frontend/src/lib/api.test.ts`, `frontend/vitest.config.ts`
  - `frontend/public/brand/logo.png`, `frontend/public/brand/equipo.jpg`, `frontend/public/icons/icon-192.png`, `frontend/public/icons/icon-512.png`, `frontend/public/manifest.webmanifest`
- Modify: `frontend/package.json`, `frontend/vite.config.ts`, `frontend/index.html`, `frontend/src/index.css`, `frontend/src/lib/api.ts`, `frontend/src/main.tsx`
- Delete: `frontend/public/icons.svg`, `frontend/public/favicon.svg`, `frontend/README.md` (plantilla de Vite)

**Interfaces:**
- Produces:
  - `formatARS(n: number): string` → `'$25.000'`. `formatFecha(f: string): string` → `'15/01/2027'`, armado con `split('-')`.
  - `class ApiError extends Error { status: number }`. `api<T>(path, init?)`, con la misma firma que hoy:
    - si la respuesta no es OK, lanza `ApiError` con `body.error` como mensaje (o `'Error de conexión'` si falla la red);
    - si recibe un 401 en una ruta que no es `/auth/login`, ejecuta `setToken(null)` y llama al handler registrado con `setUnauthorizedHandler(fn)`. Por defecto el handler hace `redirectTo('/admin/login')`.
  - `redirectTo(url: string): void`, en `navigation.ts`: `window.location.assign`, aislado para poder mockearlo en los tests.
  - `queries.ts`: hooks de TanStack Query tipados con `@bodyenergy/shared`:
    - `useResumen()`, `useAlumnas(filtros)`, `useGuardarAlumna()`, `usePlanes()`, `useGuardarPlan()`, `usePagos(mes)`, `usePagoManual()`, `useProbarTelegram()`;
    - las mutaciones invalidan `['alumnas']`, `['resumen']`, `['pagos']` y `['planes']` según corresponda.
  - `<BrandHeader tagline?: string compact?: boolean />`: bloque `bg-brand` con "GIMNASIO" (fina, `tracking-[0.5em]`, crema), "BODY ENERGY" (`font-display`, crema, grande) y el tagline, que por defecto es `'Recargá tu energía'`. Con `compact` es la barra del panel.
  - `<EstadoBadge estado: Estado />`:
    - `al_dia`: "Al día", verde;
    - `por_vencer`: "Por vencer", ámbar;
    - `vencida`: "Vencida", rojo;
    - `sin_membresia`: "Sin membresía", gris.
  - `ui.tsx`: `Button` (variantes `primary` roja y `ghost`), `Input` (con label y error), `Card`, `Select`. Son wrappers simples de Tailwind.
  - Tema en `index.css`: `@theme { --color-brand: #FF3030; --color-brand-dark: #E02A2A; --color-crema: #FFE9A0; --color-tinta: #1A1A1A; --font-display: 'Bebas Neue', sans-serif; --font-sans: 'Inter Variable', system-ui, sans-serif; }`. El `body` va en `bg-stone-50 text-tinta`.

- [ ] **Step 1: Dependencias.**
  - `frontend/package.json`: nombre `@bodyenergy/frontend`; agregar `@bodyenergy/shared`, `@fontsource/bebas-neue` y `@fontsource-variable/inter`.
  - Dev: `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`.
  - Script `test`: `vitest run`.
  - En `vite.config.ts`, el proxy de `/api` pasa a `http://localhost:3000`.
- [ ] **Step 2: Escribir los tests.**
  - `format.test.ts`: `formatARS(25000) === '$25.000'`, `formatFecha('2027-01-15') === '15/01/2027'`, `formatFecha('2027-12-31') === '31/12/2027'`.
  - `api.test.ts`, con `fetch` mockeado:
    - un 404 con `{ error: 'No encontramos ese DNI' }` lanza un `ApiError` con `status 404` y ese mensaje;
    - un 401 en `/admin/resumen` borra `be_token` de `localStorage` y llama al handler;
    - un 401 en `/auth/login` no llama al handler.
- [ ] **Step 3:** Correr `npm test -w frontend`. Lo esperado es FAIL.
- [ ] **Step 4: Implementar** `format.ts`, `navigation.ts` y los cambios en `api.ts`. Borrar `types.ts` y reemplazar sus imports por `@bodyenergy/shared`.
- [ ] **Step 5: Assets de marca.**
  - Copiar `docs/superpowers/specs/assets/logo-rojo.png` a `public/brand/logo.png` y `equipo-running.jpg` a `public/brand/equipo.jpg`.
  - Generar `icon-192.png` e `icon-512.png`: un recorte cuadrado y centrado del logo sobre fondo `#FF3030`, con cualquier herramienta, por ejemplo `System.Drawing` desde PowerShell.
  - La mascota del conejo **se omite**: el recorte desde la foto de la botella no da calidad, y el spec lo permite.
- [ ] **Step 6: PWA e `index.html`.**
  - `manifest.webmanifest`: `name 'Body Energy'`, `short_name 'Body Energy'`, `start_url '/admin'`, `display 'standalone'`, `background_color '#FF3030'`, `theme_color '#FF3030'`, `lang 'es-AR'` y los dos íconos.
  - `index.html`: `lang="es-AR"`, `<title>Body Energy · Gimnasio</title>`, `<meta name="theme-color" content="#FF3030">`, link al manifest, `apple-touch-icon` y favicon `icons/icon-192.png`.
  - En `main.tsx`, importar `@fontsource/bebas-neue` y `@fontsource-variable/inter`.
- [ ] **Step 7: Implementar** `BrandHeader`, `EstadoBadge`, `ui.tsx` y `queries.ts`.
- [ ] **Step 8: Verificar.** `npm test -w frontend`, `npm run build -w frontend` y `npm run lint -w frontend` tienen que pasar.
- [ ] **Step 9: Commit.** `git commit -m "Base del frontend: marca, contrato compartido y cliente HTTP"`.

### Task 14b: Modo demo del frontend (API simulada en el navegador)

> Pedido del usuario: poder levantar el frontend y ver cómo se ve la app **antes** de que exista el backend. Orden de ejecución de esta etapa: 1 → 2 → 14 → 14b → 15 → 16 → 17 → 18. El backend (Tasks 3–13) y la Task 19 quedan para una etapa siguiente.

**Files:**
- Create: `frontend/src/demo/data.ts`, `frontend/src/demo/handlers.ts`, `frontend/src/demo/handlers.test.ts`, `frontend/src/demo/DemoBanner.tsx`, `frontend/.env.demo`
- Modify: `frontend/src/lib/api.ts`, `frontend/package.json`, `frontend/src/App.tsx`

**Interfaces:**
- Produces:
  - `demoFetch(path: string, init?: RequestInit): Promise<Response>`. Recibe el path **sin** `/api`, igual que `api()`. Implementa en memoria todos los endpoints de §7 del spec con las formas de `@bodyenergy/shared`, incluidos los mismos códigos y mensajes de error que definen las Tasks 6 a 11 (por ejemplo, 404 `No encontramos ese DNI` y 409 `Ya existe una alumna con ese DNI`).
  - El estado se persiste en `localStorage['be_demo_db']`; si no existe, se crea con `createSeed(today)`. `resetDemo(): void` lo borra.
  - `createSeed(today: string): DemoDb`:
    - planes: `Mensual` $25.000 de 30 días, `Trimestral` $68.000 de 90 días, y `Pase libre` $32.000 de 30 días (inactivo);
    - 10 alumnas con nombres femeninos argentinos y `endDate` relativos a `today`: 4 al día, 3 por vencer (hoy, +1 y +3), 2 vencidas y 1 sin membresía. Una de ellas es `María José Gómez`, DNI `30123456`, plan Mensual, `endDate = today + 2`;
    - 8 pagos del mes, de los tres métodos y con un pendiente.
  - Fechas: helpers locales de la demo (`todayLocal()`, `addDays()`, cálculo del estado), con las mismas reglas que la Task 3: `endDate` inclusivo y "por vencer" en ≤ 3 días.
  - Comportamiento simulado:
    - `POST /auth/login` acepta cualquier email y contraseña y devuelve `{ token: 'demo' }`;
    - `POST /pagos/iniciar` aprueba el pago en el acto, renueva la membresía con `max(hoy, endDate) + duración` y devuelve `{ checkoutUrl: '/pago/exito' }`;
    - `POST /admin/telegram/prueba` devuelve `{ ok: true }`.
  - `api.ts`: si `import.meta.env.VITE_DEMO === '1'`, usa `demoFetch` cargado con `await import('../demo/handlers')`, para que el código de la demo no entre en el build normal. Si no, usa `fetch`.
  - `<DemoBanner />`: se renderiza en `App` solo en modo demo. Es una pastilla fija abajo a la izquierda (arriba de la navegación móvil) con `Modo demo · datos de ejemplo` y el botón `Reiniciar`, que llama a `resetDemo()` y recarga la página.
  - `.env.demo`: `VITE_DEMO=1`. Scripts nuevos: en el frontend, `"demo": "vite --mode demo"`; en la raíz, `"demo": "npm run demo -w frontend"`.

- [ ] **Step 1: Escribir los tests en `handlers.test.ts`.** Usan `localStorage` limpio y `today` fijo, inyectado o mockeado con `vi.setSystemTime(new Date('2027-01-10T12:00:00-03:00'))`:
  - `POST /public/membresia` con `{ documento: '30.123.456' }` da 200 y `{ firstName: 'María', planName: 'Mensual', price: 25000, endDate: '2027-01-12', estado: 'por_vencer' }`;
  - un DNI inexistente da 404 `{ error: 'No encontramos ese DNI' }`;
  - `POST /pagos/iniciar` para María da `checkoutUrl === '/pago/exito'`, y después la consulta da `endDate === '2027-02-11'`;
  - `GET /admin/resumen` da `alDia 4, porVencer 3, vencidas 2, sinMembresia 1`;
  - `POST /admin/alumnas` con el DNI de María da 409.
- [ ] **Step 2:** Correr `npm test -w frontend`. Lo esperado es FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Verificar.**
  - `npm test -w frontend` tiene que dar PASS;
  - `npm run build -w frontend` tiene que pasar, y `grep -r "be_demo_db" frontend/dist` no tiene que encontrar nada (la demo queda fuera del build normal);
  - con `npm run demo`, `http://localhost:5173/pagar` y el DNI `30123456` tienen que mostrar la tarjeta.
- [ ] **Step 5: Commit.** `git commit -m "Modo demo del frontend con API simulada"`.

### Task 15: Páginas públicas (`/pagar` y resultado)

**Files:**
- Modify: `frontend/src/pages/public/Pagar.tsx`, `frontend/src/pages/public/Resultado.tsx`
- Create: `frontend/src/pages/public/Pagar.test.tsx`

**Interfaces:**
- Consumes: `api`, `ApiError`, `redirectTo`, `formatARS`, `formatFecha`, `BrandHeader`, `EstadoBadge`, `Button`, `Input`, `Card`.

`/pagar` es mobile-first y sigue el sketch de §8.2 del spec:
- Arriba va `BrandHeader`, con `equipo.jpg` de fondo y un velo `bg-brand/85`.
- Debajo, el título `Pagá tu membresía`, el input con label `Tu DNI` (`inputMode="numeric"`) y el botón `Buscar`.

Mensajes de error:
- 404: `No encontramos ese DNI. Consultá en el gimnasio.`
- 400: `Revisá el DNI: tienen que ser 7 u 8 números.`
- 429: `Demasiados intentos. Esperá un minuto y probá de nuevo.`
- otros: `No pudimos conectarnos. Probá de nuevo.`

La tarjeta de resultado muestra:
- `¡Hola, {firstName}!`;
- `Plan {planName}`;
- `formatARS(price)`;
- `Vence el {formatFecha(endDate)}`, o `Todavía no tenés una membresía activa` si `endDate` es `null`;
- `EstadoBadge`;
- el botón `Pagar con Mercado Pago`, que llama a `POST /api/pagos/iniciar` con `{ documento }` y después a `redirectTo(checkoutUrl)`. Mientras espera, el botón queda deshabilitado con el texto `Conectando…`.

Si cambia el DNI, la tarjeta se oculta.

`Resultado` lleva la misma cabecera, con un título grande en `font-display`:
- `exito`: título `¡Listo! Ya recargaste tu energía 💪`; cuerpo `Tu membresía se actualiza en unos instantes.`
- `pendiente`: título `Pago pendiente`; cuerpo `Te avisamos cuando Mercado Pago lo acredite.`
- `error`: título `No se pudo completar el pago`; cuerpo `Podés intentarlo de nuevo.`

En los tres casos, un botón `Volver` lleva a `/pagar`.

- [ ] **Step 1: Escribir los tests en `Pagar.test.tsx`.** Con `fetch` mockeado, `vi.mock('../../lib/navigation')` y un `QueryClientProvider` nuevo por test:
  - buscar `30.123.456` muestra `¡Hola, María!`, `$25.000`, `Vence el 13/01/2027` y `Por vencer`;
  - el 404 muestra el mensaje de DNI no encontrado;
  - el clic en Pagar hace `fetch` a `/api/pagos/iniciar` con el body `{"documento":"30.123.456"}`, y `redirectTo` se llama con `'https://mp.test/x'`.
- [ ] **Step 2:** Correr el test. Lo esperado es FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** Correr el test. Lo esperado es PASS. Después, `npm run build -w frontend`.
- [ ] **Step 5: Commit.** `git commit -m "Página pública de pago con la identidad de Body Energy"`.

### Task 16: Panel: layout, login y resumen

**Files:**
- Modify: `frontend/src/App.tsx`, `frontend/src/pages/admin/AdminLayout.tsx`, `Login.tsx`, `Dashboard.tsx`, `frontend/src/components/AdminGuard.tsx` (pasa a `components/`, si no está ahí)
- Create: `frontend/src/pages/admin/Config.tsx` (vacío por ahora, con su ruta), `frontend/src/pages/admin/Dashboard.test.tsx`

**Comportamiento:**
- **Rutas:** se suma `/admin/config`. El resto queda como hoy.
- **`AdminLayout`:**
  - En el escritorio: `BrandHeader compact` arriba y una navegación lateral con Resumen, Alumnas, Planes, Pagos, QR, Configuración y Salir.
  - En el celular (`md:hidden`): una barra inferior fija con Resumen · Alumnas · Pagos · Más. "Más" abre un menú con Planes, QR, Configuración y Salir.
  - La ruta activa va en `text-brand`.
  - Salir hace `setToken(null)` y navega a `/admin/login`.
- **`Login`:** `BrandHeader` y debajo una tarjeta con el título `Panel del gimnasio`, los campos Email y Contraseña, y el botón `Entrar`. Si falla, muestra el mensaje de `ApiError`.
- **`Dashboard`:**
  - cuatro tarjetas (`Al día`, `Por vencer`, `Vencidas`, `Cobrado este mes`), en grilla de 2 columnas en el celular y 4 en el escritorio;
  - la lista "Vencen esta semana" con nombre, `formatFecha(endDate)`, `EstadoBadge` y el botón `Registrar pago`. El botón abre una confirmación con un select del método (`Efectivo` o `Transferencia`), llama a `usePagoManual` y muestra `Listo, vence el {fecha}`;
  - la lista "Últimos pagos".
  - Si `proximos` está vacío: `Nadie vence esta semana 🎉`.

- [ ] **Step 1: Escribir el test en `Dashboard.test.tsx`.** Con un `fetch` que devuelve un resumen fijo, se renderizan `Cobrado este mes` y `$25.000`, y el nombre de la alumna que está por vencer.
- [ ] **Step 2:** Correr el test. Lo esperado es FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** Correr el test. Lo esperado es PASS. Después, `npm run build -w frontend`.
- [ ] **Step 5: Commit.** `git commit -m "Panel: layout responsive, login y resumen"`.

### Task 17: Panel: alumnas

**Files:**
- Modify: `frontend/src/pages/admin/Alumnas.tsx`
- Create: `frontend/src/pages/admin/AlumnaForm.tsx`, `frontend/src/pages/admin/alumnaForm.ts`, `frontend/src/pages/admin/alumnaForm.test.ts`

**Interfaces:**
- Produces, en `alumnaForm.ts`:
  - `type AlumnaFormValues = { firstName; lastName; dni; email; phone; planId: string; endDate: string; isActive: boolean }`: todos strings, como vienen del form.
  - `toAlumnaInput(v: AlumnaFormValues): AlumnaInput`: aplica `trim`, convierte `''` en `null` en email, phone y endDate, y hace `Number(planId)`.
  - `fromAlumna(a: Alumna): AlumnaFormValues`.

**Comportamiento:**
- **Listado:**
  - buscador (que consulta con un debounce de 300 ms) y chips de filtro: Todas, Al día, Por vencer, Vencidas, Sin membresía;
  - cada fila muestra nombre y apellido, DNI, plan, `Vence {fecha}` y `EstadoBadge`. En el celular son tarjetas; en el escritorio, una tabla;
  - el botón `+ Nueva alumna`.
- **`AlumnaForm`:**
  - es un modal o una página con los campos Nombre, Apellido, DNI, Email (con la ayuda `Para recordarle cuando vence`), Teléfono, Plan (select de los planes activos) y Vence el (`type="date"`, con la ayuda `Completalo si ya tiene la cuota paga`);
  - al editar se suman el botón `Registrar pago` y el switch `Activa`, que si se desactiva pide confirmación: `¿Dar de baja a {nombre}? No se borra el historial`;
  - el 409 se muestra debajo del campo DNI.

- [ ] **Step 1: Escribir los tests en `alumnaForm.test.ts`:**
  - `toAlumnaInput({ ..., email: '  ', endDate: '', planId: '2' })` da `email === null`, `endDate === null` y `planId === 2`;
  - `toAlumnaInput` con `endDate: '2027-03-01'` lo mantiene;
  - `fromAlumna` con `email: null` da `email === ''`.
- [ ] **Step 2:** Correr el test. Lo esperado es FAIL.
- [ ] **Step 3: Implementar** `alumnaForm.ts`, `AlumnaForm.tsx` y `Alumnas.tsx`.
- [ ] **Step 4:** Correr el test. Lo esperado es PASS. Después, `npm run build -w frontend`.
- [ ] **Step 5: Commit.** `git commit -m "Panel: listado y formulario de alumnas"`.

### Task 18: Panel: planes, pagos, QR y configuración

**Files:**
- Modify: `frontend/src/pages/admin/Planes.tsx`, `Pagos.tsx`, `QR.tsx`, `Config.tsx`

**Comportamiento:**
- **Planes:** una lista con nombre, `formatARS(price)`, `{durationDays} días` y un badge `Inactivo` si corresponde. El formulario tiene Nombre, Precio (número entero), Duración en días (default 30) y Activo. Los errores de la API se muestran en el formulario.
- **Pagos:**
  - un selector de mes (`type="month"`, por defecto el mes actual) y un filtro de estado;
  - el total `Cobrado en {mes}: {formatARS(totalAprobado)}`;
  - cada fila muestra fecha, alumna, plan, monto, método (`Mercado Pago`, `Efectivo` o `Transferencia`) y estado, con color: aprobado en verde, pendiente en ámbar y rechazado, cancelado o devuelto en gris.
- **QR:**
  - en pantalla, un cartel listo para imprimir en A4: el logo, `ESCANEÁ Y PAGÁ TU CUOTA` en `font-display`, `QRCodeSVG` de `${window.location.origin}/pagar` en tamaño 320 con `level="M"`, la URL en texto y `Recargá tu energía 💪`;
  - el botón `Imprimir`;
  - con `@media print`, se ocultan la navegación y el botón, y el cartel se centra en la hoja (`@page { size: A4; margin: 15mm }`).
- **Configuración:**
  - el botón `Probar aviso de Telegram`. Si sale bien: `¡Listo! Revisá Telegram.` Si da 502: `No se pudo enviar. Revisá TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID en el servidor.`;
  - una guía en pasos para vincular el bot: crear el bot con @BotFather, escribirle `/start`, obtener el chat id y cargar las variables;
  - el texto `Para instalar el panel en el celular: abrí esta página en Chrome → menú ⋮ → "Agregar a pantalla principal"`.

- [ ] **Step 1: Implementar** las cuatro pantallas.
- [ ] **Step 2: Verificar.** `npm test -w frontend`, `npm run build -w frontend` y `npm run lint -w frontend` tienen que pasar.
- [ ] **Step 3: Prueba manual** con `npm run demo` (modo demo, Task 14b). Cuando exista el backend, repetirla con `npm run dev`, PGlite, las integraciones de consola y, en `backend/.env`, `ADMIN_EMAIL=dueno@local` y `ADMIN_PASSWORD=dev`. Entrar al panel y recorrer:
  1. crear el plan Mensual de $25.000;
  2. crear una alumna con "Vence el" dentro de 2 días;
  3. ver que aparece en el Resumen como "Por vencer";
  4. registrar un pago en efectivo;
  5. ver el pago en Pagos;
  6. abrir el QR y la vista de impresión;
  7. en `/pagar`, buscar el DNI y ver la tarjeta.

  Todo en el ancho de un celular (375 px) y en el de escritorio.
- [ ] **Step 4: Commit.** `git commit -m "Panel: planes, pagos, cartel QR y configuración"`.

### Task 19: Publicación, documentación y prueba de punta a punta

**Files:**
- Create: `Dockerfile`, `.dockerignore`, `README.md` (raíz)
- Modify: `CLAUDE.md` (raíz)

**Decisiones:**
- **Host:** Railway, plan Hobby, ~USD 5/mes. Detecta el `Dockerfile` solo y da un subdominio `*.up.railway.app` estable y personalizable.
- **`Dockerfile`:** multi-stage sobre `node:24-slim`.
  - Etapa `build`: `npm ci` y `npm run build`, y después `npm prune --omit=dev`.
  - Etapa final: copia `/app` y define `WORKDIR /app/backend`, `ENV NODE_ENV=production` y `CMD ["node", "dist/server.js"]`. Los valores por defecto de `staticDir` (`../frontend/dist`) y `migrationsDir` (`drizzle`) ya resuelven bien desde ahí.
  - `.dockerignore`: `node_modules`, `**/dist`, `backend/.data`, `.git` y `docs`.

- [ ] **Step 1: Escribir** el `Dockerfile` y el `.dockerignore`.
- [ ] **Step 2: Prueba local de producción sin Docker.** `npm run build` y después, en `backend/`, `NODE_ENV` sin definir y `node dist/server.js`. Verificar que:
  - `curl http://localhost:3000/api/health` devuelve `{"ok":true}`;
  - `http://localhost:3000/pagar` sirve la web;
  - `http://localhost:3000/admin/alumnas` (al recargar la página) sirve la web y no un 404.
- [ ] **Step 3: Escribir el `README.md` en español.** Es la guía de puesta en marcha para el dueño o quien lo instale:
  1. **Neon:** crear el proyecto y copiar `DATABASE_URL`.
  2. **Mercado Pago:** en *Tus integraciones*, crear la aplicación; copiar el Access Token (primero el de prueba y después el de producción); configurar **Webhooks** (no IPN) con el evento *Pagos* hacia `https://<subdominio>/api/webhooks/mercadopago`; y copiar la clave secreta en `MP_WEBHOOK_SECRET`.
  3. **Telegram:** crear el bot con @BotFather, que da `TELEGRAM_BOT_TOKEN`; mandarle `/start`; abrir `https://api.telegram.org/bot<token>/getUpdates` y copiar `chat.id` en `TELEGRAM_CHAT_ID`.
  4. **Gmail:** activar la verificación en 2 pasos; crear una contraseña de aplicación y ponerla en `SMTP_PASSWORD`; `SMTP_USER` y `EMAIL_FROM` van con la cuenta.
  5. **Railway:** crear el proyecto desde el repo; cargar todas las variables de `.env.example`, incluidas `ADMIN_EMAIL` y `ADMIN_PASSWORD`; en *Networking*, generar el dominio y **elegir el nombre definitivo antes de imprimir el QR**; poner `PUBLIC_URL` con esa URL.
  6. **Probar:** en Configuración, "Probar aviso de Telegram"; después hacer un pago con un usuario de prueba de Mercado Pago, y recién entonces cambiar a las credenciales de producción.
  7. **Carga inicial:** cargar los planes y las alumnas con "Vence el"; imprimir el QR.

  Además, una sección de desarrollo con `npm install`, `npm run dev`, `npm test` y `npm run db:generate -w backend` después de cambiar `schema.ts`.
- [ ] **Step 4: Completar el `CLAUDE.md` raíz** con la arquitectura (resumen del mapa de archivos), las reglas que no salen del código (fechas como string, `endDate` inclusivo, webhook idempotente, contrato en `shared/`, integraciones por interfaz y fakes en `backend/test/fakes.ts`) y los comandos.
- [ ] **Step 5: Verificación final.** Desde la raíz, `npm run lint`, `npm test` y `npm run build`: los tres tienen que quedar limpios.
- [ ] **Step 6: Commit.** `git commit -m "Publicación en Railway y guía de puesta en marcha"`.
