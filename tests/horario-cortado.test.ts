import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

import { BarbersEditor } from "@/components/barbers-editor";
import {
  addBreak,
  copyToOpenDays,
  removeBreak,
  WeekHoursFields,
  weekRowsFrom,
  weekRowsPayload,
} from "@/components/week-hours";
import { barberPatchSchema, settingsSchema, updateBarber, updateSettings } from "@/lib/admin-config";
import {
  adminCancel,
  adminConfirm,
  ANY_BARBER,
  createBlock,
  getAgenda,
  getAvailability,
  getShopAvailability,
  listClientAppointments,
  markAttendance,
  restoreSelection,
} from "@/lib/booking";
import { prisma } from "@/lib/db";
import { palabras } from "@/lib/rubros";
import { describeWeek, gridTimes } from "@/lib/schedule";
import { zonedInstant } from "@/lib/time";
import {
  adminOf,
  AHORA,
  book,
  expectBookingError,
  loadByShop,
  LUNES,
  makeClient,
  makeShop,
  MIERCOLES,
  resetDb,
  setNow,
  slotsOf,
  type Shop,
} from "./fixtures";

type Franja = [open: string, close: string];
const MANANA: Franja = ["09:00", "13:00"];
const TARDE: Franja = ["16:00", "20:00"];
const CORRIDO: Franja = ["09:00", "20:00"];
const LUN_A_SAB = [1, 2, 3, 4, 5, 6];
const JUEVES = "2026-10-08";

/** Lo que manda la pantalla: una entrada por franja. */
const dias = (franjas: Franja[], weekdays = LUN_A_SAB) =>
  weekdays.flatMap((weekday) => franjas.map(([open, close]) => ({ weekday, open, close })));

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

async function guardarLocal(weeklyHours: unknown, s = shop, otros: object = {}) {
  const { name, address, whatsapp, slotDurationMin, bookingWindowDays, minNoticeMin } = s.tenant;
  const datos = { name, rubro: "BARBERIA", address, whatsapp, slotDurationMin, bookingWindowDays, minNoticeMin };
  const result = await updateSettings(s.tenant, settingsSchema.parse({ ...datos, weeklyHours, ...otros }));
  s.tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: s.tenant.id } });
  return result;
}

const guardarProfesional = (barber: { id: string }, weeklyHours: unknown, s = shop) =>
  updateBarber(s.tenant, barber.id, barberPatchSchema(palabras("BARBERIA")).parse({ weeklyHours }));

const horas = async (barberId: string, serviceId = shop.corte) =>
  Object.keys(await slotsOf(shop.tenant, MIERCOLES, serviceId, barberId));

const horarioDe = async (barber: { id: string }) =>
  (await prisma.barber.findUniqueOrThrow({ where: { id: barber.id } })).weeklyHours;

