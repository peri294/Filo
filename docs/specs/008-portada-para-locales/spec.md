# 008 · Portada para locales

- **Estado:** Implementada <!-- Borrador | Aprobada | Implementada | Descartada -->
- **Fecha:** 2026-12-28
- **Roles afectados:** Dueño de un local que todavía no usa Filo / Cliente / Admin / Barbero

## Problema

El inicio de Filo le habla sobre todo al cliente que quiere reservar, que casi nunca pasa por ahí: entra por el link de su
local. Al dueño de un local que quiere saber qué es Filo le dedica un renglón y el botón "Entrar al panel", que no le
sirve porque todavía no tiene usuario. No ve cómo es ni tiene a quién escribirle.

## Objetivo

Quien tiene un local entiende en menos de un minuto qué es Filo, ve cómo queda y puede escribir para sumarse. Quien ya usa
Filo (cliente o personal) sigue encontrando su entrada en el mismo lugar.

## Fuera de alcance

- Que un local se dé de alta solo: lo sigue creando el superadmin.
- Un local de prueba navegable, con turnos de mentira (pregunta 1).
- Un formulario de contacto: guardaría datos de desconocidos y habría que protegerlo del spam. Se escribe por WhatsApp.
- Un listado o buscador de los locales que usan Filo.
- Testimonios, cantidad de locales o cualquier cifra: hoy no hay reales y no se inventan.
- Cobrar, planes y medios de pago.
- Medir visitas, blog, publicidad y redes.
- Cambiar los textos legales, el nombre "Filo" o la dirección de la web: son pendientes del dueño. La portada toma el
  nombre y la dirección de la configuración, así que cambiarlos después no obliga a rehacerla.

## Qué muestra, de arriba hacia abajo

1. **Presentación:** qué es Filo en una frase, para barberías, peluquerías y centros de estética, y el botón para escribir.
2. **Así se ve:** los tres ejemplos de CA-3.
3. **Qué resuelve:** solo lo que ya funciona hoy (CA-5).
4. **Cómo se empieza:** tres pasos, con el alta a cargo de Filo.
5. **Contacto:** otra vez el botón para escribir.
6. **¿Ya usás Filo?:** entradas a "Mis turnos" y al panel. También siguen en el encabezado.

Se diseña primero para el celular (2.1). Es la misma dirección de hoy, el inicio (`/`); no se suma otra página.

## Historias

- Como **dueño de un local**, quiero ver cómo queda la reserva y la agenda para saber si me sirve.
- Como **dueño de un local**, quiero escribirle a alguien sin llenar un formulario.
- Como **cliente**, si caigo en el inicio, quiero encontrar mis turnos o entender cómo reservo.
- Como **admin o barbero**, quiero seguir entrando al panel desde el inicio.

## Criterios de aceptación

Cada uno con ID estable; el test que lo prueba lleva el ID en su nombre junto con el número de spec (`it("[008-CA-1] …")`).

### Presentación y ejemplo

- **CA-1** — Dada una persona sin sesión / Cuando abre el inicio / Entonces el título principal le habla a quien tiene un
  local, y el texto nombra los tres rubros.
- **CA-2** — Dado el inicio / Entonces usa "local" y "profesional", y nunca nombra un solo rubro como si fuera el único.
- **CA-3** — Dado el inicio / Entonces muestra tres ejemplos: la página del local con sus servicios, la elección del
  horario y la agenda del panel.
- **CA-4** — Dados los ejemplos / Entonces dicen a la vista que son de ejemplo, con un local, personas y precios inventados,
  y no salen de la base: se ven igual aunque no haya ningún local cargado o se borre "Prueba Filo".
- **CA-5** — Dado el inicio / Entonces lo que promete son solo estas funciones ya publicadas: reservas desde un link
  propio, agenda por profesional, turnos anotados a mano, horario cortado, confirmación por WhatsApp, avisos y recordatorios
  por email, y métricas.
- **CA-6** — Dado el inicio / Entonces no muestra testimonios, cantidad de locales ni precio del servicio (pregunta 3).

### Contacto

- **CA-7** — Dado un WhatsApp de contacto configurado / Cuando la persona toca "Escribinos por WhatsApp" / Entonces se abre
  WhatsApp con ese número y un mensaje ya escrito, que puede cambiar antes de mandarlo.
- **CA-8** — Dado un número escrito de cualquiera de las formas que ya acepta Filo ("11 2345 6789", "+54 9 11…") / Entonces
  el link sale bien armado.
- **CA-9** — Dado que no hay WhatsApp de contacto, o que es inválido / Cuando se abre el inicio / Entonces la página anda
  igual, sin botón de contacto ni un link roto.
