<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Turnos online para locales de belleza (SaaS multi-local)

Plataforma de turnos para barberías, peluquerías y centros de estética (Argentina). Cada local tiene su página en
`/<slug>`, su panel y profesionales con agenda propia. Los clientes tienen una sola cuenta para todos los locales.
En esta guía y en el código, "barbería" y `Tenant` son cualquier local, y "barbero" y `Barber`, cualquier profesional
(constitución 1.3).

## Puesta en marcha (local o en la nube)

```bash
cp .env.example .env          # .env no se commitea; completar SUPERADMIN_PHONE y SUPERADMIN_PASSWORD
npm install                   # corre prisma generate en el postinstall
npx prisma migrate deploy     # (migrate reset pide confirmación escrita del usuario cuando lo corre una IA)
npx prisma db seed            # superadmin + barbería "demo" con 2 barberos (claves de demo en prisma/seed.ts)
npm run dev                   # http://localhost:3000 · /demo · /panel · /cuenta
```

Sin RESEND_API_KEY y EMAIL_FROM, fuera de producción los códigos por email se escriben en la consola del servidor.

Chequeos antes de dar algo por terminado: `npm run check` (= `format:check` + `typecheck` + `lint` + `specs` + `test` + `build`).
Antes de commitear, `npm run format` deja el código con el formato de Prettier. Node 24 (`.nvmrc`; npm falla con otra versión).
Los tests (Vitest, en `tests/`) usan `TEST_DATABASE_URL` (en local, la rama `test` de Neon; en el CI, un Postgres del
workflow), que se vacía y se recrea con las migraciones en cada corrida. Se niegan a correr si apunta a la base de
desarrollo o de producción. Con Neon tardan unos 2 minutos por la latencia.

Producción: Vercel despliega `main` con `npm run vercel-build` (`vercel.json`), que en producción aplica las
migraciones y da de alta el superadmin antes de compilar. Las funciones corren en São Paulo (`gru1`), al lado de la base:
cada consulta es una ida y vuelta por la red.

## Forma de trabajo: SDD + TDD

Detalle en [`docs/flujo-de-trabajo.md`](docs/flujo-de-trabajo.md). Resumen:

- **Comportamiento nuevo = spec primero.** `docs/specs/NNN-nombre/{spec,plan,tareas}.md` (plantilla en
  `docs/specs/_plantilla/`). Sin spec `Aprobada` y sin preguntas abiertas no se escribe código.
- **Cada tarea con TDD:** test que falla por la razón correcta → mínimo código → refactor. Los bugs también:
  primero el test que los reproduce.
- **Trazabilidad:** cada criterio `CA-n` de la spec de la spec `NNN` tiene un test con `[NNN-CA-n]` en el nombre.
- Procesos (iguales para cualquier agente): `docs/procesos/{spec,planear,tdd,cerrar}.md`.
- No hace falta spec para textos, estilos, refactors o dependencias, pero sí `npm run check`.
- Una spec que choque con [`docs/constitucion.md`](docs/constitucion.md) no se aprueba sin enmendarla antes (art. 9).

## Protocolo para cualquier agente (Claude, Gemini, Grok, Codex…)

Este archivo es la **guía única** del proyecto. `CLAUDE.md` y `GEMINI.md` solo apuntan acá: si algo cambia, se
cambia en este archivo.

**Al empezar cada sesión:**
1. Leer **`docs/constitucion.md` completa**. Manda sobre todo lo demás: constitución > spec > plan > código.
2. Leer `docs/flujo-de-trabajo.md`.
3. Si la tarea es de una spec, leer su carpeta `docs/specs/NNN-*/`, incluida la **bitácora** de `tareas.md`: ahí
   está lo que dejó la sesión anterior, que puede haber sido de otro agente.

**Mientras trabaja:**
- Seguir el proceso que corresponda, al pie de la letra:

  | Pedido del dueño | Proceso |
  | --- | --- |
  | Funcionalidad o cambio de comportamiento nuevo | `docs/procesos/spec.md` |
  | Planear una spec aprobada | `docs/procesos/planear.md` |
  | Implementar una tarea o arreglar un bug | `docs/procesos/tdd.md` |
  | Cerrar una spec | `docs/procesos/cerrar.md` |

- **Todo lo decidido queda escrito en el repo** (spec, plan, tareas, bitácora), nunca solo en el chat: la próxima
  sesión puede ser de otro agente y no ve esta conversación.
- Frenar y esperar al dueño en los puntos que marcan los procesos (spec, plan, cierre) y ante cualquier choque con la
  constitución. Solo el dueño la enmienda.
- Commitear y pushear a la rama de trabajo no necesita permiso. Abrir un PR, mergear y `push --force`, sí: solo cuando
  el dueño lo pide. Todo cambio entra a `main` por PR.
