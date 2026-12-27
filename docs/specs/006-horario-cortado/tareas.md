# 006 · Tareas

Spec: [spec.md](spec.md) · Plan: [plan.md](plan.md)

Cada tarea se hace con TDD (🔴 test que falla → 🟢 mínimo código → 🔵 refactor) y termina en un commit.

Tests en `tests/horario-cortado.test.ts`.

- [x] **T1** — Guardar y validar las franjas · Cubre: CA-1, CA-4, CA-19, CA-20, CA-21
- [x] **T2** — Turnos por franja, en la web y en el panel · Cubre: CA-5 a CA-13, CA-18
- [x] **T3** — Bloqueos · Cubre: CA-14, CA-15
- [x] **T4** — Turnos ya dados y aviso · Cubre: CA-16, CA-17, CA-21
- [x] **T5** — Pantalla de Configuración · Cubre: CA-1, CA-2, CA-3
- [x] **T6** — Recorrido en tamaño celular y documentación

## Cierre

- [x] `npm run check` en verde
- [x] Todos los CA tienen test
- [x] Spec en estado `Implementada` y actualizada a lo que se construyó
- [x] `AGENTS.md` / `README.md` al día si cambió alguna regla o ubicación

## Bitácora

Una línea por sesión, la escriba el agente que sea. Es lo primero que lee la sesión siguiente.

| Fecha | Agente | Qué se hizo | Qué sigue |
| --- | --- | --- | --- |
| 2026-12-27 | Claude (Claude Code) | Spec en borrador, sin plan ni código. No necesita enmienda. El arreglo del desborde de los horarios en el celular ya está en `main`. | El dueño responde las tres preguntas y aprueba. |
| 2026-12-27 | Claude (Claude Code) | El dueño aprobó la spec con las tres recomendaciones y pidió programarla, sin una revisión aparte del plan. Plan y tareas escritos. | T1. |
| 2026-12-27 | Claude (Claude Code) | T1 a T6 con TDD (rojo: 26 de 27 tests; el otro controla que lo ya cargado siga igual). Sin migración. Recorrido en tamaño celular con un Postgres descartable, sin desbordes a 390 px. Spec cerrada. | El dueño mira las capturas y decide si se abre el PR y se publica. |
| 2026-12-27 | Claude (Claude Code) | El dueño vio las capturas y aprobó abrir el PR y publicarlo. | Controlar el despliegue. Sigue la próxima mejora: avisos y recordatorios por email. |
