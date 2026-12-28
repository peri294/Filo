# 008 · Tareas

Spec: [spec.md](spec.md) · Plan: [plan.md](plan.md)

Cada tarea se hace con TDD (🔴 test que falla → 🟢 mínimo código → 🔵 refactor) y termina en un commit.
Todos los tests están en `tests/portada-para-locales.test.ts`.

- [x] **T1** — Link de contacto · Cubre: CA-7, CA-8, CA-9, CA-10
- [x] **T2** — Portada, ejemplos y título al compartir · Cubre: CA-1 a CA-6, CA-9, CA-11, CA-12, CA-13
- [x] **T3** — Recorrido a mano en 360 px y en computadora, con teclado

## Cierre

- [x] `npm run check` en verde
- [x] Todos los CA tienen test
- [x] Spec en estado `Implementada` y actualizada a lo que se construyó
- [x] `AGENTS.md` / `README.md` al día si cambió alguna regla o ubicación

## Bitácora

Una línea por sesión, la escriba el agente que sea. Es lo primero que lee la sesión siguiente.

| Fecha | Agente | Qué se hizo | Qué sigue |
| --- | --- | --- | --- |
| 2026-12-28 | Claude (Claude Code) | Spec en borrador, sin plan ni código. Se revisó el inicio actual, en el repo y publicado. | El dueño responde las tres preguntas y aprueba la spec. Después, `docs/procesos/planear.md`. |
| 2026-12-28 | Claude (Claude Code) | El dueño aprobó la spec con las tres recomendaciones y que se programe, con capturas antes de publicar. Plan y tareas escritos. | T1 a T3. |
| 2026-12-28 | Claude (Claude Code) | T1 a T3 hechas (rojo: 18 de 20 casos; los otros dos son resguardos de lo que no debía cambiar). Recorrida en 360 px y 1280 px, con teclado, en local. Spec cerrada. | El dueño ve las capturas, decide si se abre el PR y se publica, y define el número para `CONTACT_WHATSAPP` en Vercel (Production). |
