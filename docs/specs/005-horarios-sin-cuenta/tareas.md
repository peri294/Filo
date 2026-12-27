# 005 · Tareas

Spec: [spec.md](spec.md) · Plan: [plan.md](plan.md)

Cada tarea se hace con TDD (🔴 test que falla → 🟢 mínimo código → 🔵 refactor). Los tests están en
`tests/horarios-sin-cuenta.test.ts` y llevan `[005-CA-n]` en el nombre.

- [x] **T1** — Dirección con lo elegido y vuelta segura · Cubre: CA-6, CA-9
- [x] **T2** — Restaurar lo elegido y avisar qué se perdió · Cubre: CA-10, CA-11, CA-13
- [x] **T3** — Página y asistente sin cuenta · Cubre: CA-1, CA-2, CA-3, CA-4, CA-5
- [x] **T4** — Volver y confirmar · Cubre: CA-7, CA-8, CA-12, CA-14, CA-15
- [x] **T5** — Recorrido completo en tamaño celular y documentación

## Cierre

- [x] `npm run check` en verde
- [x] Todos los CA tienen test
- [x] Spec en estado `Implementada` y actualizada a lo que se construyó
- [x] `AGENTS.md` / `README.md` al día si cambió alguna regla o ubicación

## Bitácora

Una línea por sesión, la escriba el agente que sea. Es lo primero que lee la sesión siguiente.

| Fecha | Agente | Qué se hizo | Qué sigue |
| --- | --- | --- | --- |
| 2026-12-27 | Claude (Claude Code) | Spec en borrador, sin plan ni código. No necesita enmienda. | El dueño responde las dos preguntas y aprueba. |
| 2026-12-27 | Claude (Claude Code) | El dueño aprobó la spec con las dos recomendaciones y pidió programarla y verla antes de publicar, sin una revisión aparte del plan. Plan y tareas escritos. | T1. |
| 2026-12-27 | Claude (Claude Code) | T1 a T5 con TDD (rojo: 14 de 16 tests; los otros dos controlan lo que el servidor ya hacía). De paso, `volver` rechaza direcciones con tabulador que llevaban a otro sitio, y el aviso de horario ocupado aparece junto a los horarios. Recorrido en tamaño celular con un Postgres descartable. Spec cerrada. | El dueño mira las capturas y decide si se abre el PR y se publica. |
| 2026-12-27 | Claude (Claude Code) | El dueño vio las capturas y aprobó abrir el PR y publicarlo. | Controlar el despliegue. Sigue la próxima mejora: el horario cortado. |
