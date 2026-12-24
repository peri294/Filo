# 002 · Rubros: barbería, peluquería y estética

- **Estado:** Implementada <!-- Borrador | Aprobada | Implementada | Descartada -->
- **Fecha:** 2026-12-23
- **Roles afectados:** Cliente / Admin / Barbero / Superadmin

## Problema

Todas las pantallas hablan de "barbería" y "barbero", y muestran una tijera. Una peluquería o un centro de estética
que use la plataforma hoy le muestra a sus clientes textos de otro negocio: "Escribir al barbero", "Cancelado por la
barbería". Así no se les puede ofrecer.

## Objetivo

Cada local tiene un rubro (barbería, peluquería o centro de estética) y sus pantallas usan las palabras y el ícono de
ese rubro. Las páginas de la plataforma, que son de todos, usan palabras neutras. Una barbería no nota ningún cambio
en su página.

## Fuera de alcance

- Logo, fotos y colores por local.
- Que cada profesional haga solo algunos servicios.
- Cabinas o equipos compartidos, tiempo entre turnos y paquetes de sesiones.
- Más de un turno activo por cliente (3.2 sigue igual).
- Venta de insumos (1.2) y Mercado Pago (8.3).
- Renombrar el código, la base o las direcciones (`Barber`, `/api/panel/barberos`, `?barbero=`): 1.3.
- Otros rubros: necesitan una enmienda (1.1).

## Historias

- Como **cliente** de un centro de estética, quiero que la página hable de mi centro y sus profesionales para saber que
  estoy en el lugar correcto.
- Como **admin** de una peluquería, quiero que mi página y mi panel digan "peluquería" para mostrársela a mis clientes.
- Como **superadmin**, quiero elegir el rubro al dar de alta un local para que arranque con los textos correctos.

## Criterios de aceptación

Cada uno con ID estable; el test que lo prueba lleva el ID en su nombre junto con el número de spec.

- **CA-1** — Dado el superadmin / Cuando da de alta un local eligiendo barbería, peluquería o centro de estética /
  Entonces el local queda guardado con ese rubro.
- **CA-2** — Dado un alta o un cambio de configuración / Cuando falta el rubro o no es uno de los tres / Entonces
  responde 400 con "Elegí el rubro del local" y no se guarda nada.
- **CA-3** — Dado un local creado antes de este cambio / Cuando se aplica la migración / Entonces queda como barbería.
- **CA-4** — Dado el admin de un local / Cuando cambia el rubro en Configuración / Entonces cambia solo el de su local
  y los turnos, servicios y profesionales quedan igual.
- **CA-5** — Dada una peluquería o un centro de estética / Cuando se arma cualquier texto de su página, su panel o un
  error de reserva / Entonces usa las palabras de su rubro y ninguno dice "barbería" ni "barbero".
- **CA-6** — Dada una barbería / Cuando se arman esos mismos textos / Entonces son iguales a los de hoy.
- **CA-7** — Dado un cliente con turnos en locales de distinto rubro / Cuando mira "Mis turnos" / Entonces cada turno
  usa las palabras de su local (por ejemplo, "Cancelado por la barbería" en uno y "Cancelado por el centro de estética"
  en el otro).
- **CA-8** — Dadas las páginas de la plataforma (inicio, ingreso, registro, "Mis turnos", ingreso al panel y
  superadmin) / Cuando se muestran / Entonces hablan de "local" y "profesional", y solo nombran los rubros los tres
  juntos.

## Reglas que toca

- **1.1 — la contradecía.** Decía que la plataforma es para barberías. Se enmendó (ver abajo).
- **1.3** — en pantalla, las palabras del rubro; en el código y la base, los nombres actuales.
- **2.2** — textos en rioplatense, claros y con el género bien puesto ("este centro de estética", "esta peluquería").
- **2.3** — reservar sigue teniendo los mismos pasos.
- **3.1** — el rubro se cambia solo en el local del admin que lo pide (CA-4).
- **4.6** — el rubro se valida con Zod (CA-2).
- **5.3** — el campo nuevo va en una migración nueva (CA-3).
- **5.4** — esta spec no agrega ningún campo donde anotar datos de salud.
- **2.4** — los textos de términos y privacidad pasan a palabras neutras y siguen siendo borradores.

### Enmienda (aprobada por el dueño el 2026-12-23, art. 9; va en el mismo cambio, 9.2)

- **1.1** pasa de "barberías" a "locales de belleza": barberías, peluquerías y centros de estética. Otro tipo de
  negocio necesita otra enmienda.
- **1.3** (nuevo): vocabulario. "Barbería" y "barbero" valen para cualquier local y profesional; cada local usa en
  pantalla las palabras de su rubro; el código y la base no se renombran.
- **5.4** suma que no se guardan datos de salud, tampoco en notas o campos libres.
- Versión **2.1.0** (9.3: amplía y agrega, no quita ni invierte ningún principio).

## Textos de UI

Palabras de cada rubro:

| Rubro | El local | Quien atiende | Ícono |
| --- | --- | --- | --- |
| Barbería | la barbería / esta barbería | barbero / barberos | tijera |
| Peluquería | la peluquería / esta peluquería | profesional / profesionales | tijera |
| Centro de estética | el centro de estética / este centro de estética | profesional / profesionales | destellos |

Ejemplos:

| Dónde | Barbería (igual que hoy) | Centro de estética |
| --- | --- | --- |
| Encabezado de la página | Barbería | Centro de estética |
| Ya tiene un turno | Ya tenés un turno activo en esta barbería. | Ya tenés un turno activo en este centro de estética. |
| Turno rechazado | Rechazado por la barbería | Rechazado por el centro de estética |
| Configuración | Agregar barbero | Agregar profesional |
| Métricas | Turnos por barbero | Turnos por profesional |

Plataforma:

| Dónde | Hoy | Nuevo |
| --- | --- | --- |
| Inicio | Reservá en tu barbería en un minuto: elegís servicio, barbero y horario. | Reservá en un minuto en tu barbería, peluquería o centro de estética: elegís servicio, profesional y horario. |
| Inicio | ¿Tenés una barbería? | ¿Tenés un local? |
| Mis turnos, vacío | Entrá a la página de tu barbería para reservar. | Entrá a la página de tu local para reservar. |
| Superadmin | Nueva barbería | Nuevo local |
| Nombre de la plataforma | Turnos Barbería | Filo |
| Alta y Configuración | (no existe) | Rubro: Barbería, Peluquería o Centro de estética |
| Configuración, debajo del rubro | (no existe) | Define las palabras que usan tu página y tu panel. |
| Error del rubro | (no existe) | Elegí el rubro del local |

## Preguntas abiertas

Respondidas por el dueño el 2026-12-23.

- [x] **1.** ¿Cómo se llama a quien atiende en peluquerías y estética? **"Profesional" en los dos**: sirve para cualquier
      persona. (Se descartó "peluquero/a" y "esteticista".)
- [x] **2.** ¿Quién puede cambiar el rubro después del alta? **El admin, desde Configuración.** (Se descartó que solo
      pueda el superadmin.)
- [x] **3.** ¿Cómo se llama la plataforma? **"Filo"**, en lugar de "Turnos Barbería". Queda a cargo del dueño averiguar si
      está registrada como marca antes de salir a vender; no frena la spec.
