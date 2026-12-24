# 003 · Tareas

Spec: [spec.md](spec.md) · Plan: [plan.md](plan.md)

Cada tarea se hace con TDD (🔴 test que falla → 🟢 mínimo código → 🔵 refactor) y termina en un commit. Los tests van en
`tests/auth.test.ts`, salvo que se indique otro archivo.

- [x] **T1** — `src/lib/email.ts` (envío por Resend, bandeja de prueba) y `normalizeEmail` en `format.ts` · Cubre: CA-4 ·
      Test: `tests/format.test.ts` › "[003-CA-4] mayúsculas y espacios no cambian el email"
- [x] **T2** — Migración de emails; `otp.ts`, registro y recuperación por email, con sus rutas · Cubre: CA-1, CA-2, CA-3,
      CA-4, CA-8, CA-9, CA-11, CA-12, CA-13, CA-14, CA-15, CA-16 · Test: "[003-CA-1] crea la cuenta con el código y deja
      la sesión iniciada", "[003-CA-2] con un email o un celular inválido no crea la cuenta", "[003-CA-3] si el email ya
      tiene cuenta, se le avisa por email y no se manda código", "[003-CA-4] recupera la clave con el email escrito
      distinto", "[003-CA-8] cambia la clave y cierra las demás sesiones", "[003-CA-9] sin cuenta o con el proveedor
      caído responde igual", "[003-CA-11] el personal recupera su clave sin tocar su cuenta de cliente", "[003-CA-12] el
      personal sin email confirmado no recibe nada y la respuesta no lo revela", "[003-CA-13] el código vence, se usa una
      vez y admite 5 fallos", "[003-CA-14] límites por email y por IP, también con pedidos simultáneos", "[003-CA-15] al
      llegar al tope diario no sale ningún email más", "[003-CA-16] sin email configurado en producción avisa igual, tenga
      o no cuenta"
- [x] **T3** — Ingreso de clientes con email · Cubre: CA-4, CA-5, CA-6 · Test: "[003-CA-5] entra con email y clave, y el
      error no revela si la cuenta existe", "[003-CA-6] 5 fallos por email o 10 por IP frenan solo a ese email o esa IP"
- [x] **T4** — Migración que saca la clave única del celular y `phoneVerifiedAt` · Cubre: CA-17 · Test: "[003-CA-17] dos
      cuentas pueden tener el mismo celular"
- [x] **T5** — Email del personal: pedir el código con la clave actual y confirmarlo · Cubre: CA-10 · Test: "[003-CA-10] el
      personal confirma su email y queda solo en su usuario", "[003-CA-10] con la clave actual incorrecta no sale el
      código", "[003-CA-10] un email de otro usuario del panel no se guarda ni se revela"
- [x] **T6** — Corregir el celular del cliente, y la agenda sin emails · Cubre: CA-7, CA-18 · Test: `tests/booking.test.ts` ›
      "[003-CA-7] la agenda muestra el celular del cliente y no su email", "[003-CA-18] corregir el celular cambia la
      cuenta y los turnos activos que no empezaron"
- [x] **T7** — Pantallas del cliente: registro, ingreso, recuperar y "Cambiar celular" en Mis turnos · Verificación: manual
      en el celular con `npm run dev`
- [x] **T8** — Pantallas del personal: tarjeta para cargar el email en `/panel` y `/superadmin`, y recuperar con email ·
      Verificación: manual en el celular con `npm run dev`
- [x] **T9** — Sacar Twilio (`sms.ts`, variables, textos) y actualizar términos, privacidad, `AGENTS.md`, `README.md` y
      `.env.example` · Verificación: ninguna mención a SMS ni a Twilio en `src/`
- [x] **T10** — Recorrido completo en el celular (registro, reserva, recuperar, panel) y `npm run check`

## Cierre

- [x] `npm run check` en verde
- [x] Todos los CA tienen test
- [x] Spec en estado `Implementada` y actualizada a lo que se construyó
- [x] `AGENTS.md` / `README.md` al día si cambió alguna regla o ubicación

**Antes de mergear (dueño):** `filo.ngp.com.ar` verificado en Resend, y `RESEND_API_KEY` y `EMAIL_FROM` cargadas en Vercel, solo en
Production. Sin eso, los clientes siguen sin poder registrarse.

## Bitácora

Una línea por sesión, la escriba el agente que sea. Es lo primero que lee la sesión siguiente.

| Fecha | Agente | Qué se hizo | Qué sigue |
| --- | --- | --- | --- |
| 2026-12-24 | Claude (Claude Code) | El dueño eligió mandar los códigos por email en lugar de SMS (se compararon Twilio, Plivo, WhatsApp, Google y no verificar). Spec en borrador. | El dueño responde las preguntas abiertas, aprueba la spec y la enmienda 3.0.0. Después, plan. |
| 2026-12-24 | Claude (Claude Code) | El dueño aprobó la spec con las tres recomendaciones y la enmienda 3.0.0, ya aplicada. Se sumaron CA-17 y CA-18. Confirmó que no hay clientes. Plan y tareas escritos. | El dueño revisa el plan y registra el dominio. Después, T1. |
| 2026-12-24 | Claude (Claude Code) | El dueño aprobó el plan. T1 a T10 hechas con TDD; los tests de SMS pasaron a email. Recorrido en el celular: registro, reserva, corregir el celular, ingreso, email del personal, recuperar y superadmin. El dueño ya tiene ngp.com.ar (DNS en DonWeb): se manda desde el subdominio `filo.ngp.com.ar` para no tocar lo que haya ahí. Spec cerrada como `Implementada`. | El dueño verifica el subdominio en Resend, carga las dos variables en Vercel y decide el PR. Después, probar un registro real y que el superadmin cargue su email. |
