import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Cookies en memoria en lugar de las de Next (no hay un pedido HTTP real en los tests).
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({}),
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
}));

import IngresarPage from "@/app/(sistema)/cuenta/ingresar/page";
import RecuperarPage from "@/app/(sistema)/cuenta/recuperar/page";
import RegistroPage from "@/app/(sistema)/cuenta/registro/page";
import ReservarPage from "@/app/[slug]/reservar/page";
import { POST as reservar } from "@/app/api/[slug]/appointments/route";
import { GET as horarios } from "@/app/api/[slug]/availability/route";
import { loginClient, logout } from "@/lib/auth";
import { ANY_BARBER, CASH_HOLD_MIN, createBlock, restoreSelection } from "@/lib/booking";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/passwords";
import { safeReturnTo } from "@/lib/return-to";
import { accountPath, reservePath, type Selection } from "@/lib/selection";
import {
  adminOf,
  advance,
  AHORA,
  book,
  DOMINGO,
  expectBookingError,
  makeClient,
  makeShop,
  MIERCOLES,
  MIN,
  resetDb,
  setNow,
  type Shop,
} from "./fixtures";

let shop: Shop;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  setNow(AHORA);
  await resetDb();
  jar.clear();
  shop = await makeShop();
});

afterAll(async () => {
  vi.useRealTimers();
  await prisma.$disconnect();
});

const elegido = (cambios: Partial<Selection> = {}): Selection => ({
  serviceId: shop.corte,
  barberId: shop.ana.id,
  date: MIERCOLES,
  time: "10:00",
  ...cambios,
});

const queryOf = (path: string) => Object.fromEntries(new URL(path, "http://x").searchParams);

type AnyPage = (props: { params: Promise<object>; searchParams: Promise<object> }) => Promise<ReactNode>;

/** Texto y HTML de una página, tal como la manda el servidor. */
async function render(page: unknown, path: string, slug = "uno") {
  const props = { params: Promise.resolve({ slug }), searchParams: Promise.resolve(queryOf(path)) };
  return renderToStaticMarkup(await (page as AnyPage)(props));
}

const verReserva = (selection: Partial<Selection> = {}, slug = "uno") =>
  render(ReservarPage, reservePath(slug, selection), slug);

/** Restaura lo elegido a partir de su dirección, como hace la página. */
const volver = (selection: Partial<Selection>) => restoreSelection(shop.tenant, queryOf(reservePath("uno", selection)));

async function ingresar(name = "Rosa Paz") {
  const client = await makeClient();
  await prisma.client.update({
    where: { id: client.id },
    data: { name, passwordHash: await hashPassword("clave123") },
  });
  expect(await loginClient(client.email, "clave123", "9.9.9.9")).toBeNull();
  return client;
}

function postReserva(selection: Selection, ip = "5.5.5.5") {
  const request = new Request("http://x/api/uno/appointments", {
    method: "POST",
    headers: { "x-forwarded-for": ip },
    body: JSON.stringify({ ...selection, paymentMethod: "EFECTIVO" }),
  });
  return reservar(request, { params: Promise.resolve({ slug: "uno" }) });
}

function getHorarios(slug = "uno") {
  const query = new URLSearchParams({ date: MIERCOLES, serviceId: String(shop.corte), barberId: shop.ana.id });
  return horarios(new Request(`http://x/api/${slug}/availability?${query}`), { params: Promise.resolve({ slug }) });
}

