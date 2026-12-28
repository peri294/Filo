import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as cronAvisos } from "@/app/api/cron/avisos/route";
import {
  adminCancel,
  adminConfirm,
  adminReject,
  cancelByClient,
  CASH_HOLD_MIN,
  markClientNotified,
  NOTIFIED_HOLD_HOURS,
  releaseExpired,
} from "@/lib/booking";
import { prisma } from "@/lib/db";
import { devOutbox } from "@/lib/email";
import { isAuthorizedCron, reminderAt, runScheduledNotifications } from "@/lib/notifications";
import { requestCode } from "@/lib/otp";
import { hashPassword } from "@/lib/passwords";
import { zonedInstant } from "@/lib/time";
import {
  adminOf,
  advance,
  AHORA,
  book,
  loadByShop,
  LUNES,
  makeClient,
  makeShop,
  MIERCOLES,
  resetDb,
  setNow,
  type Shop,
} from "./fixtures";

const VIERNES = "2026-10-09";
const JUEVES = "2026-10-08";

let shop: Shop;
let staffSeq = 0;

async function makeStaff(
  s: Shop,
  opts: { role: "ADMIN" | "BARBER"; barberId?: string | null; email?: string | null; active?: boolean },
) {
  staffSeq++;
  return prisma.staffUser.create({
    data: {
      phone: `549115500${String(staffSeq).padStart(4, "0")}`,
      email: opts.email === undefined ? null : opts.email,
      passwordHash: await hashPassword("clave-segura"),
      name: `Staff ${staffSeq}`,
      role: opts.role,
      tenantId: s.tenant.id,
      barberId: opts.barberId ?? null,
      active: opts.active ?? true,
    },
  });
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  setNow(AHORA);
  devOutbox.length = 0;
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("EMAIL_FROM", "");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://filo.example.com");
  await resetDb();
  shop = await makeShop("uno");
  shop.tenant = await prisma.tenant.update({
    where: { id: shop.tenant.id },
    data: { name: "Prueba Filo", address: "Av. Corrientes 1234", whatsapp: "5491122334455" },
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("avisos al cliente", () => {
  it("[007-CA-1] al confirmar un turno pendiente le llega un email al cliente con todos los datos y el link", async () => {
    const client = await makeClient();
    const appt = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "18:00" },
      { client },
    );
    expect(devOutbox).toHaveLength(0);

    await adminConfirm(adminOf(shop), appt.id);

    expect(devOutbox).toHaveLength(1);
    const mail = devOutbox[0];
    expect(mail.to).toBe(client.email);
    expect(mail.subject).toContain("Prueba Filo");
    expect(mail.subject).toContain("viernes 9 de octubre");
    expect(mail.subject).toContain("18:00");
    expect(mail.text).toContain("Av. Corrientes 1234");
    expect(mail.text).toContain("Corte");
    expect(mail.text).toContain("Ana");
    expect(mail.text).toMatch(/12\.000/);
    expect(mail.text).toContain(`https://filo.example.com/uno/turno/${appt.accessToken}`);
  });

  it("[007-CA-2] al rechazar o cancelar un turno activo futuro le llega un email con link para reservar otro", async () => {
    const c1 = await makeClient();
    const c2 = await makeClient();
    const pending = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "10:00" },
      { client: c1 },
    );
    const confirmed = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.beto.id, date: VIERNES, time: "11:00" },
      { client: c2 },
    );
    await adminConfirm(adminOf(shop), confirmed.id);
    devOutbox.length = 0;

    await adminReject(adminOf(shop), pending.id);
    await adminCancel(adminOf(shop), confirmed.id);

    expect(devOutbox).toHaveLength(2);
    const rejected = devOutbox.find((m) => m.to === c1.email)!;
    const cancelled = devOutbox.find((m) => m.to === c2.email)!;
    expect(rejected.subject).toMatch(/no pudo tomar/i);
    expect(rejected.text).toContain("https://filo.example.com/uno/reservar");
    expect(cancelled.subject).toMatch(/canceló/i);
    expect(cancelled.text).toContain("https://filo.example.com/uno/reservar");
  });

  it("[007-CA-3] si venció después de tocar 'Ya envié el mensaje' y no pasó su hora, llega un email avisando que se liberó", async () => {
    const client = await makeClient();
    const appt = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "18:00" },
      { client },
    );
    await markClientNotified(client.id, appt.accessToken);
    advance(NOTIFIED_HOLD_HOURS * 60 + 5);

    await runScheduledNotifications();

    expect(devOutbox).toHaveLength(1);
    expect(devOutbox[0].to).toBe(client.email);
    expect(devOutbox[0].subject).toMatch(/no se confirmó/i);
    expect(devOutbox[0].text).toMatch(/liberó/i);
    expect(devOutbox[0].text).toContain("https://filo.example.com/uno/reservar");
  });

  it("[007-CA-4] si el turno ya empezó, confirmar o cancelar desde el local no manda email", async () => {
    const c1 = await makeClient();
    const c2 = await makeClient();
    const a1 = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: LUNES, time: "09:00" },
      { client: c1 },
    );
    const a2 = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.beto.id, date: LUNES, time: "09:00" },
      { client: c2 },
    );
    await markClientNotified(c1.id, a1.accessToken);
    await adminConfirm(adminOf(shop), a2.id);
    // Extendemos el vencimiento de a1 para poder confirmarlo ya empezado y probar CA-4.
    await prisma.appointment.update({
      where: { id: a1.id },
      data: { expiresAt: zonedInstant(LUNES, "10:00") },
    });
    devOutbox.length = 0;

    setNow(zonedInstant(LUNES, "09:15"));
    await adminConfirm(adminOf(shop), a1.id);
    await adminCancel(adminOf(shop), a2.id);
    await runScheduledNotifications();

    expect(devOutbox).toHaveLength(0);
  });

  it("[007-CA-5] si el cliente cancela su turno o vence sin avisar por WhatsApp, no le llega email al cliente", async () => {
    const c1 = await makeClient();
    const c2 = await makeClient();
    const selfCancelled = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "10:00" },
      { client: c1 },
    );
    await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.beto.id, date: VIERNES, time: "11:00" },
      { client: c2 },
    );

    await cancelByClient(c1.id, selfCancelled.accessToken);
    advance(CASH_HOLD_MIN + 5);
    await releaseExpired();
    await runScheduledNotifications();

    expect(devOutbox.filter((m) => m.to === c1.email || m.to === c2.email)).toHaveLength(0);
  });
});

