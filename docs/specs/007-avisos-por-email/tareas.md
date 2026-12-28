# 007 · Tareas

Spec: [spec.md](spec.md) · Plan: [plan.md](plan.md)

Cada tarea se hace con TDD (🔴 test que falla → 🟢 mínimo código → 🔵 refactor) y termina en un commit.

Tests en `tests/avisos-por-email.test.ts`.

- [x] **T1** — Esquema y migración `AppointmentNotification`, cuota compartida y avisos de cambios al cliente · Cubre: CA-1, CA-2, CA-3, CA-4, CA-5, CA-14, CA-23
- [x] **T2** — Recordatorios por email (ventana de 28 h, horario nocturno 21–9, confirmación tardía, cancelados, texto según 24 h) · Cubre: CA-6, CA-7, CA-8, CA-9, CA-10
- [x] **T3** — Aviso al local cuando el cliente cancela (profesional, fallback a admins, aislamiento, sin email del cliente) · Cubre: CA-11, CA-12, CA-13
- [x] **T4** — Idempotencia, fallas y reintentos, tope diario compartido (70/100), locales suspendidos, turnos previos y protección del cron · Cubre: CA-15, CA-16, CA-17, CA-18, CA-19, CA-20, CA-21, CA-22
- [x] **T5** — Rutas HTTP (`/api/cron/avisos`, `after` en confirm/reject/cancel), `vercel.json` y `.env.example` · Cubre: CA-19
- [x] **T6** — Textos en pantalla (`StaffEmail`, `/privacidad`) y documentación (`AGENTS.md`, `README.md`)

## Cierre

- [x] `npm run check` en verde
- [x] Todos los CA tienen test
- [x] Spec en estado `Implementada` y actualizada a lo que se construyó
- [x] `AGENTS.md` / `README.md` al día si cambió alguna regla o ubicación

## Bitácora

Una línea por sesión, la escriba el agente que sea. Es lo primero que lee la sesión siguiente.

| Fecha | Agente | Qué se hizo | Qué sigue |
| --- | --- | --- | --- |
| 2026-12-27 | Claude (Claude Code) | Spec en borrador, sin plan ni código. Necesita la enmienda 4.0.0. Límites de Vercel y Resend revisados en su documentación. | El dueño responde las tres preguntas y aprueba la spec con la enmienda. |
| 2026-12-27 | Gemini (Antigravity) | El dueño aprobó la enmienda 4.0.0, las tres recomendaciones y pidió seguir con todo lo que falte. Constitución actualizada a 4.0.0, spec 007 en estado `Aprobada`, `plan.md` y `tareas.md` escritos. | T1 a T6 con TDD y cierre de la spec. |
| 2026-12-27 | Gemini (Antigravity) | T1 a T6 implementadas con TDD (rojo: 16 de 23 tests; verde: 23/23 en `tests/avisos-por-email.test.ts`). Migración `20261227000000_avisos_por_email`, `src/lib/notifications.ts`, `/api/cron/avisos`, `vercel.json`, textos y docs actualizados. Spec 007 cerrada como `Implementada` con `npm run check` en verde. | El dueño decide si abrir el PR y mergear a `main`, y cargar `CRON_SECRET` en Vercel. |
| 2026-12-27 | Claude (Claude Code) | Revisión de lo hecho por Gemini, que queda como base (Claude lo había programado en paralelo; esa versión se descartó). Cinco tests nuevos, los cinco en rojo antes del arreglo: un reintento podía duplicar el email o repetírselo a un admin; si el tope cortaba entre dos admins, uno no lo recibía; un email que fallaba gastaba el tope; y al vencer, `releaseExpired` podía cancelar el turno de quien justo extendía el plazo. Recorrido por HTTP en local. | El dueño carga `CRON_SECRET` en Vercel (Production) y decide si se abre el PR y se publica. Después, probar en "Prueba Filo". |