describe("sin cuenta", () => {
  it("[005-CA-1] ve los servicios, profesionales, días y horarios sin pasar por el ingreso", async () => {
    const sinSesion = await verReserva({ serviceId: shop.corte, date: MIERCOLES });
    for (const texto of ["Corte", "Ana", "Beto", "El primero disponible", "miércoles 7 de octubre", "09:00", "19:30"]) {
      expect(sinSesion).toContain(texto);
    }
    expect(await verReserva()).toContain("Combo"); // sin nada elegido, la lista completa

    const libres = await (await getHorarios()).json();
    await ingresar();
    expect(await (await getHorarios()).json()).toEqual(libres);
  });

  it("[005-CA-2] ve los ocupados, sin saber quién los ocupa ni por qué", async () => {
    const client = { ...(await makeClient()), name: "Zulema Secreta" };
    await book(shop.tenant, { serviceId: shop.corte, barberId: shop.ana.id }, { client });
    const block = { barberId: shop.ana.id, date: MIERCOLES, from: "11:00", to: "11:30", reason: "Dentista" };
    await createBlock(adminOf(shop), shop.tenant, block);

    const { slots } = await (await getHorarios()).json();
    expect(slots).toContainEqual({ time: "10:00", available: false });
    expect(slots).toContainEqual({ time: "11:00", available: false });
    expect(slots).toContainEqual({ time: "12:00", available: true });
    for (const slot of slots) expect(Object.keys(slot).sort()).toEqual(["available", "time"]);

    const html = await verReserva({ ...elegido(), time: null });
    expect(html).toContain("10:00, ocupado");
    expect(html).toContain("11:00, ocupado");
    expect(html).not.toMatch(/Zulema|Dentista/);
  });

  it("[005-CA-3] en el último paso ve el resumen y puede crear la cuenta o ingresar", async () => {
    const html = await verReserva(elegido());
    expect(html).toContain("10:00 hs");
    expect(html).toContain("Crear cuenta y seguir");
    expect(html).toContain("Ya tengo cuenta");
    expect(html).toContain("el horario queda reservado recién cuando confirmás");
    expect(html).not.toContain("Confirmar reserva");
    expect(html).toContain(accountPath("registro", "uno", elegido()));
    expect(html).toContain(accountPath("ingresar", "uno", elegido()));

    const incompleto = await verReserva({ ...elegido(), time: null });
    expect(incompleto).toContain("te falta elegir el horario");
    expect(incompleto).not.toContain("Crear cuenta y seguir");
  });

  it("[005-CA-4] reservar sin sesión da 401 y no ocupa el horario", async () => {
    expect((await postReserva(elegido())).status).toBe(401);
    expect(await prisma.appointment.count()).toBe(0);
    expect(await prisma.slotLock.count()).toBe(0);
  });

  it("[005-CA-5] un local suspendido no muestra horarios", async () => {
    await prisma.tenant.update({ where: { id: shop.tenant.id }, data: { active: false } });
    expect((await getHorarios()).status).toBe(403);
    expect(await verReserva(elegido())).toBe("");
  });
});