describe("recordatorio", () => {
  it("[007-CA-6] para un turno confirmado llega un solo recordatorio a partir de 28 horas antes", async () => {
    const client = await makeClient();
    const appt = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "18:00" },
      { client },
    );
    await adminConfirm(adminOf(shop), appt.id);
    devOutbox.length = 0;

    // Jueves 13:59 todavía no toca (faltan 28 h 1 min).
    setNow(zonedInstant(JUEVES, "13:59"));
    await runScheduledNotifications();
    expect(devOutbox).toHaveLength(0);

    // Jueves 14:15: dentro de la hora siguiente a las 14:00.
    setNow(zonedInstant(JUEVES, "14:15"));
    await runScheduledNotifications();
    expect(devOutbox).toHaveLength(1);
    expect(devOutbox[0].to).toBe(client.email);
    expect(devOutbox[0].subject).toMatch(/Recordatorio/i);

    // Correrla otra vez no manda un segundo recordatorio.
    setNow(zonedInstant(JUEVES, "15:00"));
    await runScheduledNotifications();
    expect(devOutbox).toHaveLength(1);
  });

  it("[007-CA-7] si el recordatorio caería entre las 21 y las 9, sale a las 21 anteriores", async () => {
    // Viernes 10:00 → 28 h antes sería jueves 06:00 → se adelanta a miércoles 21:00.
    expect(reminderAt(zonedInstant(VIERNES, "10:00"))).toEqual(zonedInstant(MIERCOLES, "21:00"));

    const client = await makeClient();
    const appt = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "10:00" },
      { client },
    );
    await adminConfirm(adminOf(shop), appt.id);
    devOutbox.length = 0;

    setNow(zonedInstant(MIERCOLES, "20:59"));
    await runScheduledNotifications();
    expect(devOutbox).toHaveLength(0);

    setNow(zonedInstant(MIERCOLES, "21:05"));
    await runScheduledNotifications();
    expect(devOutbox).toHaveLength(1);
    expect(devOutbox[0].subject).toMatch(/Recordatorio/i);
  });

  it("[007-CA-8] si se confirma cuando ya pasó el momento del recordatorio, no sale recordatorio", async () => {
    const client = await makeClient();
    const appt = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "18:00" },
      { client },
    );
    await markClientNotified(client.id, appt.accessToken);
    // Movemos el reloj a jueves 15:00 (el recordatorio habría sido a las 14:00) y extendemos expiresAt para confirmar.
    await prisma.appointment.update({
      where: { id: appt.id },
      data: { expiresAt: zonedInstant(VIERNES, "17:00") },
    });
    setNow(zonedInstant(JUEVES, "15:00"));
    await adminConfirm(adminOf(shop), appt.id);
    expect(devOutbox).toHaveLength(1); // confirmación
    devOutbox.length = 0;

    setNow(zonedInstant(JUEVES, "16:00"));
    await runScheduledNotifications();
    expect(devOutbox).toHaveLength(0);
  });

  it("[007-CA-9] un turno pendiente, cancelado o vencido nunca recibe recordatorio", async () => {
    const cPending = await makeClient();
    const cCancelled = await makeClient();
    const cExpired = await makeClient();

    const p = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "18:00" },
      { client: cPending },
    );
    await prisma.appointment.update({ where: { id: p.id }, data: { expiresAt: zonedInstant(VIERNES, "17:00") } });

    const canc = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.beto.id, date: VIERNES, time: "18:00" },
      { client: cCancelled },
    );
    await adminConfirm(adminOf(shop), canc.id);

    await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "19:00" },
      { client: cExpired },
    );
    advance(CASH_HOLD_MIN + 5);
    await releaseExpired();

    // Cancelado un minuto antes del recordatorio (jueves 13:59).
    setNow(zonedInstant(JUEVES, "13:59"));
    await cancelByClient(cCancelled.id, canc.accessToken);
    devOutbox.length = 0;

    setNow(zonedInstant(JUEVES, "14:00"));
    await runScheduledNotifications();

    expect(devOutbox.filter((m) => /Recordatorio/i.test(m.subject))).toHaveLength(0);
  });

  it("[007-CA-10] el recordatorio dice hasta cuándo cancelar desde la web, o hablar con el local si faltan menos de 24 horas", async () => {
    const c1 = await makeClient();
    const c2 = await makeClient();
    const onTime = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "18:00" },
      { client: c1 },
    );
    const delayed = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.beto.id, date: VIERNES, time: "18:00" },
      { client: c2 },
    );
    await adminConfirm(adminOf(shop), onTime.id);
    await adminConfirm(adminOf(shop), delayed.id);
    devOutbox.length = 0;

    // A tiempo (faltan 28 h): dice la fecha/hora límite para cancelar desde la web.
    setNow(zonedInstant(JUEVES, "14:00"));
    await prisma.appointmentNotification.update({
      where: { appointmentId_kind: { appointmentId: delayed.id, kind: "RECORDATORIO" } },
      data: { sendAfter: zonedInstant(JUEVES, "19:00") },
    });
    await runScheduledNotifications();

    expect(devOutbox).toHaveLength(1);
    expect(devOutbox[0].text).toContain("jueves 8 de octubre");
    expect(devOutbox[0].text).toContain("18:00");
    expect(devOutbox[0].text).toContain(`https://filo.example.com/uno/turno/${onTime.accessToken}`);
    devOutbox.length = 0;

    // Salió tarde (faltan 23 h, menos de 24 h): dice avisarle al local por WhatsApp.
    setNow(zonedInstant(JUEVES, "19:00"));
    await runScheduledNotifications();

    expect(devOutbox).toHaveLength(1);
    expect(devOutbox[0].to).toBe(c2.email);
    expect(devOutbox[0].text).toMatch(/avisale a la barbería por WhatsApp/i);
    expect(devOutbox[0].text).not.toMatch(/cancelalo antes del/i);
  });
});

