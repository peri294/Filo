# 004 · Turnos cargados por el local

- **Estado:** Implementada <!-- Borrador | Aprobada | Implementada | Descartada -->
- **Fecha:** 2026-12-24
- **Roles afectados:** Admin / Barbero (y Cliente, que ve ese horario ocupado)

## Problema

Mucha gente pide turno por teléfono, por WhatsApp o pasando por la puerta. Hoy el local no puede anotar esos turnos:
solo puede bloquear el horario. El bloqueo no guarda quién viene ni para qué servicio, no se puede marcar si vino y no
cuenta en las métricas. El local termina llevando dos agendas.

## Objetivo

Desde el panel, el local anota en segundos un turno para alguien que no tiene cuenta. Queda en la misma agenda que los
de la web, ocupa el horario y cuenta en las métricas.

## Fuera de alcance

- Editar o mover un turno: se cancela y se carga de nuevo.
- Turnos fuera del horario de atención o más allá de los días que el local tiene abiertos para reservar.
- Turnos que se repiten (por ejemplo, todos los martes).
- "El primero disponible" al cargar: el local ya ve su agenda y elige quién atiende.
- Cambiar el precio en un turno puntual.
- Notas o comentarios sobre el cliente (5.4).
- Ficha o lista de clientes del local, y unir estos turnos con la cuenta de alguien.
- Avisos automáticos y recordatorios: van en otra spec.
- Convertir en turnos los bloqueos que ya existen.

## Historias

- Como **barbero**, quiero anotar al que me llama para no llevar un cuaderno aparte.
- Como **admin**, quiero cargar un turno a cualquiera de mis profesionales para atender el teléfono por todos.
- Como **admin**, quiero que esos turnos cuenten en las métricas para saber cuánto trabajó de verdad el local.

## Criterios de aceptación

Cada uno con ID estable; el test que lo prueba lleva el ID en su nombre junto con el número de spec (`it("[004-CA-1] …")`).

### Cargar el turno

- **CA-1** — Dado un horario libre / Cuando el local carga un turno con servicio, profesional, día, horario y nombre /
  Entonces queda confirmado en la agenda, sin vencimiento, con el precio actual del servicio y marcado como "Cargado por
  el local".
- **CA-2** — Dado el formulario / Cuando se deja el celular vacío / Entonces el turno se carga igual; y cuando se escribe
  uno, se guarda en el formato de siempre o, si no es válido, responde 400 y no se carga nada.
- **CA-3** — Dado un nombre vacío o de más de 60 letras, o una fecha u hora inválida / Cuando se intenta cargar /
  Entonces responde 400 y no se carga nada.
- **CA-4** — Dado un barbero / Cuando carga un turno / Entonces solo puede hacerlo en su propia agenda; el admin, en la de
  cualquier profesional activo de su local.
- **CA-5** — Dado un profesional o un servicio de otro local, o la agenda de otro barbero / Cuando se intenta cargar un
  turno ahí / Entonces responde 404, sin revelar que existe, y no se carga nada.

### Horarios

- **CA-6** — Dado un turno cargado por el local / Cuando un cliente mira los horarios en la web / Entonces ese horario
  aparece ocupado durante todo lo que dura el servicio.
- **CA-7** — Dado un horario con un turno (también uno pendiente de confirmar) o un bloqueo / Cuando el local intenta
  cargar otro encima / Entonces responde 409 y no se carga nada.
- **CA-8** — Dados un cliente en la web y el local / Cuando piden el mismo horario al mismo tiempo / Entonces uno solo se
  lo queda y el otro recibe el error de horario ocupado.
- **CA-9** — Dado el día de hoy / Cuando el local carga un turno / Entonces puede elegir cualquier horario del día, sin
  anticipación mínima y aunque ya haya empezado o pasado; un día anterior responde 400.
- **CA-10** — Dado un horario fuera de la atención de ese profesional, un servicio que termina después del cierre o un día
  que el local no tiene abierto para reservar / Cuando se intenta cargar / Entonces responde 400.

### Límites de los clientes

- **CA-11** — Dada una persona que ya tiene un turno activo en el local / Cuando el local le carga otro / Entonces se
  carga; y un turno cargado por el local no le impide a nadie reservar en la web.
- **CA-12** — Dado un local que carga muchos turnos seguidos / Cuando un cliente reserva desde el wifi del local /
  Entonces los cargados por el local no gastan sus 3 reservas por hora.

### Después de cargarlo

- **CA-13** — Dado un turno cargado por el local / Cuando ya empezó / Entonces se marca "Vino" o "No vino" como en
  cualquier otro.
- **CA-14** — Dado un turno cargado por el local / Cuando el local lo cancela, incluso ya empezado si se cargó por error
  y todavía no se marcó la asistencia / Entonces queda cancelado y el horario se libera.
- **CA-15** — Dado un turno cargado con celular / Cuando el local toca el botón de WhatsApp / Entonces se abre el mensaje
  a esa persona ya escrito con servicio, profesional, día y hora; sin celular, el botón no aparece.
