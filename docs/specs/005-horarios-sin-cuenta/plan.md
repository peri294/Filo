# 005 · Plan técnico

Spec: [spec.md](spec.md)

## Enfoque

El servidor ya permite consultar horarios sin sesión: el ingreso lo exige solo la página `/<slug>/reservar`. Se quita esa
redirección y el asistente funciona sin cliente; en el último paso ofrece crear la cuenta o ingresar.

Lo elegido viaja en la dirección de la reserva
(`/<slug>/reservar?servicio=1&profesional=any&dia=2027-01-04&hora=15:00`), dentro del `volver` que ingreso, registro y
recuperación ya se pasan entre sí. Al volver, el servidor revisa cada dato contra el local y los horarios del momento, y
el asistente arranca con lo que sigue siendo válido.

**Descartado:**

- Guardarlo en el navegador (`sessionStorage`): se pierde si el celular abre otra pestaña y el servidor no puede revisarlo
  antes de mostrar la página.
- Guardarlo en la base: guardaría datos de quien solo mira (5.4) y habría que limpiarlos.
- Reservar solo al volver: la persona no vería su nombre ni su celular antes de confirmar (CA-7).

## Cambios por capa

| Capa | Archivo | Cambio |
| --- | --- | --- |
| Lógica | `src/lib/selection.ts` (nuevo) | Arma la dirección con lo elegido y la del ingreso o registro. Sin acceso a la base: la usa también el asistente |
| Lógica | `src/lib/booking.ts` | `restoreSelection(tenant, params)`: revisa lo elegido y dice qué se perdió |
| Lógica | `src/lib/return-to.ts` | Rechaza también direcciones que el navegador interpreta como otro sitio (por ejemplo, con un tabulador) |
| UI | `src/app/[slug]/reservar/page.tsx` | Sin redirección; restaura lo elegido |
| UI | `src/components/booking-wizard.tsx` | Cliente opcional, estado inicial, avisos y botones de cuenta |
| Tests | `tests/horarios-sin-cuenta.test.ts` (nuevo) | Casos de la spec, con las páginas y rutas reales |

La API y la base no cambian: no hay migración.

## Seguridad y aislamiento

- Servicio y profesional se buscan entre los activos del local de la página; lo ajeno se trata como inexistente (3.1).
- Crear el turno sigue detrás de `handleClient` (401 sin sesión), con todos sus límites.
- La consulta de horarios ya era pública y devuelve solo hora y si está libre.
- `volver` acepta solo rutas propias.

## Riesgos

- **Versión de prueba del PR:** usa la base de producción. No se reserva ahí; el recorrido se hace en local.
- **Página guardada por el navegador con la sesión anterior:** se va al ingreso con una carga completa, así al volver no
  queda nada viejo en memoria.
