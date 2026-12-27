# 007 · Avisos y recordatorios por email

- **Estado:** Borrador <!-- Borrador | Aprobada | Implementada | Descartada -->
- **Fecha:** 2026-12-27
- **Roles afectados:** Cliente / Admin / Barbero

## Problema

Después de reservar, el cliente no se entera de nada si no vuelve a entrar a la web: ni de que el local confirmó, ni de
que rechazó o canceló su turno, ni de que venció esperando respuesta. Tampoco hay nada que le recuerde el turno, y el que
se olvida deja un horario vacío. Del otro lado, si el cliente cancela, el local solo lo ve si mira la agenda.

## Objetivo

El cliente recibe un email cuando su turno cambia y un recordatorio a tiempo para cancelar si no puede ir. El local se
entera por email cuando un cliente cancela.

## Fuera de alcance

- Avisos por WhatsApp o SMS, y notificaciones en el celular.
- Publicidad, promociones o pedidos de reseña: solo salen emails sobre un turno propio.
- Emails a personas sin cuenta, anotadas a mano por el local (pregunta 3).
- Un email apenas se reserva: la pantalla ya dice que falta confirmar por WhatsApp.
- Un email cuando vence una reserva que el cliente nunca avisó por WhatsApp (los 15 minutos de 3.5).
- Avisarle al local de reservas nuevas: le llegan por WhatsApp (8.2).
- Que cada local cambie los textos, elija el horario del recordatorio o lo apague.
- Confirmar o cancelar con un botón dentro del email: el email lleva a la página del turno.

## Historias

- Como **cliente**, quiero enterarme si me confirman o me cancelan el turno sin tener que entrar a mirar.
- Como **cliente**, quiero que me recuerden el turno cuando todavía puedo cancelarlo.
- Como **barbero**, quiero saber enseguida que un cliente canceló para ofrecer ese horario a otro.

## Criterios de aceptación

Cada uno con ID estable; el test que lo prueba lleva el ID en su nombre junto con el número de spec (`it("[007-CA-1] …")`).
Salvo que diga otra cosa, "turno" es uno reservado en la web.

### Avisos al cliente

- **CA-1** — Dado un turno pendiente / Cuando el local lo confirma / Entonces al cliente le llega un email a la dirección
  de su cuenta con local, dirección, servicio, profesional, día, hora, precio y el link a su turno.
- **CA-2** — Dado un turno activo que no empezó / Cuando el local lo rechaza o lo cancela / Entonces al cliente le llega
  un email que lo dice, con el link para reservar otro.
- **CA-3** — Dado un turno en el que el cliente tocó "Ya envié el mensaje" / Cuando vence sin que el local lo confirme y
  todavía no pasó su hora / Entonces al cliente le llega un email que dice que el horario se liberó.
- **CA-4** — Dado un turno que ya empezó / Cuando el local lo confirma o lo cancela / Entonces no sale ningún email.
- **CA-5** — Dado un cliente que cancela su propio turno, o una reserva que vence sin que haya avisado / Entonces al
  cliente no le llega ningún email.

### Recordatorio

- **CA-6** — Dado un turno confirmado / Cuando faltan 28 horas / Entonces al cliente le llega un solo recordatorio, dentro
  de la hora siguiente. Ejemplo: para el viernes a las 18, el jueves a partir de las 14.
- **CA-7** — Dado un recordatorio que caería entre las 21 y las 9 / Entonces sale a las 21 anteriores, nunca de madrugada.
  Ejemplo: para el viernes a las 10, el miércoles a las 21.
- **CA-8** — Dado un turno que se confirma cuando ya pasó el momento de su recordatorio / Entonces no sale recordatorio:
  alcanza con el email de confirmación.
- **CA-9** — Dado un turno pendiente, cancelado o vencido / Cuando llega el momento del recordatorio / Entonces no sale,
  aunque se haya cancelado un minuto antes.
- **CA-10** — Dado un recordatorio / Entonces dice hasta qué día y hora se puede cancelar desde la web; si salió tarde y
  ya faltan menos de 24 horas, dice que hay que hablar con el local (3.6).

### Aviso al local

- **CA-11** — Dado un turno activo / Cuando lo cancela el cliente / Entonces le llega un email al profesional del turno,
  con nombre del cliente, servicio, día y hora. Nunca incluye el email del cliente (003, CA-7).
