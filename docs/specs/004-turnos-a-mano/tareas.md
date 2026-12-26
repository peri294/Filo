# 004 · Tareas

Spec: [spec.md](spec.md) · Plan: [plan.md](plan.md)

Cada tarea se hace con TDD (🔴 test que falla → 🟢 mínimo código → 🔵 refactor) y termina en un commit.

- [x] **T1** — Migración y `createShopAppointment` con sus permisos y validaciones · Cubre: CA-1, CA-2, CA-3, CA-4,
      CA-5 · Test: `tests/turnos-del-local.test.ts` › "[004-CA-1] queda confirmado, sin vencimiento, con el precio
      actual y en la agenda", "[004-CA-1] uno reservado en la web no queda como cargado por el local, y la base le
      exige sus datos", "[004-CA-2] el celular es opcional y, si está, tiene que ser válido", "[004-CA-3] sin nombre,
      con uno larguísimo o con fecha u hora inválida no carga nada", "[004-CA-4] el barbero carga solo en su agenda;
      el admin, en cualquiera activa", "[004-CA-5] un profesional, un servicio o una agenda ajenos dan 404, también al
      pedir los horarios"
- [x] **T2** — Horarios del panel (`getShopAvailability`) y choques · Cubre: CA-6, CA-7, CA-8, CA-9, CA-10 · Test:
      `tests/turnos-del-local.test.ts` › "[004-CA-6] la web ve ocupado todo lo que dura el servicio", "[004-CA-7] no
      se carga encima de un turno, de uno pendiente ni de un bloqueo", "[004-CA-8] la web y el local a la vez: uno
      solo se queda con el horario", "[004-CA-9] hoy ofrece todo el día, aunque haya empezado o pasado; un día
      anterior no", "[004-CA-10] fuera de horario, después del cierre o en un día no abierto da 400"
- [x] **T3** — Los límites de la web no se mezclan · Cubre: CA-11, CA-12 · Test: `tests/turnos-del-local.test.ts` ›
      "[004-CA-11] no cuenta para el turno activo por cliente, ni en un sentido ni en el otro", "[004-CA-12] no gasta
      las reservas por hora de quien reserva desde el wifi del local"
- [x] **T4** — Después de cargarlo: asistencia, cancelación, WhatsApp y cuentas · Cubre: CA-13, CA-14, CA-15, CA-16 ·
      Test: `tests/turnos-del-local.test.ts` › "[004-CA-13] se marca la asistencia cuando ya empezó, no antes",
      "[004-CA-14] se cancela aunque haya empezado y libera el horario", "[004-CA-15] el WhatsApp lleva los datos del
      turno y sin celular no hay link", "[004-CA-16] no aparece en Mis turnos de quien tiene ese celular, y cargarlo
      no lo revela"
- [x] **T5** — Métricas · Cubre: CA-17, CA-18, CA-19 · Test: `tests/turnos-del-local.test.ts` › "[004-CA-17] cuenta
      igual que uno de la web", "[004-CA-18] cada celular es una persona, sin repetir a quien ya reservó en la web",
      "[004-CA-18] quien reserva en la web es recurrente si antes vino por teléfono; en otro local no cuenta",
      "[004-CA-19] sin celular no suma clientes y se informa cuántos turnos son"
- [x] **T6** — Rutas `POST /api/panel/turnos` y `GET /api/panel/horarios` · Verificación: sin sesión dan 401
- [x] **T7** — Formulario, agenda, métricas y borrador de privacidad · Verificación: manual en tamaño celular
- [x] **T8** — `AGENTS.md` y `README.md`, recorrido completo en tamaño celular (cargar, ver ocupado en la web,
      WhatsApp, asistencia, cancelar, métricas) y los chequeos de `npm run check`

## Cierre

- [x] `npm run check` en verde
- [x] Todos los CA tienen test
- [x] Spec en estado `Implementada` y actualizada a lo que se construyó
- [x] `AGENTS.md` / `README.md` al día si cambió alguna regla o ubicación

## Bitácora

Una línea por sesión, la escriba el agente que sea. Es lo primero que lee la sesión siguiente.

| Fecha | Agente | Qué se hizo | Qué sigue |
| --- | --- | --- | --- |
| 2026-12-24 | Claude (Claude Code) | El dueño eligió empezar por los turnos cargados a mano. Spec en borrador, con propuesta de enmienda 3.1.0. Sin plan ni código. | El dueño responde las preguntas abiertas y aprueba la spec y la enmienda. Después, plan. Para el plan: `Appointment` hoy exige `clientId`, `clientPhone` y `clientIp`, y el tope por IP cuenta por `clientIp`. |
| 2026-12-26 | Claude (Claude Code) | El dueño aprobó la spec con las tres recomendaciones y la enmienda 3.1.0, ya aplicada. Plan y tareas escritos. Sin código. | El dueño revisa el plan. Después, T1. |
| 2026-12-26 | Claude (Claude Code) | El coordinador del proyecto indicó seguir sin esperar la revisión del plan, porque la rama se puede cambiar; el dueño todavía no lo revisó. T1 a T8 hechas con TDD (rojo: 19 de 21 tests; los otros dos controlan lo que la web ya hacía). Recorrido en tamaño celular con un Postgres descartable. Spec cerrada como `Implementada`. | El dueño mira las capturas y decide si se abre el PR y se publica. |
| 2026-12-26 | Claude (Claude Code) | El dueño vio las capturas y aprobó abrir el PR y publicarlo. | Controlar el despliegue. Sigue la próxima mejora: ver los horarios antes de pedir la cuenta. |
