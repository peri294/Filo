import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  adminCancel,
  adminConfirm,
  clientWhatsapp,
  createBlock,
  createShopAppointment,
  getAgenda,
  getShopAvailability,
  listClientAppointments,
  LOCK_UNIT_MIN,
  markAttendance,
} from "@/lib/booking";
import { updateBarber } from "@/lib/admin-config";
import { prisma } from "@/lib/db";
import { BookingError } from "@/lib/errors";
import { getMetrics } from "@/lib/metrics";
import { zonedInstant } from "@/lib/time";
import {
  adminOf,
  AHORA,
  barberOf,
  book,
  DOMINGO,
  expectBookingError,
  loadByShop,
  locksOf,
  LUNES,
  makeClient,
  makeShop,
  MIERCOLES,
  resetDb,
  setNow,
  slotsOf,
  type Shop,
} from "./fixtures";

const CELULAR = "5491145678901";

let shop: Shop;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  setNow(AHORA);
  await resetDb();
  shop = await makeShop();
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await prisma.$disconnect();
});

const turno = (id: string) => prisma.appointment.findUniqueOrThrow({ where: { id } });
const cantidad = () => prisma.appointment.count();

/** Horarios que ofrece el panel, como los ve el admin. */
async function horarios(date: string, serviceId = shop.corte, barberId = shop.ana.id) {
  const { slots } = await getShopAvailability(adminOf(shop), shop.tenant, date, serviceId, barberId);
  return Object.fromEntries(slots.map((s) => [s.time, s.available]));
}

describe("cargar un turno", () => {
  it("[004-CA-1] queda confirmado, sin vencimiento, con el precio actual y en la agenda", async () => {
    await prisma.service.update({ where: { id: shop.corte }, data: { price: 15000 } });
    const { id } = await loadByShop(shop, { name: "  Rosa  " });
    expect(await turno(id)).toMatchObject({
      origin: "LOCAL",
      status: "CONFIRMADO",
      confirmedAt: AHORA,
      expiresAt: null,
      price: 15000,
      clientName: "Rosa",
      clientId: null,
      startsAt: zonedInstant(MIERCOLES, "10:00"),
      endsAt: zonedInstant(MIERCOLES, "10:30"),
    });
    const { appointments } = await getAgenda(adminOf(shop), shop.tenant, MIERCOLES);
    expect(appointments.map((a) => [a.id, a.origin])).toEqual([[id, "LOCAL"]]);
  });

  it("[004-CA-1] uno reservado en la web no queda como cargado por el local, y la base le exige sus datos", async () => {
    const { id } = await book(shop.tenant, { serviceId: shop.corte, barberId: shop.ana.id });
    expect((await turno(id)).origin).toBe("WEB");
    for (const dato of ["clientId", "clientPhone", "clientIp"]) {
      await expect(prisma.appointment.update({ where: { id }, data: { [dato]: null } })).rejects.toThrow();
    }
  });

  it("[004-CA-2] el celular es opcional y, si está, tiene que ser válido", async () => {
    const sin = await loadByShop(shop, { time: "10:00" });
    const vacio = await loadByShop(shop, { time: "11:00", phone: "  " });
    const con = await loadByShop(shop, { time: "12:00", phone: "011 15 4567-8901" });
    expect((await turno(sin.id)).clientPhone).toBeNull();
    expect((await turno(vacio.id)).clientPhone).toBeNull();
    expect((await turno(con.id)).clientPhone).toBe(CELULAR);

    const error = await expectBookingError(loadByShop(shop, { time: "13:00", phone: "1234" }), 400);
    expect(error.message).toBe("Ingresá un celular válido con código de área, o dejalo vacío");
    expect(await cantidad()).toBe(3);
  });

  it("[004-CA-3] sin nombre, con uno larguísimo o con fecha u hora inválida no carga nada", async () => {
    for (const malo of [
      { name: "   " },
      { name: "a".repeat(61) },
      { date: "2026-02-31" },
      { date: "mañana" },
      { time: "25:00" },
      { time: "" },
    ]) {
      await expectBookingError(loadByShop(shop, malo), 400);
    }
    expect(await cantidad()).toBe(0);
    await loadByShop(shop, { name: "a".repeat(60) });
    expect(await cantidad()).toBe(1);
  });

  it("[004-CA-4] el barbero carga solo en su agenda; el admin, en cualquiera activa", async () => {
    const datos = { serviceId: shop.corte, date: MIERCOLES, time: "10:00", name: "Rosa" };
    const ana = barberOf(shop, shop.ana);
    await createShopAppointment(ana, shop.tenant, { ...datos, barberId: shop.ana.id });
    await expectBookingError(createShopAppointment(ana, shop.tenant, { ...datos, barberId: shop.beto.id }), 404);
    await loadByShop(shop, { barberId: shop.beto.id });
    expect(await cantidad()).toBe(2);

    await prisma.barber.update({ where: { id: shop.beto.id }, data: { active: false } });
    await expectBookingError(loadByShop(shop, { barberId: shop.beto.id, time: "12:00" }), 404);
    expect(await cantidad()).toBe(2);
  });

  it("[004-CA-5] un profesional, un servicio o una agenda ajenos dan 404, también al pedir los horarios", async () => {
    const otro = await makeShop("dos");
    await expectBookingError(loadByShop(shop, { barberId: otro.ana.id }), 404);
    await expectBookingError(loadByShop(shop, { serviceId: otro.corte }), 404);
    // Un admin contra el local de otro, aunque le llegara ese local.
    const datos = { serviceId: otro.corte, barberId: otro.ana.id, date: MIERCOLES, time: "10:00", name: "Rosa" };
    await expectBookingError(createShopAppointment(adminOf(shop), otro.tenant, datos), 404);
    expect(await cantidad()).toBe(0);

    await expectBookingError(horarios(MIERCOLES, shop.corte, otro.ana.id), 404);
    await expectBookingError(horarios(MIERCOLES, otro.corte), 404);
    await expectBookingError(
      getShopAvailability(barberOf(shop, shop.ana), shop.tenant, MIERCOLES, shop.corte, shop.beto.id),
      404,
    );
  });
});