describe("lo elegido no se pierde", () => {
  it("[005-CA-6] vuelve al local con todo elegido, pasando por cualquiera de las pantallas de la cuenta", async () => {
    for (const barberId of [shop.ana.id, ANY_BARBER]) {
      const elegidoAntes = elegido({ barberId });
      const destino = reservePath("uno", elegidoAntes);
      const { selection, lost } = await restoreSelection(shop.tenant, queryOf(destino));
      expect(selection).toEqual(elegidoAntes);
      expect(lost).toBeNull();

      // Cada pantalla recibe el destino y se lo pasa a las otras.
      const entrada = accountPath("ingresar", "uno", elegidoAntes);
      expect(safeReturnTo(queryOf(entrada).volver, "/cuenta")).toBe(destino);
      const ingreso = await render(IngresarPage, entrada);
      const volverA = `?volver=${encodeURIComponent(destino)}`;
      expect(ingreso).toContain(`/cuenta/registro${volverA}`);
      expect(ingreso).toContain(`/cuenta/recuperar${volverA}`);
      expect(await render(RegistroPage, accountPath("registro", "uno", elegidoAntes))).toContain(
        `/cuenta/ingresar${volverA}`,
      );
    }
    const recuperar = (await (RecuperarPage as unknown as AnyPage)({
      params: Promise.resolve({}),
      searchParams: Promise.resolve({ volver: reservePath("uno", elegido()) }),
    })) as { props: { children: { props: { redirectTo?: string } }[] } };
    expect(recuperar.props.children.at(-1)!.props.redirectTo).toBe(reservePath("uno", elegido()));
  });

  it("[005-CA-7] al volver ve el resumen con sus datos y el turno se crea recién al confirmar", async () => {
    const client = await ingresar();
    const html = await verReserva(elegido());
    expect(html).toContain("Ya casi está. Revisá los datos y confirmá tu turno.");
    expect(html).toContain("Rosa Paz");
    expect(html).toContain(`+${client.phone}`);
    expect(html).toContain("10:00 hs");
    expect(html).toContain("Confirmar reserva");
    expect(html).not.toContain("Crear cuenta y seguir");
    expect(await prisma.appointment.count()).toBe(0);

    expect((await postReserva(elegido())).status).toBe(200);
    expect(await prisma.appointment.count({ where: { clientId: client.id } })).toBe(1);
  });

  it("[005-CA-8] con la sesión vencida, confirmar da 401 y al ingresar de nuevo sigue todo elegido", async () => {
    await ingresar();
    await logout("CLIENT");
    expect((await postReserva(elegido())).status).toBe(401);
    const destino = safeReturnTo(queryOf(accountPath("ingresar", "uno", elegido())).volver, "/cuenta");
    await ingresar();
    expect(await render(ReservarPage, destino)).toContain("Ya casi está");
  });

  it("[005-CA-9] la dirección lleva solo lo elegido y nunca sale de la plataforma", async () => {
    expect(queryOf(reservePath("uno", elegido()))).toEqual({
      servicio: String(shop.corte),
      profesional: shop.ana.id,
      dia: MIERCOLES,
      hora: "10:00",
    });
    expect(reservePath("uno", {})).toBe("/uno/reservar");
    for (const afuera of ["https://malo.com", "//malo.com", "/\\malo.com", "/\t/malo.com", "/\n/malo.com", "malo", 5]) {
      expect(safeReturnTo(afuera, "/cuenta")).toBe("/cuenta");
    }
  });
});