- **CA-16** — Dado un celular que también es de una cuenta de cliente / Cuando el local carga un turno con él / Entonces
  el turno no aparece en "Mis turnos" de esa cuenta y el panel no dice que la cuenta existe.

### Métricas

- **CA-17** — Dado un turno cargado por el local / Cuando se miran las métricas / Entonces cuenta en turnos, ingresos,
  cancelaciones, ausencias, servicios, profesionales, días y horas igual que uno de la web.
- **CA-18** — Dados turnos cargados con celular / Cuando se cuentan los clientes / Entonces cada celular es una persona,
  no se suma de nuevo si ya tiene turnos de la web en ese local en el período, y es recurrente si ese celular ya había
  tenido un turno ahí antes.
- **CA-19** — Dados turnos cargados sin celular / Cuando se cuentan los clientes / Entonces no suman a clientes, nuevos ni
  recurrentes, y la pantalla dice cuántos turnos quedaron afuera de esa cuenta.

## Reglas que toca

- **3.2 y 8.1 — se aclararon.** Tal como estaban escritas alcanzaban a cualquier turno (ver la enmienda).
- **3.5** — la espera de 15 minutos es para reservas de la web. El local ya habló con la persona: su turno nace
  confirmado (ver la enmienda).
- **2.1 y 2.3** — se carga desde el celular en una sola pantalla. Reservar en la web sigue igual.
- **3.1** — aislamiento entre locales y entre barberos (CA-4, CA-5).
- **3.2** — el horario lo protege la base, igual que en la web (CA-7, CA-8).
- **3.3** — se respeta el horario del profesional (CA-10).
- **3.6** — esta persona no tiene cuenta: para cancelar habla con el local.
- **3.7** — asistencia sin cambios (CA-13).
- **4.6** — los datos se validan con Zod (CA-2, CA-3).
- **4.7** — no se revela si un celular tiene cuenta (CA-16).
- **5.3** — el cambio de la base va en una migración nueva; los turnos existentes quedan iguales.
- **5.4** — se guarda solo el nombre y, si lo dan, el celular, sin notas. El borrador de privacidad pasa a decir que el
  local también puede cargar esos datos.

### Enmienda (aprobada por el dueño el 2026-12-26, art. 9; va en el mismo cambio, 9.2)

- **3.9** (nuevo): "**Turnos cargados por el local.** El personal puede cargar turnos a personas sin cuenta. Nacen
  confirmados y no cuentan para el turno activo por cliente (3.2), la espera del pago en efectivo (3.5) ni el tope de
  reservas por IP (8.1), que son para reservas de la web. La protección contra reservas dobles vale igual."
  *Por qué:* esos límites frenan abusos de desconocidos; acá el local ya habló con la persona y decide sobre su agenda.
- Versión **3.1.0** (9.3: agrega un principio, no quita ni invierte ninguno).

## Textos de UI

"Profesional" cambia según el rubro (002).

| Dónde | Texto |
| --- | --- |
| Título del formulario, en el día que se está mirando | Cargar turno |
| Ayuda | Para quien te llama, te escribe o pasa por el local. Queda confirmado. |
| Campos | Servicio · Profesional · Horario · Nombre · Celular (opcional) |
| Botón | Cargar turno |
| Al cargarlo | Turno de Rosa cargado a las 09:00. |
| Sin horarios | No quedan horarios libres para ese servicio este día. |
| Marca en la agenda | Cargado por el local |
| WhatsApp | Hola Ana! Te anoté un turno: Corte con Juan el sábado 26 de diciembre a las 15:00. |
| Métricas | 4 turnos sin celular no cuentan como clientes. |
| Error: nombre | Ingresá el nombre (hasta 60 letras) |
| Error: celular | Ingresá un celular válido con código de área, o dejalo vacío |
| Error: ocupado | Ese horario ya está ocupado. Elegí otro. |
| Error: día anterior | No se pueden cargar turnos en días que ya pasaron |
| Error: fuera de horario | Ese horario no está disponible para ese profesional |
| Error: día no abierto | Ese día no se puede reservar |

## Preguntas abiertas

Respondidas por el dueño el 2026-12-26, con las tres recomendaciones.

- [x] **1.** ¿El celular es obligatorio? **No, es opcional.** Quien pasa por la puerta no siempre lo quiere dar. A
      cambio, sin celular no hay WhatsApp y esa persona no se cuenta como cliente en las métricas.
- [x] **2.** ¿Se pueden anotar turnos de hoy que ya pasaron? **Sí, solo los de hoy.** Así el local puede
      anotar a la tarde a quien atendió a la mañana sin turno, y las métricas quedan completas.
- [x] **3.** ¿Se aprueba la enmienda 3.1.0? **Sí.** Sin ella, el local no podría cargar dos turnos a la misma
      persona ni más de tres por hora.
