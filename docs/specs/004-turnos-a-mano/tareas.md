# 004 · Tareas

Spec: [spec.md](spec.md) · Plan: [plan.md](plan.md)

Cada tarea se hace con TDD (🔴 test que falla → 🟢 mínimo código → 🔵 refactor) y termina en un commit.

- [ ] **T1** — Migración y `createShopAppointment` con sus permisos y validaciones · Cubre: CA-1, CA-2, CA-3, CA-4, CA-5 ·
      Test: `tests/booking.test.ts` › "[004-CA-1] queda confirmado, sin vencimiento y con el precio actual", "[004-CA-2] el
      celular es opcional y, si está, tiene que ser válido", "[004-CA-3] sin nombre o con fecha u hora inválida no carga
      nada", "[004-CA-4] el barbero carga solo en su agenda; el admin, en cualquiera activa", "[004-CA-5] un profesional,
      servicio o agenda ajenos dan 404"
- [ ] **T2** — Horarios del panel (`getShopAvailability`) y choques · Cubre: CA-6, CA-7, CA-8, CA-9, CA-10 · Test:
      `tests/booking.test.ts` › "[004-CA-6] la web ve ocupado todo lo que dura el servicio", "[004-CA-7] no se carga encima
      de un turno, un pendiente o un bloqueo", "[004-CA-8] la web y el local a la vez: solo uno se queda el horario",
      "[004-CA-9] hoy ofrece todo el día, aunque haya pasado; ayer no", "[004-CA-10] fuera de horario, después del cierre o
      en un día no abierto da 400"
- [ ] **T3** — Los límites de la web no se mezclan · Cubre: CA-11, CA-12 · Test: `tests/booking.test.ts` › "[004-CA-11] no
      cuenta para el turno activo por cliente", "[004-CA-12] no gasta las reservas por hora de los clientes"
- [ ] **T4** — Después de cargarlo: asistencia, cancelación, WhatsApp y cuentas · Cubre: CA-13, CA-14, CA-15, CA-16 · Test:
      `tests/booking.test.ts` › "[004-CA-13] se marca la asistencia cuando ya empezó", "[004-CA-14] se cancela aunque haya
      empezado y libera el horario", "[004-CA-16] no aparece en Mis turnos de quien tiene ese celular"; `tests/format.test.ts` ›
      "[004-CA-15] el WhatsApp lleva los datos del turno y sin celular no hay link"
- [ ] **T5** — Métricas · Cubre: CA-17, CA-18, CA-19 · Test: `tests/booking.test.ts` › "[004-CA-17] cuenta igual que uno de
      la web", "[004-CA-18] cada celular es una persona, sin repetir a quien ya reservó en la web", "[004-CA-19] sin celular
      no suma clientes y se informa cuántos son"
- [ ] **T6** — Rutas `POST /api/panel/turnos` y `GET /api/panel/horarios` · Verificación: `npm run dev`, sin sesión da 401
- [ ] **T7** — Formulario, agenda, métricas y borrador de privacidad · Verificación: manual en el celular con `npm run dev`
- [ ] **T8** — `AGENTS.md` y `README.md`, recorrido completo en el celular (cargar, ver ocupado en la web, WhatsApp,
      asistencia, cancelar, métricas) y `npm run check`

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
| 2026-12-26 | Claude (Claude Code) | El dueño aprobó la spec con las tres recomendaciones y la enmienda 3.1.0, ya aplicada. Plan y tareas escritos. Sin código. | El dueño revisa el plan. Después, T1. |