- **Nunca saltear los controles:** nada de `git commit --no-verify` ni de desactivar el hook o el CI. Si un control
  falla, se arregla la causa.

**Al terminar la sesión:** anotar una línea en la bitácora de `tareas.md` (fecha, agente, qué se hizo, qué sigue) y
dejar `npm run check` en verde o explicar por qué no.

## Stack

- Next.js 16 (App Router, `params`/`searchParams`/`cookies()` son async). Leer `node_modules/next/dist/docs/` ante dudas.
- Prisma 7 con **PostgreSQL** en todos los entornos (constitución 5.2): Neon, proyecto "Filo" en São Paulo, con las
  ramas `production`, `dev` y `test`. Adapter `@prisma/adapter-pg`. Las migraciones usan `DATABASE_URL_UNPOOLED` si
  existe (`prisma/entorno.ts`). Cliente generado en `src/generated/prisma` (no se commitea).
- Tailwind v4: tokens de color y utilidades (`card`, `btn-primary`, `input`, etc.) en `src/app/globals.css`.

## Roles y rutas

- **Cliente** (`Client`): cuenta global con email verificado por código; el celular es de contacto y puede repetirse. `/cuenta` (mis turnos), `/cuenta/ingresar`,
  `/cuenta/registro`, `/cuenta/recuperar`. Los horarios se ven sin cuenta;
  reservar exige sesión.
- **Barbería** (`Tenant`): páginas públicas en `src/app/[slug]/` (inicio, `reservar`, `turno/[token]`).
- **Personal** (`StaffUser`, rol `SUPERADMIN` | `ADMIN` | `BARBER`): `/panel` (agenda, `configuracion` solo admin,
  `metricas`, `recuperar`) y `/superadmin`. El admin puede ser también barbero (`barberId`).
  Entran con celular y clave; el email, que cada uno carga en el panel, sirve para recuperar la clave y para
  enterarse cuando un cliente cancela.
- Páginas de la plataforma en `src/app/(sistema)/`; API en `src/app/api/{[slug],cuenta,panel,superadmin}`.

## Dónde está cada cosa

- `src/lib/tenant.ts`: **único lugar** que resuelve la barbería (`findTenantBySlug`, `requireActiveTenant`, slugs reservados).
  Para subdominios o dominios propios, traducir host → slug acá (vía `proxy.ts`).
- `src/lib/booking.ts`: reservas, disponibilidad por barbero, vencimientos, cancelaciones, agenda y permisos (`canManage`).
  `createAppointment` es la reserva de la web; `createShopAppointment`, el turno que carga el local (`origin: "LOCAL"`, sin
  cuenta de cliente y fuera de los límites de la web, constitución 3.9).
- `src/lib/selection.ts`: lo elegido en la reserva viaja en la dirección mientras la persona crea la cuenta o ingresa;
  al volver lo revisa `restoreSelection` (en `booking.ts`).
- `src/lib/auth.ts`: sesiones (tabla `Session`, cookies separadas STAFF/CLIENT), login, registro, recuperación, `requireStaff`.
- `src/lib/otp.ts` + `src/lib/email.ts`: códigos por email (Resend) con límites contra el abuso y tope diario compartido
  (`otp:global`: 100 en total, reservando 30 para códigos).
- `src/lib/notifications.ts`: avisos y recordatorios por email sobre turnos propios (tabla `AppointmentNotification`,
  ventana de 28 h sin madrugadas, idempotencia atómica) y tarea programada `/api/cron/avisos` (`CRON_SECRET`, Vercel
  Schedules en `vercel.json`).
- `src/lib/admin-config.ts`: configuración del local, servicios y barberos. `src/lib/metrics.ts`: métricas.
- `src/lib/superadmin.ts`: alta y suspensión de barberías.
- `src/lib/rubros.ts`: rubros y sus palabras (`palabras(tenant.rubro)`). Ningún texto en pantalla nombra "barbería" o
  "barbero" escrito fijo: lo controla `tests/rubros.test.ts`. Las páginas de la plataforma dicen "local" y "profesional".
- `src/lib/schedule.ts`: horario por día, con una o dos franjas (JSON `weeklyHours`); `src/lib/time.ts`: hora de Argentina; `src/lib/format.ts`: celulares y precios.
- `src/lib/http.ts`: `handle`, `handleSameSite`, `handleStaff(request, roles, fn)`, `handleClient`, `clientIp`.

## Constitución (reglas que no hay que romper)

Las reglas de negocio, seguridad, datos y proceso están en [`docs/constitucion.md`](docs/constitucion.md).
**Leerla entera antes de cualquier tarea.** Manda sobre cualquier spec o plan y solo el dueño la enmienda.