describe("horarios", () => {
  it("[004-CA-6] la web ve ocupado todo lo que dura el servicio", async () => {
    const { id } = await loadByShop(shop, { serviceId: shop.combo });
    expect(await locksOf(id)).toHaveLength(60 / LOCK_UNIT_MIN);
    expect(await slotsOf(shop.tenant, MIERCOLES, shop.corte, shop.ana.id)).toMatchObject({
      "09:30": true,
      "10:00": false,
      "10:30": false,
      "11:00": true,
    });
  });

  it("[004-CA-7] no se carga encima de un turno, de uno pendiente ni de un bloqueo", async () => {
    await loadByShop(shop, { time: "10:00" });
    await book(shop.tenant, { serviceId: shop.corte, barberId: shop.ana.id, time: "11:00" }); // pendiente
    await createBlock(adminOf(shop), shop.tenant, {
      barberId: shop.ana.id,
      date: MIERCOLES,
      from: "12:00",
      to: "12:30",
    });
    for (const time of ["10:00", "11:00", "12:00"]) {
      const error = await expectBookingError(loadByShop(shop, { time }), 409);
      expect(error.message).toBe("Ese horario ya está ocupado. Elegí otro.");
    }
    await expectBookingError(loadByShop(shop, { time: "11:30", serviceId: shop.combo }), 409); // pisa el bloqueo
    expect(await cantidad()).toBe(2);
    expect(await horarios(MIERCOLES)).toMatchObject({ "10:00": false, "10:30": true, "11:00": false, "12:00": false });
  });

  it("[004-CA-8] la web y el local a la vez: uno solo se queda con el horario", async () => {
    const intentos = await Promise.allSettled([
      loadByShop(shop),
      book(shop.tenant, { serviceId: shop.corte, barberId: shop.ana.id }),
      loadByShop(shop, { name: "Otra" }),
    ]);
    expect(intentos.filter((i) => i.status === "fulfilled")).toHaveLength(1);
    for (const i of intentos) {
      if (i.status === "rejected") {
        expect(i.reason).toBeInstanceOf(BookingError);
        expect(i.reason.status).toBe(409);
      }
    }
    expect(await cantidad()).toBe(1);
  });

  it("[004-CA-9] hoy ofrece todo el día, aunque haya empezado o pasado; un día anterior no", async () => {
    setNow(zonedInstant(MIERCOLES, "15:10"));
    expect(await horarios(MIERCOLES)).toMatchObject({ "09:00": true, "15:00": true, "15:30": true });
    await loadByShop(shop, { time: "09:00" });
    await loadByShop(shop, { time: "15:00" });

    const error = await expectBookingError(loadByShop(shop, { date: LUNES }), 400);
    expect(error.message).toBe("No se pueden cargar turnos en días que ya pasaron");
    await expectBookingError(horarios(LUNES), 400);
    // La web sigue pidiendo la anticipación mínima.
    expect(await slotsOf(shop.tenant, MIERCOLES, shop.corte, shop.ana.id)).not.toHaveProperty("15:30");
  });

  it("[004-CA-10] fuera de horario, después del cierre o en un día no abierto da 400", async () => {
    await updateBarber(shop.tenant, shop.ana.id, { weeklyHours: [{ weekday: 3, open: "12:00", close: "18:00" }] });
    for (const malo of [
      { time: "10:00" }, // el local abre, pero Ana no
      { time: "17:30", serviceId: shop.combo }, // termina después de que Ana se va
      { time: "12:10" }, // fuera de la grilla
      { date: "2026-10-06", time: "12:00" }, // Ana no trabaja los martes
      { date: DOMINGO }, // cerrado
      { date: "2026-12-02" }, // más allá de los días abiertos
    ]) {
      await expectBookingError(loadByShop(shop, malo), 400);
    }
    expect(await cantidad()).toBe(0);
    await loadByShop(shop, { time: "17:30" });
  });
});

