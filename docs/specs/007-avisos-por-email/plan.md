# 007 · Plan técnico

Spec: [spec.md](spec.md)

## Enfoque

Cada aviso pendiente o enviado de un turno se registra en una tabla `AppointmentNotification` con clave única
`(appointmentId, kind)` (`CONFIRMADO`, `CANCELADO_LOCAL`, `RECHAZADO`, `EXPIRADO`, `RECORDATORIO`,
`CANCELADO_CLIENTE`). La base garantiza que un mismo aviso no salga dos veces: antes de llamar a Resend, el proceso lo
toma con un `UPDATE` atómico (`status: "PENDIENTE" -> "ENVIANDO"`), vuelve a comprobar el estado real del turno y solo
después envía.

- **Avisos de cambios:** se anotan en la misma transacción en que cambia el turno (`adminConfirm`, `adminReject`,
  `adminCancel`, `cancelByClient`) y se intentan mandar enseguida en segundo plano (`after` en las rutas de Next; directo
  en los tests), sin propagar errores ni deshacer el cambio (3.10).
- **Recordatorios:** al confirmar un turno web antes de su momento de recordatorio (28 horas antes, adelantado a las 21
  anteriores si cae entre las 21 y las 9 en hora de Argentina), se anota un `RECORDATORIO` con `sendAfter`. Si se
  confirma después de ese momento, no se crea. Al cancelar el turno, los avisos pendientes anteriores (`CONFIRMADO`,
  `RECORDATORIO`) se descartan para que solo salga el estado actual.
- **Vencimientos y reintentos:** `releaseExpired()` anota `EXPIRADO` para los turnos web donde el cliente había tocado
  "Ya envié el mensaje" y todavía no pasaron su hora. La tarea programada (`GET /api/cron/avisos`, una vez por hora de 9
  a 21 vía Vercel Schedules) valida `CRON_SECRET`, corta sin tocar la base si el email no está configurado en producción,
  corre `releaseExpired()`, adopta recordatorios de turnos confirmados previos al despliegue cuyo momento recién llegó y
  procesa los avisos pendientes (recordatorios, vencimientos y reintentos).
- **Tope diario compartido:** avisos y códigos comparten el contador `"otp:global"` en `RateLimit`. Los avisos frenan
  en 70 por día (reservando 30 para códigos sobre el tope de 100 de Resend) y quedan pendientes para la próxima corrida.

**Descartado:**

- Programar cada recordatorio en Resend al confirmar: si falla la cancelación en Resend, le llega un recordatorio a un
  turno cancelado.
- Un cron de `crons` horario en `vercel.json`: en el plan gratis de Vercel los `crons` viejos rechazan frecuencias
  menores a un día; Vercel `schedules` permite correr cada hora en el plan gratis.

## Cambios por capa

| Capa | Archivo | Cambio |
| --- | --- | --- |
| Base | `prisma/schema.prisma` + `prisma/migrations/20261227000000_avisos_por_email/migration.sql` | Tabla `AppointmentNotification` con `@@unique([appointmentId, kind])` y backfill de `RECORDATORIO` para turnos web confirmados futuros cuyo momento todavía no pasó |
| Lógica | `src/lib/email.ts`, `src/lib/otp.ts` | Cuota diaria compartida (`otp:global`, 100 para códigos, 70 para avisos) |
| Lógica | `src/lib/notifications.ts` (nuevo) | Cálculo de `reminderAt`, armado de emails por rubro, encolado, envío atómico idempotente, destinatarios del local, verificación `isAuthorizedCron` y `runScheduledNotifications` |
| Lógica | `src/lib/booking.ts` | Anotar avisos en `adminConfirm`, `adminReject`, `adminCancel`, `cancelByClient` y `releaseExpired`, y disparar entrega diferida (`defer`) sin fallar si Resend cae |
| API | `src/app/api/cron/avisos/route.ts` (nuevo) | `GET` protegido con `CRON_SECRET` que delega en `runScheduledNotifications` |
| API | `src/app/api/panel/turnos/[id]/route.ts`, `src/app/api/cuenta/turnos/[token]/cancel/route.ts` | Pasar `after` de `next/server` para mandar el aviso después de responder |
| Config | `vercel.json`, `.env.example` | Schedule horario de 9 a 21 en hora de Argentina y variable `CRON_SECRET` |
| UI | `src/components/staff-email.tsx`, `src/app/(sistema)/privacidad/page.tsx` | Aclarar que el email del panel también avisa cancelaciones; sumar avisos en la política de privacidad (borrador) |
| Tests | `tests/avisos-por-email.test.ts` (nuevo), `tests/fixtures.ts` | Cobertura completa de `CA-1` a `CA-23` y limpieza de `AppointmentNotification` en `resetDb` |

## Datos y migración

Migración nueva `20261227000000_avisos_por_email`:

- Crea la tabla `"AppointmentNotification"` con clave foránea a `"Appointment"` (`ON DELETE CASCADE`), clave única
  `("appointmentId", "kind")` e índice `("status", "sendAfter")`.
- No genera avisos de cambios pasados para los turnos existentes. Para los turnos `"WEB"` ya `"CONFIRMADO"` cuyo momento
  de recordatorio en hora de Argentina todavía no pasó, inserta su fila `"RECORDATORIO"` pendiente (CA-22).

## Seguridad y aislamiento

- `CANCELADO_CLIENTE` busca primero al `StaffUser` activo del `barberId` y `tenantId` del turno; si no tiene email,
  solo a `ADMIN` activos del mismo `tenantId` (3.1). Nunca incluye el email del cliente (003 CA-7).
- `GET /api/cron/avisos` compara `Authorization: Bearer <CRON_SECRET>` en tiempo constante (`timingSafeEqual`). Sin
  `CRON_SECRET` configurado, rechaza todo con 401 (CA-19).
- En producción sin Resend configurado (`!canSendEmail()`), la tarea programada retorna sin tocar la base ni marcar
  envíos, protegiendo la base compartida con copias de prueba (CA-20).
- Tope diario compartido en `"otp:global"`: los avisos paran en 70 para reservar 30 emails diarios a códigos (CA-18).

## Riesgos

- **Vercel Schedules (beta):** si cambia su límite en el plan gratis, el plan B documentado en la spec es bajar la
  frecuencia a una corrida diaria con `crons`; como `reminderAt` y el texto de menos de 24 h ya contemplan demoras
  (CA-10, CA-17), el código no cambia.
- **Variable `CRON_SECRET` en Vercel:** hay que cargarla en las variables de entorno de producción de Vercel para que
  el schedule se autentique (sin ella, la ruta responde 401 de forma segura).