- **CA-12** — Dado un profesional sin usuario activo o sin email confirmado / Cuando un cliente cancela su turno /
  Entonces el email les llega a los admins de ese local que tengan email confirmado; si no hay ninguno, no sale nada y la
  cancelación se ve en la agenda, como hoy.
- **CA-13** — Dado un turno cancelado / Entonces nunca le llega un aviso a alguien de otro local ni a otro profesional
  que no sea admin.

### Turnos cargados por el local

- **CA-14** — Dado un turno cargado a mano / Cuando se carga, se cancela o llega el momento del recordatorio / Entonces no
  sale ningún email, y el botón para escribirle por WhatsApp sigue como hoy.

### Que lleguen una vez y no molesten

- **CA-15** — Dado un mismo aviso / Cuando dos procesos intentan mandarlo a la vez, o la tarea programada corre dos veces /
  Entonces sale un solo email.
- **CA-16** — Dado un proveedor de email que falla o no responde / Cuando el local confirma o cancela, o el cliente
  cancela / Entonces el cambio se hace igual y sin error en pantalla.
- **CA-17** — Dado un aviso que no pudo salir / Cuando corre la tarea siguiente / Entonces se reintenta mientras el turno
  no haya empezado y el aviso siga siendo cierto. Si el turno cambió, sale solo el aviso de cómo quedó.
- **CA-18** — Dado el tope diario de emails (100 en total) / Cuando ya salieron 70 en el día / Entonces los avisos esperan
  y los que quedan se reservan para los códigos de registro y de recuperación.
- **CA-19** — Dado un pedido a la tarea programada que no viene de Vercel / Entonces se rechaza y no sale ningún email.
- **CA-20** — Dada una copia de prueba de la web, sin email configurado / Cuando corre la tarea / Entonces no manda nada
  ni marca avisos como enviados (hoy comparte la base con la web publicada).
- **CA-21** — Dado un local suspendido / Entonces no salen recordatorios de sus turnos.
- **CA-22** — Dados los turnos que ya existían al publicar / Entonces no salen avisos por cambios anteriores; los
  confirmados sí reciben su recordatorio si todavía no pasó el momento.

### Contenido

- **CA-23** — Dado cualquier aviso / Entonces usa las palabras del rubro del local, la hora de Argentina, trae el link al
  WhatsApp del local si es para el cliente, y aclara que ese email no se responde.

## Cómo salen a tiempo y qué cuesta

Revisado el 2026-12-27 en la documentación de cada servicio.

- Los avisos de cambios salen en el momento. Los recordatorios, los vencimientos y los reintentos necesitan una **tarea
  programada, una vez por hora de 9 a 21**.