describe("cargar el corte", () => {
  it("[006-CA-1] guarda las dos franjas del local y de un profesional, sin tocar los demás días", async () => {
    await guardarLocal([...dias([MANANA, TARDE], [3]), ...dias([CORRIDO], [1, 2, 4, 5, 6])]);
    const filas = weekRowsFrom(shop.tenant.weeklyHours);
    expect(filas[3]).toEqual({ open: true, from: "09:00", to: "13:00", second: { from: "16:00", to: "20:00" } });
    expect(filas[4]).toEqual({ open: true, from: "09:00", to: "20:00", second: null });
    expect(filas[0].open).toBe(false);

    await guardarProfesional(shop.ana, dias([["10:00", "12:00"], TARDE], [3]));
    const propias = weekRowsFrom(await horarioDe(shop.ana));
    expect(propias[3]).toEqual({ open: true, from: "10:00", to: "12:00", second: { from: "16:00", to: "20:00" } });
    // Lo que vuelve a mandar la pantalla sin tocar nada es lo mismo que se cargó.
    expect(weekRowsPayload(propias)).toEqual(dias([["10:00", "12:00"], TARDE], [3]));
  });

  it("[006-CA-1] agregar el corte propone de 13 a 16 si entra en el día; si no, deja las horas vacías", () => {
    const dia = { open: true, from: "09:00", to: "20:00", second: null };
    expect(addBreak(dia, 30)).toEqual({ ...dia, to: "13:00", second: { from: "16:00", to: "20:00" } });
    expect(addBreak({ ...dia, to: "14:00" }, 30)).toEqual({ ...dia, to: "", second: { from: "", to: "14:00" } });
    // 13:00 no está en una grilla de 45 minutos.
    expect(addBreak(dia, 45)).toEqual({ ...dia, to: "", second: { from: "", to: "20:00" } });
  });

  it("[006-CA-1] la pantalla muestra las dos franjas y ofrece agregar o quitar el corte", () => {
    const html = renderToStaticMarkup(
      createElement(WeekHoursFields, {
        value: weekRowsFrom(JSON.stringify({ 1: [...MANANA, ...TARDE], 2: CORRIDO })),
        onChange: () => {},
        unit: 30,
        legend: "Días y horarios de atención",
        idPrefix: "local",
      }),
    );
    for (const hora of [...MANANA, ...TARDE]) expect(html).toContain(`value="${hora}"`);
    expect(html.match(/Quitar corte/g)).toHaveLength(1);
    expect(html.match(/Agregar corte/g)).toHaveLength(1);
  });

  it("[006-CA-2] quitar el corte deja una franja, de la primera apertura al último cierre", async () => {
    await guardarLocal(dias([MANANA, TARDE]));
    const filas = weekRowsFrom(shop.tenant.weeklyHours);
    filas[3] = removeBreak(filas[3]);
    expect(filas[3]).toEqual({ open: true, from: "09:00", to: "20:00", second: null });
    await guardarLocal(weekRowsPayload(filas));
    expect(await horas(shop.ana.id)).toContain("14:00");
    expect(JSON.parse(shop.tenant.weeklyHours)).toMatchObject({ 3: CORRIDO, 4: [...MANANA, ...TARDE] });
  });

  it("[006-CA-3] copiar un día lleva el corte, o lo saca, a los demás días marcados", () => {
    const filas = weekRowsFrom(JSON.stringify({ 1: [...MANANA, ...TARDE], 2: CORRIDO, 6: ["10:00", "14:00"] }));
    const conCorte = copyToOpenDays(filas, 1);
    for (const dia of [1, 2, 6]) expect(conCorte[dia]).toEqual(filas[1]);
    expect(conCorte[0].open).toBe(false);
    const sinCorte = copyToOpenDays(filas, 2);
    for (const dia of [1, 2, 6]) expect(sinCorte[dia]).toEqual(filas[2]);
  });

  it("[006-CA-4] rechaza franjas mal cargadas, dice el día y no guarda nada", async () => {
    const antes = shop.tenant.weeklyHours;
    const casos: [Franja[], RegExp][] = [
      [[["13:00", "09:00"], TARDE], /^Miércoles: el cierre/],
      [[MANANA, ["20:00", "16:00"]], /^Miércoles: el cierre/],
      [[["09:00", "17:00"], TARDE], /^Miércoles: la segunda franja/],
      [[["09:00", "16:00"], TARDE], /^Miércoles: la segunda franja/],
      [[TARDE, MANANA], /^Miércoles: la segunda franja/],
      [[["09:00", "11:00"], ["12:00", "14:00"], TARDE], /^Miércoles: se pueden cargar hasta dos franjas por día$/],
      [[MANANA, ["16:10", "20:00"]], /^Miércoles: .*unidad de agenda de 30 minutos/],
    ];
    for (const [franjas, mensaje] of casos) {
      const mal = [...dias([CORRIDO], [1, 2]), ...dias(franjas, [3])];
      expect((await expectBookingError(guardarLocal(mal), 400)).message).toMatch(mensaje);
      expect((await expectBookingError(guardarProfesional(shop.ana, mal), 400)).message).toMatch(mensaje);
    }
    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: shop.tenant.id } });
    expect(tenant.weeklyHours).toBe(antes);
    expect(await horarioDe(shop.ana)).toBeNull();

    // Los siete días con corte entran.
    await guardarLocal(dias([MANANA, TARDE], [0, ...LUN_A_SAB]));
  });
});

