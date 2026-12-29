# Body Energy: cobros de membresías

Sistema de cobros para Body Energy, un gimnasio chico exclusivo para mujeres. Las alumnas pagan su membresía con Mercado Pago desde el celular (link o QR), el dueño recibe un aviso por Telegram con cada pago, las alumnas reciben recordatorios de vencimiento por email y el dueño administra todo desde un panel (`/admin`).

Es un monorepo con npm workspaces: `shared/` (contrato Zod), `backend/` (Fastify + Drizzle, sirve también la web) y `frontend/` (React + Vite + Tailwind). En producción es **un solo servicio** (API + web) más una base PostgreSQL.

## Desarrollo local

Requiere Node 24 o superior.

```bash
npm install
npm run dev      # API en :3000 y web en :5173 (la web hace proxy de /api)
npm run demo     # solo el frontend con datos de mentira, sin backend
npm test         # tests de shared, frontend y backend
npm run lint
npm run build
npm run db:generate -w backend   # después de cambiar backend/src/db/schema.ts
```

Para el backend, copiá `backend/.env.example` a `backend/.env` (está en `.gitignore`) y completá lo que necesites. Sin `DATABASE_URL` usa PGlite (Postgres embebido, en `backend/.data`), así que no hace falta instalar nada.

## Publicación en Railway (plan Hobby, ~USD 5/mes)

El repo trae un `Dockerfile` y un `railway.json` (healthcheck en `/api/health`, reinicio ante fallas). Railway los detecta solo.

1. **Preparar el repo:** subir el código a GitHub (`moisesvilca/bodyenergy`).
2. **Crear el proyecto:** en Railway, *New Project → Deploy from GitHub repo* y elegir el repo. **No hagas el primer deploy todavía**: primero cargá las variables (paso 4).
3. **Base de datos:** *+ New → Database → PostgreSQL* en el mismo proyecto (recomendado: una sola cuenta y red privada). Las migraciones se aplican solas al arrancar.
   - Alternativa: [Neon](https://neon.tech) (plan gratis). Crear el proyecto y copiar su cadena de conexión en `DATABASE_URL`.
4. **Variables** del servicio (pestaña *Variables*). Cargá **todas antes del primer deploy**; en particular `ADMIN_PASSWORD`, porque `ensureAdmin` crea el administrador solo si no existe y **nunca pisa** la contraseña después.

   | Variable | Producción | Notas |
   |---|---|---|
   | `NODE_ENV` | — | El `Dockerfile` ya lo fija en `production`. |
   | `PORT` | — | Lo inyecta Railway. No la definas. |
   | `PUBLIC_URL` | **Sí** | URL pública sin barra final. Se completa después de generar el dominio (paso 5). |
   | `JWT_SECRET` | **Sí** | Aleatorio, **mínimo 32 caracteres**. |
   | `TRUST_PROXY` | Recomendada | `1` (Railway pone un proxy delante). |
   | `TZ_GIMNASIO` | No | Por defecto `America/Argentina/Cordoba`. |
   | `REMINDER_HOUR` | No | Hora (0-23) de los recordatorios; por defecto 9. |
   | `DATABASE_URL` | **Sí** | Con Postgres de Railway: `${{Postgres.DATABASE_URL}}` (red privada). |
   | `PGLITE_DIR` | No | Solo desarrollo. |
   | `MIGRATIONS_DIR` | No | Por defecto `drizzle`. |
   | `STATIC_DIR` | No | Por defecto `../frontend/dist`. |
   | `MP_ACCESS_TOKEN` | **Sí** | Access Token de Mercado Pago. |
   | `MP_WEBHOOK_SECRET` | **Sí** | Clave secreta de Webhooks (valida `x-signature`). |
   | `TELEGRAM_BOT_TOKEN` | Opcional (muy recomendada) | Token del bot. Sin esta variable y `TELEGRAM_CHAT_ID`, el dueño **no recibe avisos de pago** (solo quedan en los logs). |
   | `TELEGRAM_CHAT_ID` | Opcional (muy recomendada) | ID del chat del dueño. |
   | `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | No | **No sirven en Railway Hobby**, que bloquea el SMTP saliente (puertos 25/465/587). |
   | `ADMIN_EMAIL` | **Sí** | Email del administrador del panel. |
   | `ADMIN_PASSWORD` | **Sí** | Contraseña fuerte; definila **antes del primer deploy**. |

   > **Recordatorios por email:** como Railway Hobby bloquea el SMTP, los recordatorios van a enviarse con **Resend por HTTPS** (Task 12, pendiente de implementar). Hasta entonces los emails solo se registran en el log.

5. **Dominio:** en el servicio, *Settings → Networking → Generate Domain* (da algo como `bodyenergy.up.railway.app`). Ponelo en `PUBLIC_URL` y redeployá. **Elegí el nombre definitivo antes de imprimir el QR.**
6. **Deploy:** Railway construye con el `Dockerfile` y espera que `/api/health` responda.

### Dominio propio

1. En *Settings → Networking → Custom Domain* agregá el dominio (Hobby permite 2 por servicio).
2. Railway te da un registro **CNAME** y un **TXT** de verificación: cargalos en el DNS del dominio.
3. Para dominios raíz (`ejemplo.com.ar`) conviene usar **Cloudflare** como DNS (soporta CNAME en la raíz).
4. La propagación puede tardar hasta 72 horas.
5. Cuando funcione, actualizá `PUBLIC_URL`, el webhook de Mercado Pago y recién ahí imprimí el QR.

## Mercado Pago

1. En *Tus integraciones* creá la aplicación. Usá primero las **credenciales de prueba** y recién al final las de **producción**.
2. Copiá el **Access Token** en `MP_ACCESS_TOKEN`.
3. En *Webhooks* (no IPN) configurá el evento **Pagos** hacia `https://<dominio>/api/webhooks/mercadopago`.
4. Copiá la **clave secreta** del webhook en `MP_WEBHOOK_SECRET`.

## Telegram

1. Con [@BotFather](https://t.me/BotFather) creá el bot (`/newbot`); te da `TELEGRAM_BOT_TOKEN`.
2. Mandale `/start` al bot desde la cuenta del dueño.
3. Abrí `https://api.telegram.org/bot<token>/getUpdates` y copiá `message.chat.id` en `TELEGRAM_CHAT_ID`.
4. En el panel, *Configuración → Probar aviso de Telegram*.

## Probar un pago

Con las credenciales de **prueba**, usá un comprador de prueba de Mercado Pago (se crea en *Cuentas de prueba*) y esta tarjeta:

- Mastercard `5031 7557 3453 0604`, CVV `123`, vencimiento `11/30`
- Titular: `APRO`, DNI `12345678`

Verificá que el pago figure como aprobado, que la membresía se renueve y que llegue el Telegram.

## Puesta en marcha (checklist)

- [ ] Credenciales de **producción** de Mercado Pago cargadas (`MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`) y webhook apuntando al dominio final.
- [ ] Planes cargados.
- [ ] Alumnas cargadas con su "Vence el".
- [ ] "Probar aviso de Telegram" funciona.
- [ ] **Recién con el dominio definitivo**, imprimir el QR desde `/admin/qr`.

## Backups

Hacé copias periódicas de la base con `pg_dump`, por ejemplo:

```bash
pg_dump "$DATABASE_URL" --format=custom --file=bodyenergy-$(date +%F).dump
```

(usá la URL pública/externa de la base, no la de la red privada). Guardá los archivos fuera de Railway.