describe("aviso al local", () => {
  it("[007-CA-11] cuando el cliente cancela le llega email al profesional sin incluir el email del cliente", async () => {
    await makeStaff(shop, { role: "BARBER", barberId: shop.ana.id, email: "ana@local.com" });
    const client = await makeClient();
    const appt = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "18:00" },
      { client },
    );

    await cancelByClient(client.id, appt.accessToken);

    expect(devOutbox).toHaveLength(1);
    const mail = devOutbox[0];
    expect(mail.to).toBe("ana@local.com");
    expect(mail.subject).toContain(client.name);
    expect(mail.text).toContain(client.name);
    expect(mail.text).toContain("Corte");
    expect(mail.text).toContain("viernes 9 de octubre");
    expect(mail.text).toContain("18:00");
    expect(mail.text).not.toContain(client.email);
    expect(mail.subject).not.toContain(client.email);
  });

  it("[007-CA-12] si el profesional no tiene usuario activo o email confirmado, avisa a los admins; sin ninguno, no manda nada", async () => {
    // Profesional inactivo con email + dos admins con email + un admin sin email.
    await makeStaff(shop, { role: "BARBER", barberId: shop.ana.id, email: "ana-vieja@local.com", active: false });
    await makeStaff(shop, { role: "ADMIN", email: "admin1@local.com" });
    await makeStaff(shop, { role: "ADMIN", email: "admin2@local.com" });
    await makeStaff(shop, { role: "ADMIN", email: null });

    const c1 = await makeClient();
    const a1 = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "10:00" },
      { client: c1 },
    );
    await cancelByClient(c1.id, a1.accessToken);

    expect(devOutbox.map((m) => m.to).sort()).toEqual(["admin1@local.com", "admin2@local.com"]);

    // Local sin ningún email confirmado: no manda nada y no falla.
    const emptyShop = await makeShop("vacio");
    await makeStaff(emptyShop, { role: "ADMIN", email: null });
    devOutbox.length = 0;
    const c2 = await makeClient();
    const a2 = await book(
      emptyShop.tenant,
      { serviceId: emptyShop.corte, barberId: emptyShop.ana.id, date: VIERNES, time: "11:00" },
      { client: c2 },
    );
    await cancelByClient(c2.id, a2.accessToken);
    expect(devOutbox).toHaveLength(0);
  });

  it("[007-CA-13] un turno cancelado nunca avisa a otro local ni a otro profesional que no sea admin", async () => {
    const otherShop = await makeShop("otro");
    await makeStaff(otherShop, { role: "ADMIN", email: "admin@otro.com" });
    await makeStaff(otherShop, { role: "BARBER", barberId: otherShop.ana.id, email: "ana@otro.com" });
    // Beto es otro barbero del MISMO local (no es admin), Ana no tiene email.
    await makeStaff(shop, { role: "BARBER", barberId: shop.beto.id, email: "beto@local.com" });

    const client = await makeClient();
    const appt = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "12:00" },
      { client },
    );

    await cancelByClient(client.id, appt.accessToken);

    expect(devOutbox).toHaveLength(0);
  });
});