- **Vercel:** el plan gratis la permite con
  [Schedules](https://vercel.com/docs/schedules/limits) (hasta una vez cada 15 minutos; puede demorar 15 minutos). Está en
  versión beta y sus límites pueden cambiar. Los [Cron Jobs](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)
  anteriores corren una sola vez por día en ese plan: serían el plan B, con recordatorios menos puntuales.
- **Resend:** el plan gratis incluye [100 emails por día y 3.000 por mes](https://resend.com/pricing). Con dos emails por
  turno (confirmación y recordatorio), 70 avisos alcanzan para unos **35 turnos por día entre todos los locales**. El plan
  siguiente cuesta US$ 20 por mes e incluye 50.000 por mes, sin tope diario.
- **Descartado:** dejar cada recordatorio programado en Resend al confirmar. No necesita la tarea, pero si falla el pedido
  de anularlo, le llega el recordatorio a alguien con el turno cancelado. La tarea mira el estado real antes de mandar.

## Reglas que toca

- **6.3 — la contradice.** Dice "sin procesos ni cron permanentes". Necesita la enmienda de abajo.
- **3.5 — hay que aclararla.** Dice que los vencidos se liberan "sin cron". Se siguen liberando al consultar, y además
  cuando corre la tarea.
- **3.1** — los avisos al local nunca cruzan locales ni profesionales (CA-11 a CA-13).
- **3.6** — el recordatorio llega cuando todavía se puede cancelar (CA-6, CA-7, CA-10).
- **3.8** — todo en hora de Argentina.
- **3.9** — los turnos cargados por el local quedan sin avisos (CA-14).
- **4.2** — los avisos comparten el tope diario y no pueden dejar sin cupo a los códigos (CA-18).
- **5.3** — lo que haga falta guardar va en una migración nueva.
- **5.4** — no se piden datos nuevos, pero el email del cliente y el del personal pasan a usarse también para avisos. Se
  actualiza la política de privacidad, que sigue siendo borrador (2.4), y el texto del panel.

### Enmienda propuesta (la aprueba el dueño junto con la spec, art. 9)

- **3.5:** "Los vencidos se liberan con `releaseExpired()`, sin cron" pasa a "Los vencidos se liberan con
  `releaseExpired()` cada vez que alguien consulta, sin depender de la tarea programada (6.3)".
- **3.10 (nuevo):** "**Avisos por email:** solo sobre un turno propio, nunca publicidad. Un aviso que falla no frena ni
  deshace el cambio del turno. *Por qué:* el email ayuda, pero la agenda es la que manda; y un email de más hace que se
  ignoren los importantes."
- **6.3:** "Pensado para **serverless en Vercel**: sin procesos permanentes. Lo que vence se libera cuando alguien consulta
  (por ejemplo, `releaseExpired()`). Se permite una tarea programada solo para mandar avisos: si un día no corre, las
  reservas y la agenda siguen funcionando bien."
- Versión **4.0.0** (9.3: se da vuelta la parte de "sin cron").

## Textos de UI

Los emails son de texto, sin imágenes. Ejemplo con una barbería:

| Dónde | Texto |
| --- | --- |
| Asunto, confirmado | Turno confirmado en Prueba Filo: viernes 8 de enero, 18:00 |
| Cuerpo, confirmado | Hola Ana. La barbería confirmó tu turno: Corte con Juan, el viernes 8 de enero a las 18:00. Dirección: … Precio: $ 10.000. Ver o cancelar tu turno: … |
| Asunto, recordatorio | Recordatorio: tu turno en Prueba Filo es el viernes 8 de enero, 18:00 |
| Cuerpo, recordatorio | … Si no podés ir, cancelalo antes del jueves 7 de enero a las 18:00 así otra persona usa el horario: … |
| Recordatorio, con menos de 24 horas | … Si no podés ir, avisale a la barbería por WhatsApp: … |
| Asunto, cancelado | La barbería canceló tu turno del viernes 8 de enero, 18:00 |
| Asunto, rechazado | La barbería no pudo tomar tu turno del viernes 8 de enero, 18:00 |
| Asunto, vencido | Tu turno del viernes 8 de enero, 18:00 no se confirmó |
| Cuerpo, vencido | … La barbería no llegó a confirmarlo y el horario se liberó. Podés elegir otro: … |
| Asunto, al local | Ana canceló su turno del viernes 8 de enero, 18:00 |
| Cuerpo, al local | Ana canceló su turno de Corte con Juan, el viernes 8 de enero a las 18:00. El horario ya está libre en la agenda: … |
| Pie, al cliente | Este email es automático, no lo respondas. Para hablar con la barbería: (link de WhatsApp) |
| Pie, al local | Este email es automático, no lo respondas. |
| Panel, personal sin email | Cargá tu email para recuperar tu contraseña y enterarte cuando un cliente cancela. |

## Preguntas abiertas

- [ ] **1.** ¿Cuándo sale el recordatorio? **Recomendado: unas 28 horas antes**, para que quede tiempo de cancelar desde la
      web (3.6) y de ofrecer el horario a otro. A cambio, para un turno de la mañana llega dos noches antes. La otra opción
      es la tarde anterior: más fresco, pero ya no se puede cancelar desde la web.
- [ ] **2.** ¿Se le avisa al local cuando un cliente cancela? **Recomendado: sí**, al profesional del turno, al email que
      cargó en el panel. Hasta ahora ese email servía solo para recuperar la clave.
- [ ] **3.** ¿Se suma un email a los turnos cargados a mano? **Recomendado: no.** Es un dato más para pedir por teléfono,
      nadie lo verifica, y si está mal escrito le llega a un desconocido. Para ellos sigue el botón de WhatsApp.
