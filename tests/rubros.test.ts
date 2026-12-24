import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Cookies en memoria en lugar de las de Next (no hay un pedido HTTP real en los tests).
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));

import {
  barberSchema,
  createBarber,
  deleteBarber,
  rubroSchema,
  settingsSchema,
  updateBarber,
  updateSettings,
} from "@/lib/admin-config";
import { loginStaff, requireStaff } from "@/lib/auth";
import {
  adminCancel,
  adminReject,
  ANY_BARBER,
  cancelByClient,
  createBlock,
  listClientAppointments,
} from "@/lib/booking";
import { prisma } from "@/lib/db";
import { cancelReasonLabel } from "@/lib/format";
import { errorResponse } from "@/lib/http";
import { hashPassword } from "@/lib/passwords";
import { palabras, type Rubro, RUBROS } from "@/lib/rubros";
import { createTenant, tenantSchema } from "@/lib/superadmin";
import { requireActiveTenant } from "@/lib/tenant";
import { adminOf, AHORA, barberOf, book, LUNES, makeClient, makeShop, MIERCOLES, resetDb, setNow } from "./fixtures";
import { textosConRubroFijo } from "./textos-fijos";

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  setNow(AHORA);
  await resetDb();
  jar.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

afterAll(async () => {
  vi.useRealTimers();
  await prisma.$disconnect();
});

describe("el rubro en la base", () => {
  it("[002-CA-3] un local cargado sin rubro queda como barbería", async () => {
    // Como los que ya existían antes de la migración: nadie les puso un rubro.
    await prisma.$executeRaw`INSERT INTO "Tenant" ("id", "slug", "name", "whatsapp") VALUES ('viejo', 'viejo', 'Viejo', '5491100000000')`;
    const [local] = await prisma.$queryRaw<{ rubro?: string }[]>`SELECT * FROM "Tenant" WHERE "id" = 'viejo'`;
    expect(local.rubro).toBe("BARBERIA");
  });
});

describe("palabras de cada rubro", () => {
  it("[002-CA-5] las palabras de peluquería y estética no nombran a la barbería", () => {
    for (const rubro of RUBROS.filter((r) => r !== "BARBERIA")) {
      for (const texto of Object.values(palabras(rubro))) expect(texto).not.toMatch(/barber/i);
    }
    expect(palabras("ESTETICA")).toMatchObject({
      rubro: "Centro de estética",
      esteLocal: "este centro de estética",
      profesional: "profesional",
    });
    expect(palabras("PELUQUERIA")).toMatchObject({ rubro: "Peluquería", esteLocal: "esta peluquería" });
  });

  it("[002-CA-6] las palabras de una barbería son las de siempre", () => {
    expect(palabras("BARBERIA")).toEqual({
      rubro: "Barbería",
      esteLocal: "esta barbería",
      elLocal: "la barbería",
      suspendido: "suspendida",
      reactivarlo: "reactivarla",
      profesional: "barbero",
      profesionales: "barberos",
    });
  });

  it("[002-CA-2] solo valen los tres rubros", () => {
    for (const rubro of RUBROS) expect(rubroSchema.parse(rubro)).toBe(rubro);
    for (const malo of [undefined, "", "VETERINARIA", "barberia", 1]) {
      expect(rubroSchema.safeParse(malo).error?.issues[0].message).toBe("Elegí el rubro del local");
    }
  });
});

/** Provoca cada error que nombra al local o a quien atiende, y devuelve los mensajes. */
async function erroresDe(rubro: Rubro) {
  const shop = await makeShop("uno", rubro);
  const mensaje = (promesa: Promise<unknown>) =>
    promesa.then(
      () => "(no falló)",
      (e: Error) => e.message,
    );
  const admin = await prisma.staffUser.create({
    data: {
      phone: "5491150000000",
      passwordHash: await hashPassword("clave-segura"),
      name: "Admin",
      role: "ADMIN",
      tenantId: shop.tenant.id,
      barberId: shop.beto.id,
    },
  });
  const cliente = await makeClient();
  const corte = { serviceId: shop.corte, barberId: shop.ana.id };
  const turno = await book(shop.tenant, { ...corte, date: LUNES, time: "10:00" }, { client: cliente });
  const bloqueo = { date: MIERCOLES, from: "10:00", to: "11:00" };
  const nuevo = { name: "Yo", weeklyHours: null, sortOrder: 9, isMe: true };

  const mensajes = [
    await mensaje(book(shop.tenant, corte, { client: cliente })),
    await mensaje(book(shop.tenant, { ...corte, barberId: "no-existe" })),
    await mensaje(cancelByClient(cliente.id, turno.accessToken)),
    await mensaje(createBlock(barberOf(shop, shop.ana), shop.tenant, { ...bloqueo, barberId: ANY_BARBER })),
    await mensaje(createBlock(adminOf(shop), shop.tenant, { ...bloqueo, barberId: "no-existe" })),
    await mensaje(updateBarber(shop.tenant, "no-existe", {})),
    await mensaje(createBarber(shop.tenant, admin, nuevo)),
    await mensaje(
      createBarber(shop.tenant, { id: admin.id, barberId: null }, { ...nuevo, login: { phone: "1", password: "2" } }),
    ),
    await mensaje(deleteBarber(shop.tenant, adminOf(shop), shop.ana.id)),
  ];
  await updateBarber(shop.tenant, shop.ana.id, { weeklyHours: [{ weekday: 1, open: "09:00", close: "20:00" }] });
  mensajes.push(await mensaje(createBlock(adminOf(shop), shop.tenant, { ...bloqueo, barberId: shop.ana.id })));

  await loginStaff(admin.phone, "clave-segura", "1.1.1.1");
  const suspendido = await prisma.tenant.update({ where: { id: shop.tenant.id }, data: { active: false } });
  mensajes.push(
    await mensaje(requireStaff(["ADMIN"])),
    await mensaje(requireActiveTenant("uno")),
    await mensaje(book(suspendido, corte)),
  );
  return mensajes;
}