describe("límites de los clientes", () => {
  it("[004-CA-11] no cuenta para el turno activo por cliente, ni en un sentido ni en el otro", async () => {
    const cliente = await makeClient(CELULAR);
    await loadByShop(shop, { time: "10:00", phone: CELULAR });
    await loadByShop(shop, { time: "11:00", phone: CELULAR });
    await book(shop.tenant, { serviceId: shop.corte, barberId: shop.ana.id, time: "12:00" }, { client: cliente });
    await loadByShop(shop, { time: "13:00", phone: CELULAR });
    expect(await cantidad()).toBe(4);
  });

  it("[004-CA-12] no gasta las reservas por hora de quien reserva desde el wifi del local", async () => {
    for (const time of ["09:00", "09:30", "10:00", "10:30", "11:00"]) await loadByShop(shop, { time });
    const reservar = (time: string) =>
      book(shop.tenant, { serviceId: shop.corte, barberId: shop.beto.id, time }, { ip: "9.9.9.9" });
    for (const time of ["09:00", "10:00", "11:00"]) await reservar(time);
    await expectBookingError(reservar("12:00"), 429);
    expect(await prisma.appointment.count({ where: { origin: "LOCAL", clientIp: null } })).toBe(5);
  });
});

describe("después de cargarlo", () => {
  it("[004-CA-13] se marca la asistencia cuando ya empezó, no antes", async () => {
    const { id } = await loadByShop(shop);
    await expectBookingError(markAttendance(adminOf(shop), id, "ASISTIO"), 409);
    setNow(zonedInstant(MIERCOLES, "10:00"));
    await markAttendance(barberOf(shop, shop.ana), id, "ASISTIO");
    expect((await turno(id)).attendance).toBe("ASISTIO");
    await expectBookingError(markAttendance(barberOf(shop, shop.beto), id, "NO_VINO"), 404);
  });

  it("[004-CA-14] se cancela aunque haya empezado y libera el horario", async () => {
    const { id } = await loadByShop(shop);
    setNow(zonedInstant(MIERCOLES, "10:10"));
    await adminCancel(adminOf(shop), id);
    expect(await turno(id)).toMatchObject({ status: "CANCELADO", cancelReason: "BARBERO" });
    expect(await locksOf(id)).toHaveLength(0);
    await loadByShop(shop);
  });

  it("[004-CA-15] el WhatsApp lleva los datos del turno y sin celular no hay link", async () => {
    await loadByShop(shop, { time: "15:00", phone: CELULAR });
    await loadByShop(shop, { time: "16:00" });
    const web = await book(shop.tenant, { serviceId: shop.corte, barberId: shop.ana.id, time: "17:00" });
    const { appointments } = await getAgenda(adminOf(shop), shop.tenant, MIERCOLES);
    const [con, sin, deLaWeb] = appointments.map((a) => clientWhatsapp(a));

    const link = new URL(con!);
    expect(link.pathname).toBe(`/${CELULAR}`);
    expect(link.searchParams.get("text")).toBe(
      "Hola Rosa! Te anoté un turno: Corte con Ana el miércoles 7 de octubre a las 15:00.",
    );
    expect(sin).toBeNull();
    expect(new URL(deLaWeb!).searchParams.get("text")).toBe(
      `Hola ${web.clientName}! Te escribo por tu turno ${web.code}.`,
    );
  });

  it("[004-CA-16] no aparece en Mis turnos de quien tiene ese celular, y cargarlo no lo revela", async () => {
    const cliente = await makeClient(CELULAR);
    const conCuenta = await loadByShop(shop, { time: "10:00", phone: CELULAR });
    const sinCuenta = await loadByShop(shop, { time: "11:00", phone: "11 4567-8902" });
    expect(Object.keys(conCuenta)).toEqual(Object.keys(sinCuenta));
    expect((await turno(conCuenta.id)).clientId).toBeNull();
    expect(await listClientAppointments(cliente.id)).toEqual({ upcoming: [], past: [] });
  });
});