describe("si algo cambió mientras tanto", () => {
  it("[005-CA-10] elegir un horario no lo ocupa: otra persona lo puede reservar", async () => {
    await verReserva(elegido());
    expect(await prisma.slotLock.count()).toBe(0);
    await book(shop.tenant, { serviceId: shop.corte, barberId: shop.ana.id });
    expect(await prisma.appointment.count()).toBe(1);
  });

  it("[005-CA-11] si el horario se ocupó, avisa, conserva el resto y muestra los horarios de ahora", async () => {
    await book(shop.tenant, { serviceId: shop.corte, barberId: shop.ana.id });
    const { selection, lost, slots } = await volver(elegido());
    expect(selection).toEqual(elegido({ time: null }));
    expect(lost).toBe("horario");
    expect(slots).toContainEqual({ time: "10:00", available: false });
    expect(slots).toContainEqual({ time: "10:30", available: true });

    await ingresar();
    const html = await verReserva(elegido());
    expect(html).toContain("El horario de las 10:00 ya no está disponible. Elegí otro.");
    expect(html).not.toContain("Ya casi está");

    // Con "El primero disponible" sigue libre: queda Beto.
    expect((await volver(elegido({ barberId: ANY_BARBER }))).selection.time).toBe("10:00");
  });

  it("[005-CA-11] también si el horario ya pasó o quedó fuera de la anticipación mínima", async () => {
    setNow(new Date(AHORA.getTime() + 2 * 24 * 60 * MIN)); // miércoles a las 08:00
    expect((await volver(elegido())).lost).toBeNull();
    advance(130);
    const { selection, lost } = await volver(elegido());
    expect(selection).toEqual(elegido({ time: null }));
    expect(lost).toBe("horario");
  });

  it("[005-CA-12] si se ocupa justo antes de confirmar da 409 y se puede elegir otro", async () => {
    await ingresar();
    expect(await verReserva(elegido())).toContain("Ya casi está");
    await book(shop.tenant, { serviceId: shop.corte, barberId: shop.ana.id });
    expect((await postReserva(elegido())).status).toBe(409);
    expect(await prisma.appointment.count()).toBe(1);
    expect((await postReserva(elegido({ time: "10:30" }))).status).toBe(200);
  });

  it("[005-CA-13] ignora lo que no existe, ya no se ofrece o es de otro local, y conserva el resto", async () => {
    const otro = await makeShop("dos");
    const inactivo = await prisma.service.create({
      data: { tenantId: shop.tenant.id, name: "Viejo", price: 1, durationMin: 30, active: false },
    });

    const inexistente = await volver(elegido({ serviceId: 99999 }));
    expect(inexistente.selection).toEqual(elegido({ serviceId: null, time: null }));
    expect(inexistente.lost).toBe("opcion");
    expect(await volver(elegido({ serviceId: otro.corte }))).toEqual(inexistente);
    expect(await volver(elegido({ serviceId: inactivo.id }))).toEqual(inexistente);

    const sinBarbero = await volver(elegido({ barberId: "nadie" }));
    expect(sinBarbero.selection).toEqual(elegido({ barberId: ANY_BARBER, time: null }));
    expect(sinBarbero.lost).toBe("opcion");
    expect(await volver(elegido({ barberId: otro.ana.id }))).toEqual(sinBarbero);

    for (const date of [DOMINGO, "2026-10-01", "2030-01-01", "cualquiera"]) {
      const { selection, lost, slots } = await volver(elegido({ date }));
      expect(selection).toEqual(elegido({ date: null, time: null }));
      expect(lost).toBe("opcion");
      expect(slots).toBeNull();
    }
    expect((await volver(elegido({ time: "99:99" }))).lost).toBe("opcion");
    expect(await verReserva(elegido({ serviceId: otro.corte }))).toContain(
      "Algo de lo que elegiste ya no está disponible. Revisalo y seguí.",
    );
    // Un parámetro repetido en la dirección llega como lista: no rompe la página.
    const repetido = await restoreSelection(shop.tenant, { servicio: ["1", "2"], hora: ["10:00", "11:00"] });
    expect(repetido.selection).toEqual({ serviceId: null, barberId: ANY_BARBER, date: null, time: null });
  });
});

describe("lo que sigue igual", () => {
  it("[005-CA-14] un turno activo en el local o 3 reservas en la hora se rechazan como siempre", async () => {
    const client = await ingresar();
    await book(shop.tenant, { serviceId: shop.corte, barberId: shop.beto.id }, { client });
    const repetida = await postReserva(elegido());
    expect(repetida.status).toBe(409);
    expect((await repetida.json()).error).toContain("Ya tenés un turno activo");

    for (const time of ["12:00", "13:00", "14:00"]) {
      await book(shop.tenant, { serviceId: shop.corte, barberId: shop.beto.id, time }, { ip: "7.7.7.7" });
    }
    await expectBookingError(
      book(shop.tenant, { serviceId: shop.corte, barberId: shop.ana.id }, { ip: "7.7.7.7" }),
      429,
    );
    await ingresar("Otra Persona");
    expect((await postReserva(elegido(), "7.7.7.7")).status).toBe(429);
  });

  it("[005-CA-15] los 15 minutos empiezan al confirmar", async () => {
    await verReserva(elegido());
    advance(40); // lo que tardó en crear la cuenta
    await ingresar();
    expect((await postReserva(elegido())).status).toBe(200);
    const appt = await prisma.appointment.findFirstOrThrow();
    expect(appt.expiresAt!.getTime()).toBe(Date.now() + CASH_HOLD_MIN * MIN);
  });
});