describe("turnos cargados por el local", () => {
  it("[007-CA-14] un turno cargado a mano nunca manda emails al cargarse, cancelarse ni en su recordatorio", async () => {
    await makeStaff(shop, { role: "BARBER", barberId: shop.ana.id, email: "ana@local.com" });
    const a1 = await loadByShop(shop, { date: VIERNES, time: "18:00" });
    const a2 = await loadByShop(shop, { date: VIERNES, time: "19:00" });

    await adminCancel(adminOf(shop), a2.id);
    setNow(zonedInstant(JUEVES, "14:00"));
    await runScheduledNotifications();

    expect(a1.id).toBeTruthy();
    expect(devOutbox).toHaveLength(0);
  });
});

describe("confiabilidad, límites y seguridad", () => {
  it("[007-CA-15] dos corridas simultáneas o repetidas mandan un solo email por aviso", async () => {
    const client = await makeClient();
    const appt = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "18:00" },
      { client },
    );
    await adminConfirm(adminOf(shop), appt.id);
    devOutbox.length = 0;

    setNow(zonedInstant(JUEVES, "14:00"));
    await Promise.all([runScheduledNotifications(), runScheduledNotifications(), runScheduledNotifications()]);

    expect(devOutbox).toHaveLength(1);
  });

  it("[007-CA-16] si Resend falla, confirmar o cancelar desde el local o cliente funciona igual sin error", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", "Filo <avisos@example.com>");
    vi.stubGlobal("fetch", async () => new Response("error", { status: 500 }));
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await makeStaff(shop, { role: "BARBER", barberId: shop.ana.id, email: "ana@local.com" });
    const c1 = await makeClient();
    const c2 = await makeClient();
    const a1 = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "10:00" },
      { client: c1 },
    );
    const a2 = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.beto.id, date: VIERNES, time: "11:00" },
      { client: c2 },
    );

    await expect(adminConfirm(adminOf(shop), a1.id)).resolves.toBeUndefined();
    await expect(cancelByClient(c1.id, a1.accessToken)).resolves.toBeUndefined();
    await expect(adminCancel(adminOf(shop), a2.id)).resolves.toBeUndefined();

    expect((await prisma.appointment.findUniqueOrThrow({ where: { id: a1.id } })).status).toBe("CANCELADO");
    expect((await prisma.appointment.findUniqueOrThrow({ where: { id: a2.id } })).status).toBe("CANCELADO");
    errSpy.mockRestore();
  });

  it("[007-CA-17] un aviso fallido se reintenta en la corrida siguiente; si el turno cambió, sale solo el del estado actual", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", "Filo <avisos@example.com>");
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    let shouldFail = true;
    const sent: { to: string; subject: string; text: string }[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      if (shouldFail) return new Response("caído", { status: 503 });
      sent.push(JSON.parse(String(init.body)));
      return new Response("{}");
    });

    const c1 = await makeClient();
    const c2 = await makeClient();
    const a1 = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "10:00" },
      { client: c1 },
    );
    const a2 = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.beto.id, date: VIERNES, time: "11:00" },
      { client: c2 },
    );

    // Fallan las confirmaciones.
    await adminConfirm(adminOf(shop), a1.id);
    await adminConfirm(adminOf(shop), a2.id);
    // Antes de que vuelva Resend, el local cancela a2.
    await adminCancel(adminOf(shop), a2.id);
    expect(sent).toHaveLength(0);

    // Vuelve Resend y corre la tarea: a1 manda confirmación, a2 manda SOLO cancelación (nunca confirmación).
    shouldFail = false;
    await runScheduledNotifications();

    expect(sent).toHaveLength(2);
    expect(sent.find((m) => m.to === c1.email)?.subject).toMatch(/confirmado/i);
    expect(sent.find((m) => m.to === c2.email)?.subject).toMatch(/canceló/i);
    errSpy.mockRestore();
  });

  it("[007-CA-18] al llegar a 70 emails en el día los avisos esperan y los 30 restantes quedan para códigos", async () => {
    await prisma.rateLimit.create({
      data: { key: "otp:global", count: 70, resetAt: new Date(Date.now() + 12 * 60 * 60_000) },
    });

    const client = await makeClient();
    const appt = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "18:00" },
      { client },
    );
    await adminConfirm(adminOf(shop), appt.id);
    expect(devOutbox).toHaveLength(0);

    // Un código de registro todavía puede salir usando el cupo reservado (71 <= 100).
    await requestCode("nuevo@example.com", "SIGNUP", "1.2.3.4");
    expect(devOutbox).toHaveLength(1);
    expect(devOutbox[0].to).toBe("nuevo@example.com");

    // Al día siguiente el cupo se reinicia y el aviso que esperaba sale en la corrida.
    devOutbox.length = 0;
    advance(13 * 60);
    await runScheduledNotifications();
    expect(devOutbox).toHaveLength(1);
    expect(devOutbox[0].to).toBe(client.email);
    expect(devOutbox[0].subject).toMatch(/confirmado/i);
  });

  it("[007-CA-19] un pedido sin autorización de Vercel a la tarea programada se rechaza y no manda nada", async () => {
    const client = await makeClient();
    const appt = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "18:00" },
      { client },
    );
    await adminConfirm(adminOf(shop), appt.id);
    devOutbox.length = 0;
    setNow(zonedInstant(JUEVES, "14:00"));

    // Sin CRON_SECRET configurado: rechaza todo.
    vi.stubEnv("CRON_SECRET", "");
    const noSecret = await cronAvisos(new Request("http://localhost:3000/api/cron/avisos"));
    expect(noSecret.status).toBe(401);
    expect(devOutbox).toHaveLength(0);

    // Con CRON_SECRET configurado pero header incorrecto: 401.
    vi.stubEnv("CRON_SECRET", "secreto-super-seguro");
    const wrong = await cronAvisos(
      new Request("http://localhost:3000/api/cron/avisos", { headers: { authorization: "Bearer otro" } }),
    );
    expect(wrong.status).toBe(401);
    expect(isAuthorizedCron(new Request("http://localhost:3000/api/cron/avisos"))).toBe(false);
    expect(devOutbox).toHaveLength(0);

    // Con el header correcto: 200 y manda el recordatorio.
    const ok = await cronAvisos(
      new Request("http://localhost:3000/api/cron/avisos", {
        headers: { authorization: "Bearer secreto-super-seguro" },
      }),
    );
    expect(ok.status).toBe(200);
    expect(devOutbox).toHaveLength(1);
  });

  it("[007-CA-20] en producción/preview sin email configurado, la tarea no manda nada ni marca avisos como enviados", async () => {
    const client = await makeClient();
    const appt = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "18:00" },
      { client },
    );
    await adminConfirm(adminOf(shop), appt.id);
    devOutbox.length = 0;
    setNow(zonedInstant(JUEVES, "14:00"));

    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_FROM", "");
    await runScheduledNotifications();

    expect(devOutbox).toHaveLength(0);
    const notif = await prisma.appointmentNotification.findUniqueOrThrow({
      where: { appointmentId_kind: { appointmentId: appt.id, kind: "RECORDATORIO" } },
    });
    expect(notif.status).toBe("PENDIENTE");
    expect(notif.sentAt).toBeNull();
  });

  it("[007-CA-21] un local suspendido no manda recordatorios de sus turnos", async () => {
    const client = await makeClient();
    const appt = await book(
      shop.tenant,
      { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "18:00" },
      { client },
    );
    await adminConfirm(adminOf(shop), appt.id);
    devOutbox.length = 0;

    await prisma.tenant.update({ where: { id: shop.tenant.id }, data: { active: false } });
    setNow(zonedInstant(JUEVES, "14:00"));
    await runScheduledNotifications();

    expect(devOutbox).toHaveLength(0);
  });

  it("[007-CA-22] los turnos que ya existían al publicar no mandan avisos viejos, pero los confirmados reciben su recordatorio si no pasó el momento", async () => {
    const cFuture = await makeClient();
    const cPastMoment = await makeClient();
    const cCancelled = await makeClient();

    // Insertados directo en la base, simulando turnos previos al despliegue (sin filas en AppointmentNotification).
    await prisma.appointment.create({
      data: {
        tenantId: shop.tenant.id,
        barberId: shop.ana.id,
        origin: "WEB",
        clientId: cFuture.id,
        code: "TURN-PREV01",
        accessToken: "tok-prev-1",
        startsAt: zonedInstant(VIERNES, "18:00"),
        endsAt: zonedInstant(VIERNES, "18:30"),
        clientName: cFuture.name,
        clientPhone: cFuture.phone,
        clientIp: "10.0.0.1",
        serviceId: shop.corte,
        price: 12000,
        paymentMethod: "EFECTIVO",
        status: "CONFIRMADO",
        confirmedAt: AHORA,
      },
    });
    await prisma.appointment.create({
      data: {
        tenantId: shop.tenant.id,
        barberId: shop.beto.id,
        origin: "WEB",
        clientId: cPastMoment.id,
        code: "TURN-PREV02",
        accessToken: "tok-prev-2",
        startsAt: zonedInstant(LUNES, "12:00"), // su recordatorio ya habría pasado (sábado 21:00)
        endsAt: zonedInstant(LUNES, "12:30"),
        clientName: cPastMoment.name,
        clientPhone: cPastMoment.phone,
        clientIp: "10.0.0.2",
        serviceId: shop.corte,
        price: 12000,
        paymentMethod: "EFECTIVO",
        status: "CONFIRMADO",
        confirmedAt: zonedInstant("2026-10-01", "10:00"),
      },
    });
    await prisma.appointment.create({
      data: {
        tenantId: shop.tenant.id,
        barberId: shop.ana.id,
        origin: "WEB",
        clientId: cCancelled.id,
        code: "TURN-PREV03",
        accessToken: "tok-prev-3",
        startsAt: zonedInstant(VIERNES, "19:00"),
        endsAt: zonedInstant(VIERNES, "19:30"),
        clientName: cCancelled.name,
        clientPhone: cCancelled.phone,
        clientIp: "10.0.0.3",
        serviceId: shop.corte,
        price: 12000,
        paymentMethod: "EFECTIVO",
        status: "CANCELADO",
        cancelReason: "BARBERO",
        cancelledAt: AHORA,
      },
    });

    // Al correr hoy (lunes 08:00): cero avisos por cambios anteriores ni para el que ya pasó su momento.
    await runScheduledNotifications();
    expect(devOutbox).toHaveLength(0);

    // Al llegar jueves 14:00 (momento del recordatorio del turno futuro): recibe su recordatorio.
    setNow(zonedInstant(JUEVES, "14:00"));
    await runScheduledNotifications();
    expect(devOutbox).toHaveLength(1);
    expect(devOutbox[0].to).toBe(cFuture.email);
    expect(devOutbox[0].subject).toMatch(/Recordatorio/i);
  });
});