describe("horarios que se ofrecen", () => {
  beforeEach(() => guardarLocal(dias([MANANA, TARDE])));

  it("[006-CA-5] la web ofrece la mañana y la tarde, y nada durante el corte", async () => {
    const esperados = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30"].concat(
      ["16:00", "16:30", "17:00", "17:30", "18:00", "18:30", "19:00", "19:30"], //
    );
    expect(await horas(shop.ana.id)).toEqual(esperados);
    expect(await horas(ANY_BARBER)).toEqual(esperados);
  });

  it("[006-CA-6] un servicio de 60 minutos entra completo en una franja o no se ofrece", async () => {
    const ofrecidos = await horas(shop.ana.id, shop.combo);
    expect(ofrecidos).toContain("12:00");
    expect(ofrecidos).not.toContain("12:30");
    expect(ofrecidos[ofrecidos.indexOf("12:00") + 1]).toBe("16:00");
    expect(ofrecidos.at(-1)).toBe("19:00");
  });

  it("[006-CA-7] un servicio que no entra en ninguna franja no se ofrece ese día", async () => {
    const largo = await prisma.service.create({
      data: { tenantId: shop.tenant.id, name: "Color", price: 1, durationMin: 300 },
    });
    expect(await getAvailability(shop.tenant, MIERCOLES, largo.id, ANY_BARBER)).toMatchObject({
      open: false,
      slots: [],
    });
  });

  it("[006-CA-8] la web rechaza un turno en el corte o que lo pisa", async () => {
    for (const time of ["13:00", "14:00", "15:30"]) {
      await expectBookingError(book(shop.tenant, { serviceId: shop.corte, barberId: shop.ana.id, time }), 400);
    }
    await expectBookingError(book(shop.tenant, { serviceId: shop.combo, barberId: ANY_BARBER, time: "12:30" }), 400);
    expect(await prisma.appointment.count()).toBe(0);
    await book(shop.tenant, { serviceId: shop.combo, barberId: shop.ana.id, time: "12:00" });
    await book(shop.tenant, { serviceId: shop.combo, barberId: shop.ana.id, time: "16:00" });
  });

  it("[006-CA-9] los turnos cargados a mano respetan el corte", async () => {
    const { slots } = await getShopAvailability(
      adminOf(shop),
      shop.tenant,
      MIERCOLES,
      shop.corte,
      shop.ana.id, //
    );
    expect(slots.map((s) => s.time)).toEqual(await horas(shop.ana.id));
    await expectBookingError(loadByShop(shop, { time: "14:00" }), 400);
    await expectBookingError(loadByShop(shop, { time: "12:30", serviceId: shop.combo }), 400);
    expect(await prisma.appointment.count()).toBe(0);
    await loadByShop(shop, { time: "16:00" });
  });
});

