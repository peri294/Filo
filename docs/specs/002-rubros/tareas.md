# 002 · Tareas

Spec: [spec.md](spec.md) · Plan: [plan.md](plan.md)

Cada tarea se hace con TDD (🔴 test que falla → 🟢 mínimo código → 🔵 refactor) y termina en un commit.

- [x] **T1** — Campo `Tenant.rubro` y migración nueva · Cubre: CA-3 · Test: `tests/rubros.test.ts` › "[002-CA-3] un local
      cargado sin rubro queda como barbería"
- [x] **T2** — `src/lib/rubros.ts` con `RUBROS` y `palabras`, y `rubroSchema` en `admin-config.ts` · Cubre: CA-5, CA-6 · Test:
      `tests/rubros.test.ts` › "[002-CA-5] las palabras de peluquería y estética no nombran a la barbería", "[002-CA-6]
      las palabras de una barbería son las de siempre"
- [x] **T3** — Errores y motivos de cancelación con las palabras del local (`booking`, `tenant`, `auth`, `admin-config`,
      `format`) y neutros en `superadmin` y `http` · Cubre: CA-5, CA-6, CA-7 · Test: `tests/rubros.test.ts` › "[002-CA-5]
      los errores de reserva de un centro de estética usan sus palabras", "[002-CA-6] los errores de una barbería son
      iguales a los de hoy", "[002-CA-7] en Mis turnos cada turno usa las palabras de su local"
- [x] **T4** — Rubro en el alta: `tenantSchema` y `createTenant` · Cubre: CA-1, CA-2 · Test: `tests/rubros.test.ts` ›
      "[002-CA-1] el alta guarda el rubro elegido", "[002-CA-2] el alta sin rubro o con uno inválido da 400"
- [x] **T5** — Rubro en Configuración: `settingsSchema` y `updateSettings` · Cubre: CA-2, CA-4 · Test:
      `tests/rubros.test.ts` › "[002-CA-2] la configuración sin rubro o con uno inválido da 400", "[002-CA-4] cambiar el
      rubro solo afecta al local del admin y no toca sus turnos"
- [x] **T6** — Pantallas del local y de su panel: palabras, ícono y selector en Configuración · Cubre: CA-5 · Test:
      `tests/rubros.test.ts` › "[002-CA-5] ninguna pantalla del local tiene un rubro escrito fijo"
- [x] **T7** — Páginas de la plataforma con textos neutros, selector en el alta y nombre "Filo" · Cubre: CA-8 · Test:
      `tests/rubros.test.ts` › "[002-CA-8] las páginas de la plataforma no nombran un solo rubro"
- [x] **T8** — Docs (`AGENTS.md`, `README.md`, `.env.example`) y revisión en el celular · Verificación: `npm run check`;
      recorrer un local de cada rubro y comparar el texto visible de la barbería demo antes y después

## Cierre

- [x] `npm run check` en verde
- [x] Todos los CA tienen test
- [x] Spec en estado `Implementada` y actualizada a lo que se construyó
- [x] `AGENTS.md` / `README.md` al día si cambió alguna regla o ubicación

**Antes de mergear (dueño):** si en Vercel existe `NEXT_PUBLIC_BRAND_NAME`, borrarla o ponerle "Filo". Si no, la web
publicada sigue diciendo "Turnos Barbería".

## Bitácora

Una línea por sesión, la escriba el agente que sea. Es lo primero que lee la sesión siguiente.

| Fecha | Agente | Qué se hizo | Qué sigue |
| --- | --- | --- | --- |
| 2026-12-23 | Claude (Claude Code) | El dueño pidió abrir la plataforma a otros rubros y aprobó la enmienda 2.1.0 (1.1, 1.3 y 5.4), ya aplicada. Spec en borrador. | El dueño responde las preguntas abiertas y aprueba (o no) la spec; después, plan. |
| 2026-12-23 | Claude (Claude Code) | El dueño aprobó la spec: "profesional" en peluquería y estética, el rubro lo cambia el admin y la plataforma se llama "Filo". Plan y tareas escritos. | El dueño revisa el plan. Después, T1. |
| 2026-12-23 | Claude (Claude Code) | Plan aprobado. T1 a T8 hechas con TDD: 16 tests nuevos en `tests/rubros.test.ts`. Los tres rubros se dieron de alta y recorrieron en el celular; en la barbería demo, el texto visible cambió solo en el nombre de la plataforma y el selector de rubro. Spec cerrada como `Implementada`. | El dueño revisa `NEXT_PUBLIC_BRAND_NAME` en Vercel y decide el PR. Pendiente aparte: los horarios de Configuración se salen de ancho en el celular (ya pasaba antes). |