describe("contenido", () => {
  it("[007-CA-23] usa las palabras del rubro, hora de Argentina, WhatsApp del local y pie de no responder", async () => {
    const estetica = await makeShop("estetica", "ESTETICA");
    estetica.tenant = await prisma.tenant.update({
      where: { id: estetica.tenant.id },
      data: { name: "Glow", whatsapp: "5491199887766" },
    });
    await makeStaff(estetica, { role: "BARBER", barberId: estetica.ana.id, email: "pro@glow.com" });

    const client = await makeClient();
    const appt = await book(
      estetica.tenant,
      { serviceId: estetica.corte, barberId: estetica.ana.id, date: VIERNES, time: "18:00" },
      { client },
    );

    await adminConfirm(adminOf(estetica), appt.id);
    expect(devOutbox).toHaveLength(1);
    const toClient = devOutbox[0];
    expect(toClient.text).toContain("El centro de estética confirmó tu turno");
    expect(toClient.text).not.toMatch(/barber/i);
    expect(toClient.text).toContain("18:00");
    expect(toClient.text).toContain("https://wa.me/5491199887766");
    expect(toClient.text).toMatch(/no lo respondas/i);

    devOutbox.length = 0;
    await cancelByClient(client.id, appt.accessToken);
    expect(devOutbox).toHaveLength(1);
    const toStaff = devOutbox[0];
    expect(toStaff.to).toBe("pro@glow.com");
    expect(toStaff.text).not.toMatch(/barber/i);
    expect(toStaff.text).toContain("18:00");
    expect(toStaff.text).toMatch(/no lo respondas/i);
  });
});

