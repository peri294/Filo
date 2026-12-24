# 003 · Plan técnico

Spec: [spec.md](spec.md)

## Enfoque

Los códigos ya pasan todos por `src/lib/otp.ts`: se guardan cifrados, vencen y tienen límites. Eso se conserva y cambia
la dirección a la que van: `requestCode`, `verifyCode` y la tabla `OtpCode` usan un email en lugar de un celular.
`src/lib/sms.ts` se reemplaza por `src/lib/email.ts`, que manda por la API de Resend con `fetch`, igual que hoy se llama a
Twilio, sin sumar dependencias (6.4). Fuera de producción el código sigue saliendo por la consola.

El email pasa a ser la identidad del **cliente**. Para el **personal**, la identidad sigue siendo el celular y el email es
un dato opcional que sirve solo para recuperar la clave.

**Descartado:**

- El paquete de Resend o Nodemailer: es una dependencia para un solo pedido HTTP.
- Un link mágico en lugar del código: abre otro navegador y se pierde la reserva empezada si el cliente viene de
  Instagram.
- Guardar el email del personal sin confirmar: un error de tipeo mandaría los códigos de su cuenta a otra persona.

## Cambios por capa

| Capa | Archivo | Cambio |
| --- | --- | --- |
| Base | `prisma/schema.prisma` + dos migraciones nuevas | Ver "Datos y migración" |
| Lógica | `src/lib/email.ts` (nuevo, reemplaza a `sms.ts`) | `canSendEmail`, `sendEmail(to, subject, text)` y `devOutbox`. Usa `RESEND_API_KEY` y `EMAIL_FROM` |
| Lógica | `src/lib/format.ts` | `normalizeEmail`: sin espacios y en minúsculas; `null` si no es válido |
| Lógica | `src/lib/otp.ts` | Códigos y límites por email; propósito nuevo `VERIFY_STAFF:<id del usuario>`, para que el código de uno no le sirva a otro; tope diario de 100 por defecto |
| Lógica | `src/lib/auth.ts` | Registro con email y celular; ingreso de clientes por email; recuperación por email; `requestStaffEmail` y `confirmStaffEmail` |
| Lógica | `src/lib/booking.ts` | `updateClientPhone`: cambia la cuenta y los turnos activos que no empezaron |
| API | `src/app/api/cuenta/{codigo,registro,ingresar,recuperar}`, `src/app/api/panel/{codigo,recuperar}` | Validan `email` con Zod |
| API | `src/app/api/cuenta/celular`, `src/app/api/panel/email` y `src/app/api/panel/email/confirmar` (nuevas) | `handleClient` y `handleStaff`; validan y delegan |
| UI | `src/components/auth-forms.tsx`, `(sistema)/cuenta/**`, `(sistema)/panel/recuperar` | Campo de email, celular como contacto y textos de la spec |
| UI | `src/components/staff-email.tsx` (nuevo), `(sistema)/{panel,superadmin}/page.tsx` | Tarjeta para cargar el email. Va en `/panel` porque el barbero no entra a Configuración |
| UI | `src/components/{barbers-editor,superadmin-forms}.tsx`, términos y privacidad | Textos sin SMS |
| Tests | `tests/auth.test.ts`, `booking.test.ts`, `format.test.ts`, `fixtures.ts` | Los tests de códigos por SMS pasan a email conservando lo que controlan; `makeClient` suma un email |
| Docs | `AGENTS.md`, `README.md`, `.env.example` | Email en lugar de Twilio |

Los tests que hoy hablan de SMS cambian porque la spec aprobada cambia ese comportamiento (7.4): ninguno se borra sin su
equivalente por email.

## Datos y migración

1. **Emails (T2).** `Client.email` único y obligatorio, y `Client.emailVerifiedAt`; `StaffUser.email` único y opcional.
   `OtpCode.phone` pasa a `OtpCode.email`, borrando antes los códigos guardados, que vencen en 10 minutos.
2. **Celular de contacto (T4).** `Client.phone` deja de ser único y se saca `phoneVerifiedAt`.

En producción no hay clientes. En las bases de desarrollo está el cliente demo, así que la primera migración completa las
cuentas que encuentre con un email de relleno que no recibe nada (`<id>@sin-email.invalid`), sin borrar ninguna. El seed
crea el cliente demo con email.

Mientras Vercel compila, el código viejo corre unos minutos con la base nueva. El panel sigue andando, porque
`StaffUser` solo suma un campo opcional. Las cuentas de cliente pueden fallar en ese rato; hoy no hay ninguna.

## Seguridad y aislamiento

- Se mantienen los límites: 1 código por minuto y 5 por día por email, 10 por hora por IP, 5 intentos por código y tope
  diario. Se cuentan en la base de forma atómica, como hoy.
- Las respuestas no revelan cuentas (4.7). Al recuperar, la búsqueda y el envío siguen después de responder (`after`).
- Cargar o cambiar el email del panel pide la **clave actual**, con los mismos límites que el ingreso: si no, quien
  encuentre una sesión abierta podría poner su email y quedarse con la cuenta.
- El email se guarda en el usuario de la sesión, nunca en uno que venga en el pedido (3.1). Lo mismo con el celular del
  cliente.
- El nombre o cualquier otro texto escrito por el usuario no va en los emails: así nadie los usa para mandar mensajes.
- El email del cliente no llega a la agenda ni a las pantallas del local.

## Riesgos

- **Emails en spam.** Se manda desde un dominio propio verificado, solo con códigos, y la pantalla sugiere mirar en spam.
- **Tope de 100 por día.** Es el del plan gratis de Resend. Alcanza para arrancar; al acercarse hay que pasar al plan pago
  y subir `OTP_DAILY_CAP`. Alguien podría agotarlo a propósito desde varias IP: frena registros y recuperaciones ese día,
  no los ingresos ni las reservas de quienes ya tienen cuenta.
- **El superadmin no tiene plan B** (4.5). Tiene que cargar su email apenas se publique.
- **DNS del dominio.** Resend pide agregar registros DNS. NIC Argentina solo delega el dominio, así que hace falta un
  servicio de DNS; se propone el de Vercel, donde ya está la web.
- **Más de una cuenta por persona.** Aceptado por el dueño (pregunta 2).