- **CA-10** — Dado el inicio / Entonces el WhatsApp de contacto nunca es el celular con el que entra el superadmin tomado
  por defecto: sale solo si alguien lo cargó a propósito.

### Quienes ya usan Filo

- **CA-11** — Dado el inicio / Entonces hay una entrada a "Mis turnos" y otra al panel, y al cliente le dice que para
  reservar tiene que entrar al link de su local.
- **CA-12** — Dadas las páginas de los locales, la cuenta y el panel / Entonces no cambian.

### Al compartir el link

- **CA-13** — Dado el link del inicio / Cuando se comparte por WhatsApp o aparece en un buscador / Entonces el título y la
  descripción le hablan a quien tiene un local. Los links de cada local se siguen viendo como hoy.

A mano, antes de publicar: se lee sin desplazarse de costado en un celular de 360 px, y se recorre con teclado y lector de
pantalla (los ejemplos tienen descripción en texto).

## Reglas que toca

No contradice ninguna: no necesita enmienda.

- **1.1 y 1.3** — nombra los tres rubros y usa "local" y "profesional" (CA-1, CA-2).
- **1.2** — presenta el producto; no suma una función fuera de los turnos.
- **2.1 y 2.2** — primero el celular, en español rioplatense y sin jerga.
- **2.3** — no agrega pasos a la reserva.
- **2.4** — los términos y la privacidad siguen siendo borradores. La portada no los presenta como definitivos.
- **3.1** — no muestra datos de ningún local (CA-4).
- **5.4** — no pide ni guarda datos de quien consulta: la charla queda en WhatsApp.
- **5.5** — el número va en la configuración del sitio, no en el repo.
- **8.2** — el WhatsApp de contacto de Filo es aparte del de cada local, al que siguen yendo las confirmaciones.

## Textos de UI

| Dónde | Texto |
| --- | --- |
| Título | Los turnos de tu local, desde un solo link |
| Bajada | Turnos online para barberías, peluquerías y centros de estética. Tus clientes reservan solos y vos ves todo en una agenda. |
| Botón de contacto | Escribinos por WhatsApp |
| Mensaje ya escrito | Hola, tengo un local y quiero saber más sobre Filo. |
| Ejemplos, título | Así se ve |
| Ejemplos, aclaración | Ejemplo con datos inventados |
| Pies de los ejemplos | Tu página, con tus servicios y precios · Tus clientes eligen día y horario · Vos ves la agenda de cada profesional |
| Qué resuelve, título | Todo lo que necesitás para dar turnos |
| Reservas | Tus clientes ven los horarios libres y reservan a cualquier hora, sin escribirte para preguntar. |
| Agenda | Cada profesional tiene su agenda y sus horarios, también con corte al mediodía. |
| Turnos a mano | Si alguien te llama o pasa por el local, anotás el turno vos y ese horario deja de ofrecerse. |
| Confirmación | El pedido te llega por WhatsApp y vos decidís si lo confirmás. |
| Recordatorios | A quien reserva online le llega un email para recordarle el turno. |
| Métricas | Ves cuántos turnos tuviste, qué servicios se piden más y cuántos faltaron. |
| Cómo se empieza | 1. Nos escribís y creamos la página de tu local. 2. Cargás tus servicios, profesionales y horarios. 3. Compartís tu link y empezás a recibir turnos. |
| Quienes ya usan Filo | ¿Ya usás Filo? · Para reservar, entrá al link de tu local. · Ver mis turnos · Entrar al panel |
| Descripción al compartir | Turnos online para barberías, peluquerías y centros de estética. Tus clientes reservan solos y vos ves todo en una agenda. |

"Filo" sale siempre del nombre configurado, también en el mensaje de WhatsApp.

## Preguntas abiertas

- [x] **1.** ¿Cómo se muestra el ejemplo? **Tres pantallas de muestra dentro de la portada** (recomendado; dueño,
      2026-12-28), con datos inventados. Un local de prueba navegable convence más, pero hay que mantenerlo, limpiarlo y evitar que alguien
      reserve ahí creyendo que es real. Se puede sumar después.
- [x] **2.** ¿Por dónde te contactan? **WhatsApp** (recomendado; dueño, 2026-12-28), con un número que el dueño acepte hacer público (puede ser
      una línea aparte). El número se carga en Vercel, no se escribe acá.
- [x] **3.** ¿Se muestra el precio? **No por ahora** (recomendado; dueño, 2026-12-28), y se conversa por WhatsApp. Cuando haya uno definido se
      suma con un cambio chico.
