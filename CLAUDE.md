# CLAUDE.md

Guía para Claude Code en este repositorio.

## Qué es

Body Energy es un gimnasio chico exclusivo para mujeres (entrenamiento personalizado, un profesor y una instructora; ~50–200 alumnas). Este sistema automatiza los cobros: las alumnas pagan la membresía con Mercado Pago desde el celular (link o QR), el aviso de cada pago al dueño por ahora solo se registra en el log (pospuesto por decisión del usuario, 2026-12-29; otro canal puede venir después), las alumnas reciben recordatorios de vencimiento por email, y el dueño administra todo desde un panel.

## Fuente de verdad

- Spec: `docs/superpowers/specs/2026-12-24-bodyenergy-web-design.md`
- Plan: `docs/superpowers/plans/2026-12-24-bodyenergy-web.md`

## Estructura (npm workspaces)

- `shared/`: contrato Zod (esquemas + tipos inferidos). El contrato vive acá y no se duplica en otro lado.
- `backend/`: Fastify + Drizzle; sirve también el build de React (se crea en la Task 3).
- `frontend/`: React + Vite + Tailwind.

## Comandos

- `npm run dev`
- `npm run build`
- `npm run test`
- `npm run lint`

## Convenciones

- El código, los comentarios, los commits y la conversación van en español.
- Los identificadores: inglés para entidades y campos, español para rutas de la API y valores de enum.

## Arquitectura

- `shared/src/contract.ts`: esquemas Zod y tipos de requests/responses.
- `backend/src/`: `config.ts` (loadConfig), `app.ts` (`buildApp(deps)`), `server.ts` (arranque real y apagado ordenado), `domain/` (funciones puras de fechas, renovación y DNI), `db/` (schema Drizzle y cliente), `integrations/` (Mercado Pago, aviso al dueño por log, email), `services/`, `routes/` (auth, public, webhooks, admin), `jobs/` (recordatorios, pendiente).
- `backend/drizzle/`: migraciones generadas (`npm run db:generate -w backend`).
- `frontend/src/`: `lib/` (api, format, queries), `components/`, `pages/public/` (pagar, resultado), `pages/admin/` (panel), `demo/` (modo demo sin backend).
- Producción: un solo servicio en Railway Hobby (`Dockerfile` + `railway.json`) con Postgres; el backend sirve `frontend/dist`.

## Reglas que no salen del código

- Las fechas de calendario son strings `YYYY-MM-DD` en la zona del gimnasio; nunca `new Date('YYYY-MM-DD')`.
- `endDate` es el último día válido, **inclusive**. Renovación: `max(hoy, endDate actual) + durationDays`.
- El webhook de Mercado Pago es idempotente: no se confía en el payload, se valida `x-signature` y se consulta el pago; repetido o fuera de orden renueva una sola vez.
- El contrato vive solo en `shared/`; no se duplica en backend ni frontend.
- Las integraciones entran por interfaz; los tests usan los fakes de `backend/test/fakes.ts`.
- Modo demo (`npm run demo`, `frontend/.env.demo`): el frontend corre con datos falsos; el build de producción no es demo.
- Railway Hobby bloquea el SMTP saliente: los recordatorios irán por Resend sobre HTTPS (Task 12, pendiente).
- `backend/.env` está en `.gitignore`: nunca se commitea ni se imprime.
- `ensureAdmin` no pisa la contraseña del administrador existente.
- El aviso al dueño pasa por la interfaz `OwnerNotifier` (hoy solo loguea); el webhook la llama después del commit y sus fallos no se propagan. Un canal nuevo es otra implementación, sin tocar la lógica de pagos.