describe("local y profesionales", () => {
  it("[006-CA-10] un profesional sin horario propio sigue el corte del local", async () => {
    expect(await horas(shop.ana.id)).toContain("14:00");
    await guardarLocal(dias([MANANA, TARDE]));
    expect(await horarioDe(shop.ana)).toBeNull();
    expect(await horas(shop.ana.id)).not.toContain("14:00");
  });

  it("[006-CA-11] un horario propio corrido se recorta con el corte del local", async () => {
    await guardarProfesional(shop.ana, dias([["11:00", "18:00"]]));
    await guardarLocal(dias([MANANA, TARDE]));
    expect(await horas(shop.ana.id)).toEqual(["11:00", "11:30", "12:00", "12:30", "16:00", "16:30", "17:00", "17:30"]);
  });

  it("[006-CA-12] si solo corta un profesional, los demás se siguen ofreciendo", async () => {
    await guardarProfesional(shop.ana, dias([MANANA, ["14:00", "20:00"]]));
    expect(await horas(shop.ana.id)).not.toContain("13:00");
    expect(await horas(shop.ana.id)).toContain("14:00");
    expect(await horas(shop.beto.id)).toContain("13:00");
    expect(await horas(ANY_BARBER)).toContain("13:00");
    const turno = await book(shop.tenant, { serviceId: shop.corte, barberId: ANY_BARBER, time: "13:00" });
    expect(turno.barberId).toBe(shop.beto.id);
  });

  it("[006-CA-13] con cortes distintos se ofrece solo lo que está en el horario de los dos", async () => {
    await guardarLocal(dias([MANANA, TARDE]));
    await guardarProfesional(
      shop.ana,
      dias([
        ["08:00", "11:00"],
        ["12:00", "17:00"],
      ]),
    );
    expect(await horas(shop.ana.id)).toEqual(["09:00", "09:30", "10:00", "10:30", "12:00", "12:30", "16:00", "16:30"]);
  });
});

describe("bloqueos", () => {
  beforeEach(() => guardarLocal(dias([MANANA, TARDE])));
  const bloquear = (from: string, to: string, barberId = shop.ana.id) =>
    createBlock(adminOf(shop), shop.tenant, { barberId, date: MIERCOLES, from, to });

  it("[006-CA-14] un bloqueo puede ir de la mañana a la tarde, o todo el día", async () => {
    await bloquear("12:00", "17:00");
    expect(await prisma.blockedSlot.count()).toBe(1);
    expect(await slotsOf(shop.tenant, MIERCOLES, shop.corte, shop.ana.id)).toMatchObject({
      "11:30": true,
      "12:00": false,
      "12:30": false,
      "16:00": false,
      "16:30": false,
      "17:00": true,
    });
    await bloquear("09:00", "20:00", shop.beto.id);
    const beto = await slotsOf(shop.tenant, MIERCOLES, shop.corte, shop.beto.id);
    expect(Object.values(beto).some(Boolean)).toBe(false);
  });

  it("[006-CA-15] un bloqueo que empieza o termina en el corte se rechaza y dice las dos franjas", async () => {
    for (const [from, to] of [
      ["13:00", "17:00"],
      ["14:00", "15:00"],
      ["12:00", "14:00"],
      ["12:00", "16:00"],
    ]) {
      const error = await expectBookingError(bloquear(from, to), 400);
      expect(error.message).toContain("(09:00 a 13:00 y 16:00 a 20:00)");
    }
    expect(await prisma.blockedSlot.count()).toBe(0);
    await bloquear("12:00", "13:00");
    await bloquear("16:00", "17:00");
  });

  it("[006-CA-15] el panel ofrece para bloquear solo horas de atención", () => {
    const franjas = [
      { open: "09:00", close: "10:00" },
      { open: "16:00", close: "17:00" },
    ];
    expect(gridTimes(franjas, 30)).toEqual({
      starts: ["09:00", "09:30", "16:00", "16:30"],
      ends: ["09:30", "10:00", "16:30", "17:00"],
    });
  });
});

