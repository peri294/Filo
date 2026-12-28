# Specs

Una carpeta por funcionalidad o cambio de comportamiento, numerada: `NNN-nombre-corto/` con `spec.md`, `plan.md` y
`tareas.md`. Se arranca con el proceso [`../procesos/spec.md`](../procesos/spec.md), que copia
[`_plantilla/`](_plantilla/). El flujo completo está en [`../flujo-de-trabajo.md`](../flujo-de-trabajo.md).

| Nº | Spec | Estado |
| --- | --- | --- |
| 001 | [PostgreSQL en producción y despliegue en Vercel](001-postgres-produccion/spec.md) | Implementada |
| 002 | [Rubros: barbería, peluquería y estética](002-rubros/spec.md) | Implementada |
| 003 | [Códigos por email en lugar de SMS](003-codigos-por-email/spec.md) | Implementada |
| 004 | [Turnos cargados por el local](004-turnos-a-mano/spec.md) | Implementada |
| 005 | [Ver los horarios antes de pedir la cuenta](005-horarios-sin-cuenta/spec.md) | Implementada |
| 006 | [Horario cortado](006-horario-cortado/spec.md) | Implementada |
| 007 | [Avisos y recordatorios por email](007-avisos-por-email/spec.md) | Implementada |
| 008 | [Portada para locales](008-portada-para-locales/spec.md) | Implementada |

## Próximas

Ideas anotadas, todavía sin spec. Cuando el dueño decide arrancar una, se crea con el proceso de spec y sale de esta
lista.

- **Datos personales** (constitución 5.4, pendiente): si el cliente puede borrar su cuenta y cuánto tiempo se guarda
  el historial. Es una decisión del dueño que entra como enmienda antes de cualquier spec.
- **Mercado Pago** (constitución 8.3): no se toca hasta que el dueño lo decida.
