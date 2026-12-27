# 006 · Horario cortado

- **Estado:** Implementada <!-- Borrador | Aprobada | Implementada | Descartada -->
- **Fecha:** 2026-12-27
- **Roles afectados:** Admin / Barbero / Cliente (y quien mira los horarios sin cuenta)

## Problema

Cada día tiene una sola apertura y un solo cierre. Un local que atiende de 9 a 13 y de 16 a 20 tiene que cargar de 9 a
20, y la web ofrece turnos a la hora de la siesta. Para evitarlo hay que bloquear el mediodía a mano, día por día, y si
un día se olvida, alguien reserva con el local cerrado. Tampoco se puede cargar la hora de almuerzo de un profesional.

## Objetivo

El admin carga el corte una vez, para el local o para un profesional, y la web y el panel dejan de ofrecer turnos en ese
rato.

## Fuera de alcance

- Feriados, vacaciones y horarios especiales para una fecha: para eso están los bloqueos.
- Cargar turnos a mano durante el corte: es fuera del horario de atención, y la 004 ya decidió que no se puede.
- Atender después de medianoche.
- Que el barbero cambie su propio horario: lo sigue cargando el admin.
- Mover, cancelar o avisar solo a los clientes cuando cambia el horario.
- Borrar los bloqueos que un local haya hecho para tapar el mediodía: se sacan desde la agenda, como hoy.

## Historias

- Como **admin**, quiero cargar mañana y tarde por separado para que nadie reserve con el local cerrado.
- Como **admin** de un local que no cierra, quiero que cada profesional tenga su propio corte para que se turnen.
- Como **cliente**, quiero ver el horario real del local para saber cuándo ir.

## Criterios de aceptación

Cada uno con ID estable; el test que lo prueba lleva el ID en su nombre junto con el número de spec (`it("[006-CA-1] …")`).
Salvo que diga otra cosa, los ejemplos usan un local de 9 a 13 y de 16 a 20 con turnos cada 30 minutos.

### Cargar el corte

- **CA-1** — Dado un día abierto, del local o de un profesional con horario propio / Cuando el admin le agrega un corte y
  guarda / Entonces quedan las dos franjas y se ven igual al volver a entrar; los demás días no cambian.
- **CA-2** — Dado un día con corte / Cuando el admin lo quita y guarda / Entonces queda una sola franja, desde la primera
  apertura hasta el último cierre.
- **CA-3** — Dado un día con corte / Cuando el admin copia ese horario a los demás días marcados / Entonces se copian las
  dos franjas; y al copiar un día sin corte, los demás quedan sin corte.
- **CA-4** — Dada una franja que cierra antes de abrir, dos franjas que se pisan, se tocan o están en otro orden, más de
  dos franjas en un día, o una hora que no coincide con la unidad de agenda / Cuando se intenta guardar / Entonces
  responde 400, dice qué día está mal y no se guarda nada.

### Qué horarios se ofrecen

- **CA-5** — Dado el local del ejemplo / Cuando alguien mira los horarios en la web, con o sin cuenta / Entonces ve los de
  la mañana y los de la tarde, y ninguno que empiece durante el corte.
- **CA-6** — Dado un servicio de 60 minutos / Cuando se miran los horarios / Entonces el último de la mañana es 12:00, el
  primero de la tarde es 16:00 y el último es 19:00: un turno entra completo en una franja o no se ofrece.
- **CA-7** — Dado un servicio que no entra en ninguna de las dos franjas / Cuando se miran los horarios / Entonces ese día
  no ofrece ninguno para ese servicio.
- **CA-8** — Dado un horario del corte, o uno que lo pisaría / Cuando se intenta reservar igual en la web / Entonces
  responde 400 y no se crea el turno.
- **CA-9** — Dado el panel / Cuando el local carga un turno a mano / Entonces se le ofrecen los mismos horarios de mañana
  y de tarde, y cargar uno durante el corte o que lo pise responde 400.

### Local y profesionales

- **CA-10** — Dado un profesional sin horario propio / Cuando el local agrega un corte / Entonces el profesional también
  lo tiene.
- **CA-11** — Dado un profesional con horario propio de 11 a 18, sin corte / Cuando el local corta de 13 a 16 / Entonces
  atiende de 11 a 13 y de 16 a 18.
- **CA-12** — Dado un local de 9 a 20 sin corte y un profesional que corta de 13 a 14 / Cuando se miran los horarios /
  Entonces a las 13 no se ofrece él pero sí los demás, también con "El primero disponible".
- **CA-13** — Dados un local y un profesional con cortes distintos / Cuando se miran los horarios / Entonces se ofrece solo
  lo que está dentro del horario de los dos.

### Bloqueos

