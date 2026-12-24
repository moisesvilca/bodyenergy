# CLAUDE.md

Guía para Claude Code en este repositorio.

## Qué es

Body Energy es un gimnasio chico exclusivo para mujeres (entrenamiento personalizado, un profesor y una instructora; ~50–200 alumnas). Este sistema automatiza los cobros: las alumnas pagan la membresía con Mercado Pago desde el celular (link o QR), el dueño recibe un aviso por Telegram con cada pago, las alumnas reciben recordatorios de vencimiento por email, y el dueño administra todo desde un panel.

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

_Se completa en la Task 19._