describe("cuando algo falla a la mitad", () => {
  type Envio = { to: string; key: string | undefined; signal: unknown };

  /** Resend configurado; `responder` decide qué pasa con cada envío. */
  function conResend(responder: (envio: Envio, intento: number) => Response) {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", "Filo <avisos@example.com>");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const envios: Envio[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const envio = {
        to: JSON.parse(String(init.body)).to,
        key: (init.headers as Record<string, string>)["Idempotency-Key"],
        signal: init.signal,
      };
      envios.push(envio);
      return responder(envio, envios.length);
    });
    return envios;
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const reservar = () =>
    book(shop.tenant, { serviceId: shop.corte, barberId: shop.ana.id, date: VIERNES, time: "18:00" });
  const usados = async () => (await prisma.rateLimit.findUnique({ where: { key: "otp:global" } }))?.count ?? 0;

  it("[007-CA-15] un reintento lleva la misma clave, para que Resend no lo mande dos veces, y no espera para siempre", async () => {
    const envios = conResend((_envio, intento) => new Response("", { status: intento === 1 ? 500 : 200 }));
    const appt = await reservar();
    await adminConfirm(adminOf(shop), appt.id);
    await runScheduledNotifications();
    expect(envios).toHaveLength(2);
    expect(envios[0].key).toBeTruthy();
    expect(envios[1].key).toBe(envios[0].key);
    expect(envios[0].signal).toBeInstanceOf(AbortSignal);
  });

  it("[007-CA-15] si falla el email de un admin, el reintento no le repite el aviso al otro", async () => {
    for (const email of ["uno@local.com", "dos@local.com"]) await makeStaff(shop, { role: "ADMIN", email });
    const appt = await reservar();
    await adminConfirm(adminOf(shop), appt.id);
    const envios = conResend((_envio, intento) => new Response("", { status: intento === 2 ? 500 : 200 }));
    const client = appt.clientId!;
    await cancelByClient(client, appt.accessToken);
    await runScheduledNotifications();

    // Resend descarta un envío con una clave que ya usó: los que cuentan son los de clave distinta.
    const claves = (to: string) => new Set(envios.filter((e) => e.to === to).map((e) => e.key));
    expect(claves("uno@local.com").size).toBe(1);
    expect(claves("dos@local.com").size).toBe(1);
    expect(new Set(envios.map((e) => e.key)).size).toBe(2);
    expect(envios.at(-1)!.to).not.toBe(envios[0].to);
  });

  it("[007-CA-12] si el tope corta entre dos admins, el que faltaba lo recibe después", async () => {
    for (const email of ["uno@local.com", "dos@local.com"]) await makeStaff(shop, { role: "ADMIN", email });
    const appt = await reservar();
    await adminConfirm(adminOf(shop), appt.id);
    await prisma.rateLimit.update({
      where: { key: "otp:global" },
      data: { count: 69, resetAt: new Date(Date.now() + 60 * 60_000) },
    });
    devOutbox.length = 0;
    await cancelByClient(appt.clientId!, appt.accessToken);
    expect(devOutbox).toHaveLength(1);
    advance(61);
    await runScheduledNotifications();
    expect(new Set(devOutbox.map((e) => e.to))).toEqual(new Set(["uno@local.com", "dos@local.com"]));
  });

  it("[007-CA-18] un email que no salió no gasta el tope del día", async () => {
    conResend(() => new Response("caído", { status: 500 }));
    const appt = await reservar();
    await adminConfirm(adminOf(shop), appt.id);
    await runScheduledNotifications();
    await runScheduledNotifications();
    expect(await usados()).toBe(0);
  });

  it("[007-CA-3] si el cliente avisa justo cuando se está venciendo, no pierde el turno", async () => {
    const appt = await reservar();
    advance(CASH_HOLD_MIN + 1);
    let liberar: Promise<void> | undefined;
    await prisma.$transaction(async (tx) => {
      // "Ya envié el mensaje" extiende el plazo, y mientras tanto otra persona consulta la agenda.
      await tx.appointment.update({
        where: { id: appt.id },
        data: { clientNotifiedAt: new Date(), expiresAt: new Date(Date.now() + 60 * 60_000) },
      });
      liberar = releaseExpired();
      await new Promise((r) => setTimeout(r, 300));
    });
    await liberar;
    const despues = await prisma.appointment.findUniqueOrThrow({ where: { id: appt.id } });
    expect(despues.status).toBe("PENDIENTE_WHATSAPP");
    expect(await prisma.appointmentNotification.count()).toBe(0);
  });
});
