# 005 · Tareas

Spec: [spec.md](spec.md) · Plan: [plan.md](plan.md)

Cada tarea se hace con TDD (🔴 test que falla → 🟢 mínimo código → 🔵 refactor). Los tests están en
`tests/horarios-sin-cuenta.test.ts` y llevan `[005-CA-n]` en el nombre.

- [ ] **T1** — Dirección con lo elegido y vuelta segura · Cubre: CA-6, CA-9
- [ ] **T2** — Restaurar lo elegido y avisar qué se perdió · Cubre: CA-10, CA-11, CA-13
- [ ] **T3** — Página y asistente sin cuenta · Cubre: CA-1, CA-2, CA-3, CA-4, CA-5
- [ ] **T4** — Volver y confirmar · Cubre: CA-7, CA-8, CA-12, CA-14, CA-15
- [ ] **T5** — Recorrido completo en tamaño celular y documentación

## Cierre

- [ ] `npm run check` en verde
- [ ] Todos los CA tienen test
- [ ] Spec en estado `Implementada` y actualizada a lo que se construyó
- [ ] `AGENTS.md` / `README.md` al día si cambió alguna regla o ubicación

## Bitácora

Una línea por sesión, la escriba el agente que sea. Es lo primero que lee la sesión siguiente.

| Fecha | Agente | Qué se hizo | Qué sigue |
| --- | --- | --- | --- |
| 2026-12-27 | Claude (Claude Code) | Spec en borrador, sin plan ni código. No necesita enmienda. | El dueño responde las dos preguntas y aprueba. |
| 2026-12-27 | Claude (Claude Code) | El dueño aprobó la spec con las dos recomendaciones y pidió programarla y verla antes de publicar, sin una revisión aparte del plan. Plan y tareas escritos. | T1. |