- **CA-14** — Dado un día con corte / Cuando el local bloquea desde la mañana hasta la tarde, por ejemplo de 12 a 17 o el
  día entero / Entonces se bloquea todo ese rato de una sola vez.
- **CA-15** — Dado un día con corte / Cuando un bloqueo empieza o termina durante el corte / Entonces responde 400 y el
  mensaje dice las dos franjas de atención.

### Turnos ya dados

- **CA-16** — Dado un turno activo a las 14 / Cuando el local agrega un corte de 13 a 16 / Entonces el turno sigue en pie,
  se ve en la agenda y en "Mis turnos", y se puede confirmar, cancelar y marcar la asistencia como cualquier otro.
- **CA-17** — Dados turnos activos que todavía no empezaron / Cuando el admin cambia el horario del local o de un
  profesional y alguno ya no entra completo en el horario nuevo / Entonces el cambio se guarda y se le avisa cuántos son
  y qué días. Cuentan solo los turnos de quienes cambiaron de horario; si no queda ninguno afuera, o si guardó otra cosa,
  no hay aviso.
- **CA-18** — Dada una persona que eligió las 14 y está creando su cuenta / Cuando el local agrega el corte y ella vuelve /
  Entonces se le avisa que ese horario ya no está y elige otro sin empezar de nuevo (005).

### Lo que ya está cargado

- **CA-19** — Dado un local o un profesional con el horario cargado antes de este cambio / Cuando se publica / Entonces
  sigue con el mismo horario y los mismos turnos ofrecidos, sin que nadie tenga que volver a cargarlo.
- **CA-20** — Dado un local con corte / Cuando alguien entra a su página o el admin mira a un profesional con corte /
  Entonces el horario dice las dos franjas, y los días seguidos con el mismo horario se muestran juntos.

### Aislamiento

- **CA-21** — Dado un profesional de otro local / Cuando un admin intenta cambiarle el horario / Entonces responde 404 y
  no cambia nada; y el aviso de turnos afuera nunca cuenta los de otro local.

## Reglas que toca

No contradice ningún artículo: **no necesita enmienda**.

- **2.1** — la pantalla de Configuración se diseña primero para el celular: la segunda franja va debajo de la primera.
- **2.3** — reservar sigue igual, sin pasos nuevos.
- **3.1** — aislamiento entre locales (CA-21).
- **3.2** — la protección contra reservas dobles no cambia.
- **3.3** — el horario del profesional se sigue recortando al del local, ahora con cortes (CA-10 a CA-13).
- **3.4** — "El primero disponible" reparte entre quienes atienden a esa hora (CA-12).
- **3.8** — todo en hora de Argentina.
- **3.9** — los turnos cargados por el local también respetan el corte (CA-9).
- **4.6** — las franjas se validan con Zod (CA-4).

## Textos de UI

| Dónde | Texto |
| --- | --- |
| Configuración, día sin corte | Agregar corte |
| Configuración, día con corte | Quitar corte |
| Al agregar el corte | Propone de 13:00 a 16:00 si entra en el horario de ese día; si no, deja las horas vacías |
| Página del local | Lunes a Viernes 09:00 a 13:00 y 16:00 a 20:00 |
| Aviso, un turno | Datos guardados. Quedó 1 turno fuera del nuevo horario: lunes 4 de enero. Sigue en pie; si no podés atenderlo, cancelalo desde la agenda. |
| Aviso, varios | Datos guardados. Quedaron 3 turnos fuera del nuevo horario: lunes 4 y martes 5 de enero. Siguen en pie; si no podés atenderlos, cancelalos desde la agenda. |
| Aviso, más de cinco días | … lunes 4, martes 5, miércoles 6, jueves 7, viernes 8 de enero y 3 días más. … |
| Error: franjas | Lunes: la segunda franja tiene que empezar después de que termina la primera |
| Error: más de dos franjas | Lunes: se pueden cargar hasta dos franjas por día |
| Error: bloqueo | El bloqueo tiene que empezar y terminar dentro del horario de atención (09:00 a 13:00 y 16:00 a 20:00) |

## Preguntas abiertas

Respondidas por el dueño el 2026-12-27, con las tres recomendaciones.

- [x] **1.** Si un servicio largo no llega a terminar antes del corte, ¿se ofrece igual? **No**, como ya pasa con el
      cierre. A cambio, un servicio de 5 horas no se puede reservar en un día de 9 a 13 y de 16 a 20 (CA-6, CA-7).
- [x] **2.** Si al cambiar el horario quedan turnos ya dados afuera, ¿se avisa al admin? **Sí**, y los turnos siguen en
      pie (CA-16, CA-17).
- [x] **3.** ¿Alcanza con un corte por día? **Sí.** Cubre el cierre del mediodía y deja la pantalla simple en el celular.
      Un segundo corte ocasional se resuelve con un bloqueo (CA-4).