describe("errores con las palabras del local", () => {
  it("[002-CA-6] los errores de una barbería son iguales a los de hoy", async () => {
    expect(await erroresDe("BARBERIA")).toEqual([
      'Ya tenés un turno activo en esta barbería. Podés verlo o cancelarlo desde "Mis turnos".',
      "Ese barbero no está disponible",
      "Faltan menos de 24 horas para el turno. Para cancelarlo comunicate con la barbería por WhatsApp.",
      "Solo el admin puede bloquear a todos los barberos",
      "Barbero no encontrado",
      "Barbero no encontrado",
      "Ya figurás como barbero",
      "Si el barbero sos vos, usás tu propio usuario",
      "Este barbero tiene turnos registrados: no se puede borrar, solo desactivar",
      "Ese día el barbero no trabaja",
      "Esta barbería está suspendida. Comunicate con soporte.",
      "Esta barbería no está tomando turnos online por el momento",
      "Esta barbería no está tomando turnos online por el momento",
    ]);
  });

  it("[002-CA-5] los errores de reserva de un centro de estética usan sus palabras", async () => {
    expect(await erroresDe("ESTETICA")).toEqual([
      'Ya tenés un turno activo en este centro de estética. Podés verlo o cancelarlo desde "Mis turnos".',
      "Ese profesional no está disponible",
      "Faltan menos de 24 horas para el turno. Para cancelarlo comunicate con el centro de estética por WhatsApp.",
      "Solo el admin puede bloquear a todos los profesionales",
      "Profesional no encontrado",
      "Profesional no encontrado",
      "Ya figurás como profesional",
      "Si el profesional sos vos, usás tu propio usuario",
      "Este profesional tiene turnos registrados: no se puede borrar, solo desactivar",
      "Ese día el profesional no trabaja",
      "Este centro de estética está suspendido. Comunicate con soporte.",
      "Este centro de estética no está tomando turnos online por el momento",
      "Este centro de estética no está tomando turnos online por el momento",
    ]);
  });

  it("[002-CA-5] [002-CA-6] el alta de quien atiende pide el nombre con la palabra del rubro", () => {
    const sinNombre = (rubro: Rubro) =>
      barberSchema(palabras(rubro)).safeParse({ name: "", weeklyHours: null, sortOrder: 0 }).error?.issues[0].message;
    expect(sinNombre("BARBERIA")).toBe("Ingresá el nombre del barbero");
    expect(sinNombre("PELUQUERIA")).toBe("Ingresá el nombre del profesional");
  });

  it("[002-CA-5] la lógica no tiene un rubro escrito fijo", () => {
    const deLaLogica = textosConRubroFijo("src/lib").filter((t) => !/lib\/(rubros|brand)\.ts/.test(t));
    expect(deLaLogica).toEqual([]);
  });

  it("[002-CA-7] en Mis turnos cada turno usa las palabras de su local", async () => {
    const barberia = await makeShop("uno");
    const estetica = await makeShop("dos", "ESTETICA");
    const cliente = await makeClient();
    const a = await book(
      barberia.tenant,
      { serviceId: barberia.corte, barberId: barberia.ana.id },
      { client: cliente },
    );
    const b = await book(
      estetica.tenant,
      { serviceId: estetica.corte, barberId: estetica.ana.id },
      { client: cliente },
    );
    await adminCancel(adminOf(barberia), a.id);
    await adminReject(adminOf(estetica), b.id);

    const { past } = await listClientAppointments(cliente.id);
    const motivos = new Map(past.map((t) => [t.id, cancelReasonLabel(t.cancelReason!, t.tenant.rubro)]));
    expect(motivos.get(a.id)).toBe("Cancelado por la barbería");
    expect(motivos.get(b.id)).toBe("Rechazado por el centro de estética");
  });
});

