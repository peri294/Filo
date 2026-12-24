# 003 · Códigos por email en lugar de SMS

- **Estado:** Implementada <!-- Borrador | Aprobada | Implementada | Descartada -->
- **Fecha:** 2026-12-24
- **Roles afectados:** Cliente / Admin / Barbero / Superadmin

## Problema

Para crear una cuenta o recuperar la clave hace falta un código que llega por SMS con Twilio. En producción Twilio nunca
se configuró, así que los clientes nuevos no pueden registrarse ni reservar. Además, cada SMS a Argentina cuesta unos
US$ 0,10, el texto actual ocupa dos, y un atacante puede hacer que se manden miles.

## Objetivo

Los códigos llegan por email. El cliente crea su cuenta y entra con su email, y deja el celular como dato de contacto
para el local. El personal recupera su clave con un código al email que haya cargado. Filo deja de usar SMS y Twilio.

## Fuera de alcance

- Entrar con Google, por WhatsApp o sin contraseña.
- Recordatorios de turno, avisos o publicidad por email: solo salen códigos y el aviso de "ya tenés una cuenta".
- Cambiar el email de una cuenta de cliente ya creada.
- Verificar que el celular sea del cliente.
- Cambiar cómo se confirma un turno en efectivo (3.5) o el límite de un turno activo por cuenta (3.2).

## Historias

- Como **cliente**, quiero crear mi cuenta con un código que me llega por email para poder reservar.
- Como **cliente**, quiero recuperar mi clave por email para no depender de nadie.
- Como **admin** o **barbero**, quiero cargar mi email en el panel para poder recuperar mi clave solo.
- Como **superadmin**, quiero que mandar códigos no me cueste por mensaje.

## Criterios de aceptación

Cada uno con ID estable; el test que lo prueba lleva el ID en su nombre junto con el número de spec.

Registro e ingreso del cliente:

- **CA-1** — Dado alguien sin cuenta / Cuando pide un código con su email y completa código, nombre, celular, clave y
  términos / Entonces se crea la cuenta con el email verificado y el celular como contacto, y queda con la sesión
  iniciada.
- **CA-2** — Dado un email o un celular con formato inválido / Cuando intenta registrarse / Entonces responde 400 con un
  mensaje claro y no se crea la cuenta.
- **CA-3** — Dado un email que ya tiene cuenta / Cuando alguien pide un código de registro con ese email / Entonces la
  web responde igual que siempre y al email le llega el aviso de que ya tiene una cuenta, sin código.
- **CA-4** — Dado un email escrito con mayúsculas o espacios alrededor / Cuando se registra, entra o recupera la clave /
  Entonces vale como el mismo email.
- **CA-5** — Dado un cliente con cuenta / Cuando entra con su email y su clave / Entonces inicia sesión; con datos
  incorrectos ve "Email o contraseña incorrectos", exista o no la cuenta.
- **CA-6** — Dados 5 intentos fallidos con el mismo email, o 10 desde la misma IP, en 15 minutos / Cuando vuelve a
  intentar / Entonces queda frenado ese email o esa IP, y el resto puede entrar.
- **CA-7** — Dado un cliente que reserva / Cuando el local mira el turno en su agenda / Entonces ve el celular que el
  cliente cargó, igual que hoy, y no ve su email.

Recuperar la clave:

- **CA-8** — Dado un cliente con cuenta / Cuando pide recuperar la clave con su email y usa el código / Entonces la clave
  cambia, se cierran sus otras sesiones y queda con una sesión nueva.
- **CA-9** — Dado un email sin cuenta, o un proveedor de email que falla / Cuando alguien pide recuperar la clave /
  Entonces la respuesta es la misma que con una cuenta que existe.
- **CA-10** — Dado un admin, un barbero o el superadmin con la sesión iniciada / Cuando carga su email en el panel con su
  clave actual y lo confirma con el código que le llega / Entonces queda guardado solo en su usuario. Si el email ya es
  de otro usuario del panel, la web responde igual y no se guarda.
- **CA-11** — Dado alguien del personal con email confirmado / Cuando pide recuperar la clave con ese email / Entonces la
  cambia con el código, sin tocar la cuenta de cliente que pueda tener el mismo email.
- **CA-12** — Dado alguien del personal sin email confirmado / Cuando pide recuperar la clave / Entonces no sale ningún
  email, la respuesta no lo revela, y sigue disponible el plan B de 4.5.

Celular de contacto:

- **CA-17** — Dado un celular que ya está en la cuenta de otro cliente / Cuando alguien se registra con ese celular y otro
  email / Entonces la cuenta se crea igual, sin avisar que el celular está en otra cuenta.
- **CA-18** — Dado un cliente con la sesión iniciada / Cuando corrige su celular / Entonces cambia solo en su cuenta y en
  sus turnos activos que todavía no empezaron; los turnos pasados quedan como estaban.

Códigos y límites:

- **CA-13** — Dado un código enviado / Cuando pasan 10 minutos, se usa una vez o se falla 5 veces / Entonces deja de
  servir.
- **CA-14** — Dados pedidos de código repetidos / Cuando superan 1 por minuto o 5 por día por email, o 10 por hora por
  IP / Entonces se rechazan, también si llegan al mismo tiempo.
- **CA-15** — Dado el tope diario de todo el sistema (100 si no se configura otro, lo que incluye el plan gratis) /
  Cuando se alcanza / Entonces no sale ningún email más hasta que se renueva.
- **CA-16** — Dado un sistema en producción sin el email configurado / Cuando alguien pide un código / Entonces ve "No
  podemos mandar códigos en este momento", tenga o no cuenta.

## Reglas que toca

- **4.5 — la contradice.** Dice que cada uno recupera la clave por SMS. Necesita la enmienda de abajo.
- **4.2 — hay que ampliarla.** Habla solo de SMS; los mismos límites pasan a cubrir los emails.
- **4.1** — en los clientes, el límite por celular pasa a ser por email. Sigue sin haber un tope global de ingresos.
- **2.3** — el registro suma un campo (el email), pero reservar tiene los mismos pasos.
- **3.1** — cada uno carga el email solo de su usuario (CA-10) y el local no ve el email de sus clientes (CA-7).
- **3.2** — sigue igual en la base, pero es más fácil tener varias cuentas con varios emails que con varios celulares.
- **4.7** — ninguna respuesta revela si un email tiene cuenta (CA-3, CA-5, CA-9, CA-12, CA-16).
- **5.3** — los campos nuevos van en una migración nueva.
- **5.4** — se suma el email como dato personal y el proveedor de email como tercero necesario. El proveedor de SMS deja
  de recibir datos.
- **2.4** — términos y privacidad pasan a nombrar el email y siguen siendo borradores.

### Enmienda (aprobada por el dueño el 2026-12-24, art. 9; va en el mismo cambio, 9.2)

- **4.1:** "por IP y por celular" pasa a "por IP y por cuenta (el email o el celular con que se entra)".
- **4.2:** "**Códigos por email:** de un solo uso, con vencimiento y con límites por email, por IP y un tope diario
  (`OTP_DAILY_CAP`). Ningún flujo nuevo manda códigos sin pasar por `src/lib/otp.ts`. *Por qué:* un atacante puede usar el
  sistema para llenar de mensajes a otros, agotar el cupo diario y arruinar la reputación del dominio."
- **4.5:** "cada uno por SMS" pasa a "cada uno con un código a su email". El plan B queda igual.
- **5.4:** el ejemplo de proveedor pasa de "el de SMS" a "el de email".
- Versión **3.0.0** (9.3: se reemplaza una regla vigente).

## Textos de UI

| Dónde | Texto |
| --- | --- |
| Registro e ingreso | Email |
| Registro, debajo del celular | Para que el local te pueda escribir por tu turno. Con código de área, sin 0 ni 15. |
| Registro, código pedido | Si el email es correcto, te llega un código de 6 números. Si no lo ves, mirá en spam. |
| Recuperar, código pedido | Si hay una cuenta con ese email, te llega un código de 6 números. Si no lo ves, mirá en spam. |
| Campo del código | Código que te llegó por email |
| Error de formato | Ingresá un email válido |
| Error de ingreso (clientes) | Email o contraseña incorrectos |
| Mis turnos | Cambiar celular |
| Panel, personal sin email | Cargá tu email para poder recuperar tu contraseña. |
| Asunto del email | Tu código de Filo |
| Cuerpo del email | Tu código es 123456. Vence en 10 minutos. No se lo pases a nadie. Si no lo pediste, ignorá este email. |
| Email, ya tiene cuenta | Ya tenés una cuenta con este email. Si no recordás la clave, usá "Olvidé mi contraseña". |

## Qué tiene que hacer el dueño antes de publicar

1. Crear la cuenta de Resend (gratis hasta 100 emails por día): no permite mandar a clientes desde `vercel.app`.
2. Verificar ahí el subdominio `filo.ngp.com.ar`, agregando sus registros en DonWeb sin tocar los que ya están.
3. Cargar sus credenciales en Vercel, solo en Production.

El dueño confirmó el 2026-12-24 que hoy no hay clientes, así que no hay cuentas para pasar de celular a email.

## Preguntas abiertas

Respondidas por el dueño el 2026-12-24.

- [x] **1.** ¿Con qué entra el personal al panel? **Sigue con celular y clave**; el email sirve solo para recuperarla. (Se
      descartó que también entre con email.)
- [x] **2.** ¿Puede haber dos cuentas de cliente con el mismo celular? **Sí** (CA-17): como ya no se verifica, si fuera único
      alguien podría registrar el celular de otro y dejarlo sin cuenta. Se acepta que una persona pueda crear varias
      cuentas y sacar más de un turno.
- [x] **3.** ¿El cliente puede corregir su celular desde su cuenta? **Sí** (CA-18).
