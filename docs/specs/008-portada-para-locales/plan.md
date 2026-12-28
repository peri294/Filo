# 008 · Plan técnico

Spec: [spec.md](spec.md)

## Enfoque

Se rehace la página de inicio (`/`), que ya existe. No consulta la base ni la sesión. El WhatsApp de contacto sale de una
variable de entorno nueva, `CONTACT_WHATSAPP`, y pasa por el mismo `normalizePhone` que el resto de los celulares.

Los tres ejemplos se dibujan con los estilos del sitio, no son capturas: pesan casi nada, se leen bien en cualquier
pantalla y toman el nombre y los colores vigentes. Para un lector de pantalla cada uno es una imagen con descripción, así
no recita botones que no hacen nada.

**Descartado:**

- Capturas de pantalla: quedan viejas con cada cambio y se leen mal en el celular.
- Reusar los componentes reales (`BookingWizard`, la agenda): piden datos, sesión y navegación.
- Un número por defecto cuando falta la variable: publicaría un celular sin que nadie lo decida (CA-10).

## Cambios por capa

| Capa | Archivo | Cambio |
| --- | --- | --- |
| Lógica | `src/lib/contact.ts` (nuevo) | `contactLink()`: link de WhatsApp con el mensaje, o `null` si falta el número o es inválido |
| UI | `src/components/shop-previews.tsx` (nuevo) | Los tres ejemplos, con datos fijos inventados |
| UI | `src/app/(sistema)/page.tsx` | La portada y su título y descripción al compartir |
| Config | `.env.example`, `README.md` | `CONTACT_WHATSAPP` |
| Tests | `tests/portada-para-locales.test.ts` (nuevo) | Casos de la spec, sobre la página real |

## Datos y migración

Ninguna.

## Seguridad y aislamiento

- No lee datos de locales ni de clientes (3.1).
- `CONTACT_WHATSAPP` es público por definición: termina en la página. No se toma nunca de `SUPERADMIN_PHONE`.

## Riesgos

- **Publicar sin el número cargado:** la portada anda, pero sin forma de contacto. Se carga en Vercel antes de publicar.
- **Que los ejemplos se alejen de las pantallas reales:** si cambia mucho la reserva o la agenda, hay que actualizarlos.
