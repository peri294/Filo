# 002 · Plan técnico

Spec: [spec.md](spec.md)

## Enfoque

`Tenant` suma un campo `rubro`. Un módulo nuevo y puro, `src/lib/rubros.ts`, dice qué palabras usa cada rubro, con el
artículo ya puesto ("esta barbería" / "este centro de estética"). Cada texto sigue donde está, y toma de ahí las
palabras que cambian:

```ts
const p = palabras(tenant.rubro);
new BookingError(409, `Ya tenés un turno activo en ${p.esteLocal}. …`);
```

`palabras(rubro)` devuelve: `rubro` ("Barbería", para el encabezado), `esteLocal`, `elLocal`, `suspendido`,
`reactivarlo`, `profesional` y `profesionales`. Solo el local cambia de género; "barbero" y "profesional" llevan los mismos artículos. No importa
nada de la base ni de React, así lo pueden usar el servidor y los componentes de cliente.

Hoy hay **71 textos fijos en 29 archivos** con "barbería" o "barbero". Se dividen en dos:

- **Del local** (su página, su panel y los errores de reserva): usan `palabras(tenant.rubro)`.
- **De la plataforma** (inicio, cuenta, ingreso al panel, superadmin, términos y privacidad): pasan a "local" y
  "profesional", sin depender de ningún rubro.

Para que no quede ninguno suelto, ni ahora ni más adelante, un test recorre el código con el analizador de TypeScript
(ya es dependencia) y falla si encuentra "barbería" o "barbero" escritos fijos en un texto. Ignora nombres internos,
rutas de la API, `?barbero=` y los textos que nombran los tres rubros juntos.

**Descartado:**

- Un diccionario con todos los textos por rubro: serían unas 40 frases repetidas tres veces, lejos de donde se usan.
- Un enum de Postgres: el esquema ya guarda roles, estados y formas de pago como texto validado con Zod. Se sigue igual.
- Una librería de traducciones: es una dependencia entera (6.4) para seis palabras.

## Cambios por capa

| Capa | Archivo | Cambio |
| --- | --- | --- |
| Base | `prisma/schema.prisma` + migración nueva | `Tenant.rubro` (`"BARBERIA"`, `"PELUQUERIA"` o `"ESTETICA"`), por defecto `"BARBERIA"` |
| Lógica | `src/lib/rubros.ts` (nuevo) | `RUBROS` y `palabras(rubro)` |
| Lógica | `src/lib/booking.ts`, `tenant.ts`, `auth.ts` | Errores del local con sus palabras. `CLIENT_TAKEN` deja de ser fijo y se arma con el local |
| Lógica | `src/lib/admin-config.ts` | `rubroSchema` (acá y no en `rubros.ts`, para no mandar Zod al navegador), `settingsSchema` y `updateSettings` con `rubro`; `barberSchema` recibe las palabras del local, y los errores de barberos también |
| Lógica | `src/lib/superadmin.ts` | `tenantSchema` y `createTenant` con `rubro`; textos neutros |
| Lógica | `src/lib/format.ts` | `CANCEL_REASON_LABEL` pasa a `cancelReasonLabel(motivo, rubro)` |
| Lógica | `src/lib/http.ts`, `brand.ts` | Texto neutro; la plataforma se llama "Filo" por defecto |
| API | `src/app/api/panel/barberos/**` | Validan con el esquema del local. Las demás rutas no cambian |
| UI | `src/app/[slug]/**`, `src/components/{ticket-actions,barbers-editor,admin-controls}.tsx`, `(sistema)/panel/**` | Palabras del rubro (los componentes de cliente reciben `rubro`) |
| UI | `src/components/rubro-icon.tsx` (nuevo), `site-shell.tsx` | Ícono del rubro en la página del local: tijera o destellos (`Sparkles`, de `lucide-react`, que ya está) |
| UI | `src/components/rubro-select.tsx` (nuevo), `{superadmin-forms,admin-config-forms}.tsx` | Selector de rubro. En el alta no viene elegido, para no crear una peluquería como barbería por descuido |
| UI | `(sistema)/{page,cuenta,superadmin,terminos,privacidad}`, `auth-forms.tsx`, `layout.tsx`, `opengraph-image.tsx` | Textos neutros |
| Tests | `tests/rubros.test.ts` (nuevo), `booking.test.ts`, `fixtures.ts` | `makeShop` acepta un rubro; los tests de alta y configuración mandan `rubro` |
| Docs | `AGENTS.md`, `README.md`, `.env.example` | Dónde están los rubros y el nombre nuevo |

El favicon y la imagen para compartir conservan la tijera: son de la plataforma, y con "Filo" sigue teniendo sentido.

## Datos y migración

`ALTER TABLE "Tenant" ADD COLUMN "rubro" TEXT NOT NULL DEFAULT 'BARBERIA'`. Los locales que ya existen quedan como
barbería (CA-3) sin tocar nada más. Es compatible con la versión publicada: mientras Vercel compila, el código viejo
sigue andando con la columna nueva.

## Seguridad y aislamiento

- El rubro se cambia con `PUT /api/panel/configuracion`, que ya exige rol `ADMIN` y usa el local de la sesión, nunca uno
  que venga en el pedido (3.1).
- Se valida con Zod en el alta y en la configuración (4.6).
- No hay recursos ni rutas nuevas, ni nada que se pueda abusar.
- "No encontramos ese local" sigue siendo la misma respuesta exista o no el slug pedido (4.7).

## Riesgos

- **Que una barbería vea textos distintos (CA-6).** Los errores se comparan en tests con el texto exacto de hoy. Las
  pantallas se comparan antes y después: se guarda el texto visible de la barbería demo y se revisa la diferencia.
- **Que un texto nuevo vuelva a fijar "barbería".** Lo frena el test que recorre el código.
- **Una Configuración abierta durante el despliegue** manda los datos sin rubro y recibe "Elegí el rubro del local". Se
  arregla al recargar la página.
- **El nombre en producción.** Si en Vercel existe `NEXT_PUBLIC_BRAND_NAME`, pisa a "Filo". El dueño la borra o la cambia
  antes de publicar.