describe("métricas", () => {
  const MARTES = "2026-10-06";

  it("[004-CA-17] cuenta igual que uno de la web", async () => {
    const vino = await loadByShop(shop, { time: "10:00", serviceId: shop.combo });
    const noVino = await loadByShop(shop, { time: "12:00" });
    const cancelado = await loadByShop(shop, { time: "13:00" });
    await adminCancel(adminOf(shop), cancelado.id);
    setNow(zonedInstant(MIERCOLES, "19:00"));
    await markAttendance(adminOf(shop), vino.id, "ASISTIO");
    await markAttendance(adminOf(shop), noVino.id, "NO_VINO");

    const m = await getMetrics(shop.tenant, MARTES, MIERCOLES);
    expect(m).toMatchObject({ appointments: 2, attended: 1, noShow: 1, cancelled: 1, revenue: 17000, noShowRate: 0.5 });
    expect(m.cancellationRate).toBeCloseTo(1 / 3);
    expect(m.services.map((s) => s.name).sort()).toEqual(["Combo", "Corte"]);
    expect(m.barbers).toMatchObject([{ name: "Ana", count: 2, revenue: 17000 }]);
    expect(m.byWeekday[3]).toBe(2);
    expect(m.byHour).toEqual([
      { hour: 10, count: 1 },
      { hour: 12, count: 1 },
    ]);
  });

  it("[004-CA-18] cada celular es una persona, sin repetir a quien ya reservó en la web", async () => {
    // Antes del período: Rosa vino por teléfono y el habitual reservó en la web.
    const habitual = await makeClient("5491145678909");
    await loadByShop(shop, { date: LUNES, time: "10:00", phone: CELULAR });
    const viejo = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: LUNES, time: "11:00" },
      { client: habitual },
    );
    await adminConfirm(adminOf(shop), viejo.id);
    // Un turno cancelado antes del período no la hace recurrente.
    const cancelado = await loadByShop(shop, { date: LUNES, time: "12:00", phone: "11 4567-8903" });
    await adminCancel(adminOf(shop), cancelado.id);

    await loadByShop(shop, { time: "09:00", phone: CELULAR }); // Rosa: recurrente
    await loadByShop(shop, { time: "09:30", phone: CELULAR }); // la misma persona
    await loadByShop(shop, { time: "10:00", phone: "11 4567-8903" }); // nueva
    await loadByShop(shop, { time: "10:30", phone: habitual.phone }); // recurrente por su turno de la web
    const nuevo = await makeClient("5491145678904");
    await book(shop.tenant, { serviceId: shop.corte, barberId: shop.ana.id, time: "11:00" }, { client: nuevo });
    await loadByShop(shop, { time: "11:30", phone: nuevo.phone }); // la misma persona que en la web

    expect(await getMetrics(shop.tenant, MARTES, MIERCOLES)).toMatchObject({
      appointments: 6,
      clients: 4,
      newClients: 2,
      returningClients: 2,
      withoutPhone: 0,
    });
  });

  it("[004-CA-18] quien reserva en la web es recurrente si antes vino por teléfono; en otro local no cuenta", async () => {
    const cliente = await makeClient(CELULAR);
    const otro = await makeShop("dos");
    for (const s of [shop, otro]) {
      await book(s.tenant, { serviceId: s.corte, barberId: s.ana.id }, { client: cliente });
    }
    await loadByShop(shop, { date: LUNES, phone: CELULAR });
    expect(await getMetrics(shop.tenant, MARTES, MIERCOLES)).toMatchObject({ clients: 1, returningClients: 1 });
    expect(await getMetrics(otro.tenant, MARTES, MIERCOLES)).toMatchObject({ clients: 1, returningClients: 0 });
  });

  it("[004-CA-19] sin celular no suma clientes y se informa cuántos turnos son", async () => {
    await loadByShop(shop, { time: "09:00" });
    await loadByShop(shop, { time: "10:00" });
    await loadByShop(shop, { time: "11:00", phone: CELULAR });
    const cancelado = await loadByShop(shop, { time: "12:00" });
    await adminCancel(adminOf(shop), cancelado.id);
    expect(await getMetrics(shop.tenant, MARTES, MIERCOLES)).toMatchObject({
      appointments: 3,
      clients: 1,
      newClients: 1,
      returningClients: 0,
      withoutPhone: 2,
    });
  });
});
