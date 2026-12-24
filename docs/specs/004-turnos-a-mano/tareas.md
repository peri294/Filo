# 004 · Tareas

Spec: [spec.md](spec.md) · Plan: [plan.md](plan.md)

Cada tarea se hace con TDD (🔴 test que falla → 🟢 mínimo código → 🔵 refactor) y termina en un commit.

- [ ] **T1** — … · Cubre: CA-1 · Test: `tests/….test.ts` › "[NNN-CA-1] …"
- [ ] **T2** — … · Cubre: CA-2, CA-3 · Test: …
- [ ] **T3** — UI / textos (sin lógica nueva) · Verificación: manual en `npm run dev`

## Cierre

- [ ] `npm run check` en verde
- [ ] Todos los CA tienen test
- [ ] Spec en estado `Implementada` y actualizada a lo que se construyó
- [ ] `AGENTS.md` / `README.md` al día si cambió alguna regla o ubicación

## Bitácora

Una línea por sesión, la escriba el agente que sea. Es lo primero que lee la sesión siguiente.

| Fecha | Agente | Qué se hizo | Qué sigue |
| --- | --- | --- | --- |
| 2026-12-24 | Claude (Claude Code) | El dueño eligió empezar por los turnos cargados a mano. Spec en borrador, con propuesta de enmienda 3.1.0. Sin plan ni código. | El dueño responde las preguntas abiertas y aprueba la spec y la enmienda. Después, plan. Para el plan: `Appointment` hoy exige `clientId`, `clientPhone` y `clientIp`, y el tope por IP cuenta por `clientIp`. |
