# 006 · Tareas

Spec: [spec.md](spec.md) · Plan: [plan.md](plan.md)

Cada tarea se hace con TDD (🔴 test que falla → 🟢 mínimo código → 🔵 refactor) y termina en un commit.

Tests en `tests/horario-cortado.test.ts`.

- [ ] **T1** — Guardar y validar las franjas · Cubre: CA-1, CA-4, CA-19, CA-20, CA-21
- [ ] **T2** — Turnos por franja, en la web y en el panel · Cubre: CA-5 a CA-13, CA-18
- [ ] **T3** — Bloqueos · Cubre: CA-14, CA-15
- [ ] **T4** — Turnos ya dados y aviso · Cubre: CA-16, CA-17, CA-21
- [ ] **T5** — Pantalla de Configuración · Cubre: CA-1, CA-2, CA-3
- [ ] **T6** — Recorrido en tamaño celular y documentación

## Cierre

- [ ] `npm run check` en verde
- [ ] Todos los CA tienen test
- [ ] Spec en estado `Implementada` y actualizada a lo que se construyó
- [ ] `AGENTS.md` / `README.md` al día si cambió alguna regla o ubicación

## Bitácora

Una línea por sesión, la escriba el agente que sea. Es lo primero que lee la sesión siguiente.

| Fecha | Agente | Qué se hizo | Qué sigue |
| --- | --- | --- | --- |
| 2026-12-27 | Claude (Claude Code) | Spec en borrador, sin plan ni código. No necesita enmienda. El arreglo del desborde de los horarios en el celular ya está en `main`. | El dueño responde las tres preguntas y aprueba. |
| 2026-12-27 | Claude (Claude Code) | El dueño aprobó la spec con las tres recomendaciones y pidió programarla, sin una revisión aparte del plan. Plan y tareas escritos. | T1. |