describe("turnos ya dados", () => {
  it("[006-CA-16] un turno que queda en el corte sigue en pie y se gestiona como cualquiera", async () => {
    const client = await makeClient();
    const turno = await book(shop.tenant, { serviceId: shop.corte, barberId: shop.ana.id, time: "14:00" }, { client });
    const otro = await loadByShop(shop, { time: "14:00", barberId: shop.beto.id });
    await guardarLocal(dias([MANANA, TARDE]));

    const { appointments } = await getAgenda(adminOf(shop), shop.tenant, MIERCOLES);
    expect(appointments.map((a) => a.id).sort()).toEqual([turno.id, otro.id].sort());
    expect(JSON.stringify(await listClientAppointments(client.id))).toContain(turno.id);
    await adminConfirm(adminOf(shop), turno.id);
    await adminCancel(adminOf(shop), otro.id);
    setNow(zonedInstant(MIERCOLES, "14:10"));
    await markAttendance(adminOf(shop), turno.id, "ASISTIO");
    const final = await prisma.appointment.findUniqueOrThrow({ where: { id: turno.id } });
    expect(final).toMatchObject({ status: "CONFIRMADO", attendance: "ASISTIO" });
  });

  it("[006-CA-17] al cambiar el horario del local avisa cuántos turnos quedan afuera y qué días", async () => {
    await loadByShop(shop, { time: "14:00" });
    expect(await guardarLocal(dias([MANANA, TARDE]))).toEqual({
      notice:
        "Quedó 1 turno fuera del nuevo horario: miércoles 7 de octubre. " +
        "Sigue en pie; si no podés atenderlo, cancelalo desde la agenda.",
    });
    expect(shop.tenant.weeklyHours).toContain("16:00");

    await guardarLocal(dias([CORRIDO]));
    await loadByShop(shop, { time: "12:30", serviceId: shop.combo, barberId: shop.beto.id }); // termina 13:30
    await loadByShop(shop, { time: "15:00", date: JUEVES });
    expect(await guardarLocal(dias([MANANA, TARDE]))).toEqual({
      notice:
        "Quedaron 3 turnos fuera del nuevo horario: miércoles 7 y jueves 8 de octubre. " +
        "Siguen en pie; si no podés atenderlos, cancelalos desde la agenda.",
    });
  });

  it("[006-CA-17] con muchos días nombra los primeros y cuenta el resto", async () => {
    for (let dia = 26; dia <= 31; dia++) await loadByShop(shop, { date: `2026-10-${dia}`, time: "14:00" });
    await loadByShop(shop, { date: "2026-11-02", time: "14:00" });
    const { notice } = await guardarLocal(dias([MANANA, TARDE]));
    expect(notice).toContain(
      "Quedaron 7 turnos fuera del nuevo horario: " +
        "lunes 26, martes 27, miércoles 28, jueves 29, viernes 30 de octubre y 2 días más.",
    );
    await prisma.appointment.deleteMany({ where: { startsAt: { lt: zonedInstant("2026-10-31", "00:00") } } });
    await guardarLocal(dias([CORRIDO]));
    expect((await guardarLocal(dias([MANANA, TARDE]))).notice).toContain(
      ": sábado 31 de octubre y lunes 2 de noviembre.",
    );
  });

  it("[006-CA-17] al cambiar el de un profesional cuenta solo los suyos", async () => {
    await loadByShop(shop, { time: "14:00" });
    await loadByShop(shop, { time: "14:00", barberId: shop.beto.id });
    expect((await guardarProfesional(shop.ana, dias([MANANA, TARDE]))).notice).toMatch(/^Quedó 1 turno /);
    // El corte del local no le cambia nada a Ana, que ya lo tenía: solo cuenta el de Beto.
    expect((await guardarLocal(dias([MANANA, TARDE]))).notice).toMatch(/^Quedó 1 turno /);
  });

  it("[006-CA-17] no avisa si no queda nadie afuera, si guardó otra cosa o si el turno ya no cuenta", async () => {
    await loadByShop(shop, { time: "10:00" });
    expect(await guardarLocal(dias([MANANA, TARDE]))).toEqual({ notice: null });
    await guardarLocal(dias([CORRIDO]));

    const cancelado = await loadByShop(shop, { time: "14:00" });
    await adminCancel(adminOf(shop), cancelado.id);
    // Reserva de la web que nadie confirmó: a los 15 minutos venció.
    await book(shop.tenant, { serviceId: shop.corte, barberId: shop.ana.id, time: "15:00" });
    await loadByShop(shop, { date: LUNES, time: "14:00" });
    setNow(zonedInstant(LUNES, "14:10")); // el de hoy ya empezó
    expect(await guardarLocal(dias([MANANA, TARDE]))).toEqual({ notice: null });

    await prisma.tenant.update({
      where: { id: shop.tenant.id },
      data: { weeklyHours: JSON.stringify({ 3: CORRIDO }) },
    });
    shop.tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: shop.tenant.id } });
    await loadByShop(shop, { time: "14:00" });
    await guardarLocal(dias([MANANA, TARDE], [3]));
    expect(await guardarLocal(dias([MANANA, TARDE], [3]), shop, { address: "Otra 123" })).toEqual({ notice: null });
    expect(
      await updateBarber(shop.tenant, shop.ana.id, { name: "Ana María" }), //
    ).toEqual({ notice: null });
  });

  it("[006-CA-18] quien eligió un horario que quedó en el corte elige otro sin empezar de nuevo", async () => {
    const elegido = { servicio: String(shop.corte), profesional: shop.ana.id, dia: MIERCOLES, hora: "14:00" };
    expect((await restoreSelection(shop.tenant, elegido)).lost).toBeNull();
    await guardarLocal(dias([MANANA, TARDE]));
    const { selection, lost, slots } = await restoreSelection(shop.tenant, elegido);
    expect(lost).toBe("horario");
    expect(selection).toEqual({ serviceId: shop.corte, barberId: shop.ana.id, date: MIERCOLES, time: null });
    expect(slots).toContainEqual({ time: "16:00", available: true });
  });
});

