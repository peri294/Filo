# 006 · Plan técnico

Spec: [spec.md](spec.md)

## Enfoque

Un día pasa de tener un horario a tener una lista de franjas (una o dos). El horario se sigue guardando como texto en la
misma columna: `{"1": ["09:00", "13:00", "16:00", "20:00"]}`. Un día sin corte se guarda igual que siempre
(`["09:00", "20:00"]`), así que lo ya cargado se lee sin tocarlo.

El horario efectivo de un profesional es la intersección entre sus franjas y las del local. Los turnos se ofrecen
recorriendo cada franja por separado, con la misma regla de hoy para el cierre: por eso uno nunca pisa el corte.

La API sigue recibiendo una lista de `{ weekday, open, close }`; un día con corte va dos veces, en orden. Una pestaña del
panel abierta desde antes sigue funcionando.

**Descartado:**

- Una tabla de franjas en la base: más consultas y una migración, sin ninguna ventaja para dos franjas.
- Guardar el corte como bloqueos: habría que crearlos para siempre, día por día.

## Cambios por capa

| Capa | Archivo | Cambio |
| --- | --- | --- |
| Lógica | `src/lib/schedule.ts` | Franjas por día, intersección y descripción |
| Lógica | `src/lib/booking.ts` | Turnos por franja, bloqueos que cruzan el corte, `appointmentsOutsideHours` (turnos que quedan afuera) |
| Lógica | `src/lib/admin-config.ts` | Validación de las franjas; guardar el horario devuelve el aviso |
| API | `src/app/api/panel/{configuracion,barberos/[id]}/route.ts` | Devuelven el aviso |
| UI | `src/components/week-hours.tsx` | Agregar y quitar el corte, copiar las dos franjas |
| UI | `src/components/{admin-config-forms,barbers-editor}.tsx` | Mostrar el aviso |
| UI | `src/app/(sistema)/panel/page.tsx`, `src/components/admin-controls.tsx` | Horas para bloquear, sin las del corte |
| Tests | `tests/horario-cortado.test.ts` (nuevo) | Casos de la spec |

## Datos y migración

No hay migración. Si hubiera que volver a la versión anterior del código, un día con corte se leería solo con la mañana.

## Seguridad y aislamiento

- Las rutas y sus permisos no cambian: solo el admin edita horarios, y un profesional ajeno responde 404 (3.1).
- El aviso busca turnos por `tenantId`.

## Riesgos

- **Versión de prueba del PR:** usa la base de producción. El recorrido se hace en local, con un Postgres descartable.
