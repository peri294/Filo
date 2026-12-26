# 004 · Plan técnico

Spec: [spec.md](spec.md)

## Enfoque

Un turno cargado por el local es un `Appointment` más, sin cuenta de cliente. Así la agenda, la asistencia, la
cancelación, los `SlotLock` y las métricas lo toman sin duplicar nada. Un campo `origin` dice de dónde vino.

La carga va en una función propia, `createShopAppointment`, en lugar de sumar excepciones a `createAppointment`: la de la
web conserva todos sus límites intactos. Las dos comparten el cálculo de horarios (`slotsByBarber`), que pasa a recibir
desde qué momento se ofrecen: en la web, ahora más la anticipación mínima; en el panel, el comienzo del día.

**Descartado:**

- Sumarle nombre y servicio al bloqueo: habría que rehacer asistencia y métricas para otra tabla.
- Crear una cuenta de cliente "fantasma" por turno: `Client` exige email verificado, clave y términos aceptados.
- Un solo cliente genérico por local: chocaría con `ClientHold` y rompería la cuenta de clientes.
- Deducir el origen de `clientId` vacío: si algún día se pueden borrar cuentas (5.4), sus turnos parecerían cargados a mano.

## Cambios por capa

| Capa | Archivo | Cambio |
| --- | --- | --- |
| Base | `prisma/schema.prisma` + migración nueva | Ver "Datos y migración" |
| Lógica | `src/lib/booking.ts` | `getShopAvailability` y `createShopAppointment(staff, tenant, input)`; `slotsByBarber` recibe desde cuándo ofrecer horarios |
| Lógica | `src/lib/format.ts` | `clientWhatsapp(turno)`: link con el mensaje según el origen, o `null` sin celular (hoy está en la página del panel) |
| Lógica | `src/lib/metrics.ts` | Personas por cuenta o por celular, y cuántos turnos quedaron sin celular |
| API | `src/app/api/panel/turnos/route.ts` (nueva, `POST`) y `src/app/api/panel/horarios/route.ts` (nueva, `GET`) | `handleStaff`; validan con Zod y delegan |
| UI | `src/components/shop-appointment-form.tsx` (nuevo) | Formulario en una pantalla; pide los horarios al elegir servicio o profesional |
| UI | `src/app/(sistema)/panel/page.tsx` | Formulario debajo de la agenda del día y arriba de "Bloquear horario"; marca "Cargado por el local"; WhatsApp solo si hay celular; "Cancelar" en los ya empezados sin asistencia |
| UI | `src/app/(sistema)/panel/metricas/page.tsx` | Aclaración de los turnos sin celular |
| UI | `src/app/[slug]/turno/[token]/page.tsx` | Un turno sin cuenta no tiene dueño que lo gestione |
| UI | `src/app/(sistema)/privacidad/page.tsx` | El local también puede cargar nombre y celular (sigue siendo borrador) |
| Tests | `tests/booking.test.ts`, `tests/format.test.ts`, `tests/fixtures.ts` | Casos de la spec y helper `loadByShop` |
| Docs | `AGENTS.md`, `README.md` | La función nueva y la regla 3.9 |

## Datos y migración

Una migración nueva sobre `Appointment`, que no toca ninguna fila de turnos más que para completar el campo nuevo:

- `origin` (`"WEB"` | `"LOCAL"`), obligatorio, `"WEB"` por defecto: los turnos que ya existen quedan como de la web.
- `clientId`, `clientPhone` y `clientIp` pasan a ser opcionales. En los de la web se siguen completando siempre.
- Una restricción `CHECK` exige que un turno `WEB` tenga los tres datos, para que la base no acepte uno de la web a medias.

Las reservas dobles las sigue impidiendo la clave de `SlotLock` (3.2). No se crea `ClientHold`.

Mientras Vercel compila, el código viejo corre unos minutos con la base nueva sin problemas: todavía no hay turnos `LOCAL`.
Volver a una versión anterior después de cargar turnos a mano sí podría fallar en la agenda, que espera un celular.

## Seguridad y aislamiento

- El local sale de la sesión, nunca del pedido. El profesional se busca entre los activos del local y con `canManage`; el
  servicio, por `tenantId`. Lo ajeno responde 404 (3.1), también al pedir horarios.
- Las rutas usan `handleStaff`: exigen sesión, mismo sitio y local activo. No hace falta tope por IP (3.9).
- No se busca el celular entre las cuentas, así que nada puede revelar si existe (4.7).
- No se guarda la IP del local ni quién cargó el turno.

## Métricas

- Persona: en la web, la cuenta, como hoy; en los cargados por el local, el celular. Un celular que ya aparece en un turno
  de la web del período no suma otra persona.
- Recurrente: tuvo un turno no cancelado en el local antes del período, por cuenta o por celular cargado a mano.
- Si dos cuentas comparten celular, siguen siendo dos personas, como hoy.

## Riesgos

- **Romper la reserva web.** Se toca el cálculo de horarios que usan las dos. Los tests actuales de disponibilidad,
  anticipación mínima y simultáneas quedan sin cambios (7.4).
- **Versión de prueba del PR.** Usa la base de producción y no aplica migraciones: hasta mergear, su panel falla porque
  falta el campo nuevo. El recorrido se hace en local, con un Postgres descartable.
- **Celular mal escrito.** El mensaje iría a otra persona. El local ve el número en la agenda y puede cancelar y recargar.