describe("lo ya cargado y lo que se muestra", () => {
  it("[006-CA-19] un horario cargado antes del cambio sigue igual, sin volver a cargarlo", async () => {
    // Tal como quedó guardado por la versión anterior.
    const viejo = '{"3":["09:00","20:00"],"6":["10:00","14:00"]}';
    await prisma.tenant.update({ where: { id: shop.tenant.id }, data: { weeklyHours: viejo } });
    await prisma.barber.update({ where: { id: shop.ana.id }, data: { weeklyHours: '{"3":["12:00","15:00"]}' } });
    shop.tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: shop.tenant.id } });

    expect(await horas(shop.ana.id)).toEqual(["12:00", "12:30", "13:00", "13:30", "14:00", "14:30"]);
    expect(await horas(shop.beto.id)).toHaveLength(22);
    expect(describeWeek(viejo)).toEqual(["Miércoles 09:00 a 20:00", "Sábado 10:00 a 14:00"]);
    // Guardar sin tocar nada lo deja escrito igual.
    await guardarLocal(weekRowsPayload(weekRowsFrom(viejo)));
    expect(shop.tenant.weeklyHours).toBe(viejo);
  });

  it("[006-CA-20] el horario dice las dos franjas y junta los días iguales", async () => {
    await guardarLocal([...dias([MANANA, TARDE], [1, 2, 3, 4, 5]), ...dias([["09:00", "13:00"]], [6])]);
    const lineas = ["Lunes a Viernes 09:00 a 13:00 y 16:00 a 20:00", "Sábado 09:00 a 13:00"];
    expect(describeWeek(shop.tenant.weeklyHours)).toEqual(lineas);

    const html = renderToStaticMarkup(
      createElement(BarbersEditor, {
        barbers: [
          {
            id: "a",
            name: "Ana",
            weeklyHours: shop.tenant.weeklyHours,
            sortOrder: 0,
            active: true,
            appointmentCount: 0,
            user: null,
            isMe: false,
          },
        ],
        rubro: "BARBERIA",
        unit: 30,
        localHours: shop.tenant.weeklyHours,
        canAddMe: false,
      }),
    );
    expect(html).toContain(lineas.join(" · "));
  });
});

describe("aislamiento", () => {
  it("[006-CA-21] no se cambia el horario de un profesional ajeno ni se cuentan turnos de otro local", async () => {
    const otro = await makeShop("dos");
    await loadByShop(otro, { time: "14:00" });
    await expectBookingError(guardarProfesional(otro.ana, dias([MANANA, TARDE])), 404);
    expect(await horarioDe(otro.ana)).toBeNull();

    expect(await guardarLocal(dias([MANANA, TARDE]))).toEqual({ notice: null });
    expect((await guardarLocal(dias([MANANA, TARDE]), otro)).notice).toMatch(/^Quedó 1 turno /);
  });
});
