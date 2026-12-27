# 005 · Ver los horarios antes de pedir la cuenta

- **Estado:** Implementada <!-- Borrador | Aprobada | Implementada | Descartada -->
- **Fecha:** 2026-12-27
- **Roles afectados:** Cliente (y quien todavía no tiene cuenta)

## Problema

Al tocar "Reservar turno", quien no ingresó va directo a la pantalla de ingreso. Tiene que crear una cuenta, con código
por email, antes de saber si el local tiene un horario que le sirva. Es mucho pedir a alguien que recién llega: muchos se
van sin haber visto la agenda, y el local pierde ese turno.

## Objetivo

Cualquiera elige servicio, profesional, día y horario sin cuenta. La cuenta se pide al final, cuando ya encontró su
horario, y al volver encuentra todo como lo dejó: solo le falta confirmar.

## Fuera de alcance

- Reservar sin cuenta: sigue siendo obligatoria.
- Cambiar los datos que pide el registro o cómo llega el código.
- Recordar en qué paso del registro estaba: si el celular recarga esa pantalla, pide otro código, como hoy. Lo elegido
  del turno no se pierde.
- Seguir la reserva en otro dispositivo.
- Buscar el próximo horario libre entre varios días, o avisar cuando se libera uno.
- Mostrar horarios en la portada del local o en la de la plataforma.
- Arreglar el horario cortado: es la mejora siguiente.

## Historias

- Como **persona sin cuenta**, quiero ver los horarios libres para saber si me sirve antes de registrarme.
- Como **cliente que no ingresó**, quiero no volver a elegir todo después de ingresar.
- Como **admin**, quiero que quien entra a mi página vea mis horarios enseguida para no perder turnos.

## Criterios de aceptación

Cada uno con ID estable; el test que lo prueba lleva el ID en su nombre junto con el número de spec (`it("[005-CA-1] …")`).

### Sin cuenta

- **CA-1** — Dada una persona que no ingresó / Cuando entra a reservar en un local, también desde un servicio puntual /
  Entonces ve los mismos servicios, profesionales, días y horarios que un cliente con sesión, sin pasar por el ingreso.
- **CA-2** — Dada una persona que no ingresó / Cuando mira los horarios / Entonces ve cuáles están libres y cuáles
  ocupados, y nada sobre quién los ocupa ni por qué.
- **CA-3** — Dada una persona que no ingresó / Cuando llega al último paso / Entonces ve el resumen de lo que eligió y,
  en lugar de "Confirmar reserva", puede crear la cuenta o ingresar.
- **CA-4** — Dada una persona que no ingresó / Cuando se intenta reservar igual / Entonces responde 401 y no se crea
  ningún turno ni se ocupa el horario.
- **CA-5** — Dado un local suspendido / Cuando alguien sin cuenta entra a reservar o pide sus horarios / Entonces no ve
  horarios, igual que hoy.

### Lo elegido no se pierde

- **CA-6** — Dado un servicio, un profesional (o "El primero disponible"), un día y un horario elegidos / Cuando la
  persona crea la cuenta, ingresa o recupera la contraseña, aunque pase de una pantalla a otra / Entonces vuelve a ese
  local con todo elegido.
- **CA-7** — Dada una persona que vuelve con todo elegido / Cuando se abre la reserva / Entonces ve el resumen con su
  nombre y su celular, y el turno se crea recién cuando toca "Confirmar reserva".
- **CA-8** — Dado un cliente al que se le venció la sesión mientras elegía / Cuando confirma / Entonces va a ingresar y
  vuelve con todo elegido.
- **CA-9** — Dado un turno a medio elegir / Cuando se arma la dirección para volver / Entonces lleva solo servicio,
  profesional, día y horario, sin datos personales, y nunca sale de la plataforma.

### Si algo cambió mientras tanto

- **CA-10** — Dada una persona que está creando su cuenta / Cuando otra reserva ese mismo horario / Entonces la otra
  puede hacerlo: elegir un horario no lo ocupa.
- **CA-11** — Dado un horario que se ocupó o ya no se ofrece / Cuando la persona vuelve / Entonces se le avisa, sigue
  elegido el servicio, el profesional y el día, y ve los horarios actualizados para elegir otro.
- **CA-12** — Dada una persona que volvió / Cuando el horario se ocupa justo antes de confirmar / Entonces responde 409,
  no se crea el turno y puede elegir otro sin empezar de nuevo.
- **CA-13** — Dado un servicio, un profesional o un día que no existe, ya no se ofrece o es de otro local / Cuando se abre
  la reserva con eso elegido / Entonces se ignora junto con el horario, se conserva el resto y no se revela si existe en
  otro local.

### Lo que sigue igual

- **CA-14** — Dado un cliente que ya tiene un turno activo en ese local, o una conexión que ya hizo 3 reservas en la
  hora / Cuando vuelve de ingresar y confirma / Entonces se rechaza como hoy, con el mismo mensaje.
- **CA-15** — Dada una reserva hecha así / Cuando se confirma / Entonces los 15 minutos para mandar el WhatsApp empiezan
  en ese momento, no cuando eligió el horario.

## Reglas que toca

No contradice ningún artículo: **no necesita enmienda**.

- **2.1** — el último paso se diseña primero para el celular.
- **2.3** — mismo camino y mismo orden. No se agrega un paso obligatorio: la cuenta pasa del principio al final.
- **3.1** — lo elegido se busca siempre dentro del local de la página (CA-13).
- **3.2** — el horario lo protege la base al confirmar (CA-10, CA-12).
- **3.5** — la espera de 15 minutos arranca al reservar (CA-15).
- **4.7** — no se revela quién ocupa un horario ni si algo existe en otro local (CA-2, CA-13).
- **5.4** — a quien mira sin cuenta no se le pide ni se le guarda ningún dato personal (CA-9).
- **8.1** — el tope de reservas por conexión no cambia (CA-14).

## Textos de UI

| Dónde | Texto |
| --- | --- |
| Bajo el título, sin sesión | Mirá los horarios y elegí el tuyo. La cuenta te la pedimos al final. |
| Último paso, sin sesión | Para reservar necesitás una cuenta. Lo que elegiste no se pierde, pero el horario queda reservado recién cuando confirmás. |
| Botón principal | Crear cuenta y seguir |
| Botón secundario | Ya tengo cuenta |
| Al volver, todo sigue libre | Ya casi está. Revisá los datos y confirmá tu turno. |
| Al volver, el horario se ocupó | El horario de las 15:00 ya no está disponible. Elegí otro. |
| Al volver, algo ya no se ofrece | Algo de lo que elegiste ya no está disponible. Revisalo y seguí. |

## Preguntas abiertas

Respondidas por el dueño el 2026-12-27, con las dos recomendaciones.

- [x] **1.** ¿Se guarda el horario mientras la persona crea la cuenta? **No.** Si se guardara, cualquiera
      podría llenar la agenda de un local sin dejar ni un email. Como mucho, alguien pierde el horario y elige otro.
- [x] **2.** ¿Quien no tiene cuenta ve también los horarios ocupados, tachados? **Sí**, como los ve hoy un
      cliente. Muestra que el local trabaja y se entiende por qué falta un horario. A cambio, cualquiera, también otro
      local, puede ver qué tan llena está la agenda.