/** Lo que responde la API cuando el pedido no pasa la validación. */
async function respuestaDe(schema: { parse: (datos: unknown) => unknown }, datos: unknown) {
  try {
    schema.parse(datos);
  } catch (e) {
    const respuesta = errorResponse(e);
    return { status: respuesta.status, ...(await respuesta.json()) };
  }
  return null;
}

const RUBRO_INVALIDO = { status: 400, error: "Elegí el rubro del local" };

describe("elegir el rubro", () => {
  const alta = {
    name: "Nuevo",
    slug: "nuevo",
    whatsapp: "11 2222-3333",
    adminName: "Dueño",
    adminPhone: "11 2222-4444",
    adminPassword: "clave-segura",
  };
  const datos = {
    name: "Uno",
    address: "",
    whatsapp: "11 2222-3333",
    weeklyHours: [{ weekday: 1, open: "09:00", close: "20:00" }],
    slotDurationMin: 30,
    bookingWindowDays: 30,
    minNoticeMin: 30,
  };

  it("[002-CA-1] el alta guarda el rubro elegido", async () => {
    for (const [i, rubro] of RUBROS.entries()) {
      const pedido = { ...alta, slug: `nuevo-${i}`, adminPhone: `11 2222-444${i}`, rubro };
      const local = await createTenant(tenantSchema.parse(pedido));
      expect((await prisma.tenant.findUniqueOrThrow({ where: { id: local.id } })).rubro).toBe(rubro);
    }
  });

  it("[002-CA-2] el alta sin rubro o con uno inválido da 400", async () => {
    expect(await respuestaDe(tenantSchema, alta)).toEqual(RUBRO_INVALIDO);
    expect(await respuestaDe(tenantSchema, { ...alta, rubro: "VETERINARIA" })).toEqual(RUBRO_INVALIDO);
    expect(await respuestaDe(tenantSchema, { ...alta, rubro: "PELUQUERIA" })).toBeNull();
  });

  it("[002-CA-2] la configuración sin rubro o con uno inválido da 400", async () => {
    expect(await respuestaDe(settingsSchema, datos)).toEqual(RUBRO_INVALIDO);
    expect(await respuestaDe(settingsSchema, { ...datos, rubro: "" })).toEqual(RUBRO_INVALIDO);
    expect(await respuestaDe(settingsSchema, { ...datos, rubro: "ESTETICA" })).toBeNull();
  });

  it("[002-CA-4] cambiar el rubro solo afecta al local del admin y no toca sus turnos", async () => {
    const mio = await makeShop("uno");
    const ajeno = await makeShop("dos");
    const turno = await book(mio.tenant, { serviceId: mio.corte, barberId: mio.ana.id });
    const contenido = async () => ({
      turno: await prisma.appointment.findUniqueOrThrow({ where: { id: turno.id } }),
      servicios: await prisma.service.findMany({ orderBy: { id: "asc" } }),
      profesionales: await prisma.barber.findMany({ orderBy: { id: "asc" } }),
    });
    const antes = await contenido();

    await updateSettings(mio.tenant, settingsSchema.parse({ ...datos, rubro: "PELUQUERIA" }));

    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: mio.tenant.id } })).rubro).toBe("PELUQUERIA");
    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: ajeno.tenant.id } })).rubro).toBe("BARBERIA");
    expect(await contenido()).toEqual(antes);
  });
});

describe("pantallas", () => {
  // Las páginas y componentes que ve el cliente o el personal de un local puntual.
  const DEL_LOCAL = [
    "src/app/[slug]",
    "src/app/(sistema)/panel",
    "src/components/admin-config-forms.tsx",
    "src/components/admin-controls.tsx",
    "src/components/barbers-editor.tsx",
    "src/components/booking-wizard.tsx",
    "src/components/ticket-actions.tsx",
    "src/components/week-hours.tsx",
  ];

  it("[002-CA-5] ninguna pantalla del local tiene un rubro escrito fijo", () => {
    expect(textosConRubroFijo(...DEL_LOCAL)).toEqual([]);
  });

  it("[002-CA-8] las páginas de la plataforma no nombran un solo rubro", () => {
    const deLaPlataforma = textosConRubroFijo("src/app", "src/components", "src/lib/brand.ts").filter(
      (t) => !DEL_LOCAL.some((ruta) => t.startsWith(ruta)),
    );
    expect(deLaPlataforma).toEqual([]);
  });

  it("[002-CA-8] la plataforma se llama Filo", () => {
    vi.stubEnv("NEXT_PUBLIC_BRAND_NAME", "");
    vi.resetModules();
    return expect(import("@/lib/brand").then((m) => m.BRAND_NAME)).resolves.toBe("Filo");
  });
});
