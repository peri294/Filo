import { randomBytes, randomInt } from "node:crypto";
import { Prisma, type Barber } from "@/generated/prisma/client";
import { isUniqueViolation, prisma, type Tenant } from "@/lib/db";
import { BookingError } from "@/lib/errors";
import { normalizePhone, whatsappLink } from "@/lib/format";
import {
  deliverNotification,
  discardPendingNotifications,
  enqueueNotification,
  reminderAt,
  type NotificationKind,
} from "@/lib/notifications";
import { mayuscula, palabras } from "@/lib/rubros";
import { commonHours, describeDay, type DayHours, hoursFor, parseWeeklyHours } from "@/lib/schedule";
import type { Selection } from "@/lib/selection";
import { notTakingBookings } from "@/lib/tenant";
import {
  addDaysToKey,
  dateKeyOf,
  formatLongDate,
  formatTime,
  isDateKey,
  isTimeKey,
  minutesOf,
  todayKey,
  weekdayOf,
  zonedInstant,
} from "@/lib/time";

export { BookingError };

export const ACTIVE_STATUSES = ["PENDIENTE_WHATSAPP", "PENDIENTE_PAGO", "CONFIRMADO"];
const PENDING_STATUSES = ["PENDIENTE_WHATSAPP", "PENDIENTE_PAGO"];

export const CASH_HOLD_MIN = 15;
/** Cuánto más se retiene el horario después de que el cliente avisa que mandó el WhatsApp. */
export const NOTIFIED_HOLD_HOURS = 12;
export const SELF_CANCEL_MIN_HOURS = 24;
/** Tamaño fijo de cada SlotLock. No depende de la grilla configurada, así cambiarla no rompe nada. */
export const LOCK_UNIT_MIN = 5;
const MAX_BOOKINGS_PER_IP_PER_HOUR = 3;
/** Valor de "El primero disponible" en lugar de un id de barbero. */
export const ANY_BARBER = "any";

const MINUTE = 60_000;

/** Lo mínimo del personal logueado que hace falta para chequear permisos sobre la agenda. */
export type StaffScope = { role: string; tenantId: string | null; barberId: string | null };

type Tx = Prisma.TransactionClient;
type Defer = (task: () => Promise<void>) => unknown;
const runNow: Defer = (task) => task();

function deliverDeferred(defer: Defer, notifId: string | null) {
  if (!notifId) return;
  return defer(() => deliverNotification(notifId).then(() => {}));
}

/** Libera los horarios y el "un turno activo por cliente" de turnos cancelados. */
async function releaseHolds(tx: Tx, where: Prisma.AppointmentWhereInput) {
  await tx.slotLock.deleteMany({ where: { appointment: where } });
  await tx.clientHold.deleteMany({ where: { appointment: where } });
}

/**
 * Cancela las reservas provisorias vencidas (de todas las barberías) y libera sus horarios.
 * Se llama antes de leer o modificar la agenda, sin depender de la tarea programada (constitución 3.5).
 * Para los turnos web donde el cliente avisó por WhatsApp y todavía no pasaron su hora, anota el aviso de vencimiento.
 */
export async function releaseExpired() {
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const expired = await tx.appointment.findMany({
      where: { status: { in: PENDING_STATUSES }, expiresAt: { lt: now } },
      select: { id: true, origin: true, clientNotifiedAt: true, startsAt: true },
    });
    if (expired.length === 0) return;
    const ids = expired.map((a) => a.id);
    const { count } = await tx.appointment.updateMany({
      where: { id: { in: ids }, status: { in: PENDING_STATUSES } },
      data: { status: "CANCELADO", cancelReason: "EXPIRADO", cancelledAt: now },
    });
    if (count === 0) return;
    await releaseHolds(tx, { id: { in: ids }, status: "CANCELADO" });
    const toNotify = expired.filter((a) => a.origin === "WEB" && a.clientNotifiedAt !== null && a.startsAt > now);
    if (toNotify.length > 0) {
      await tx.appointmentNotification.createMany({
        data: toNotify.map((a) => ({ appointmentId: a.id, kind: "EXPIRADO", sendAfter: now })),
        skipDuplicates: true,
      });
    }
  });
}

/** Inicios de cada bloque de unitMin minutos entre start (incluido) y end (excluido). */
function unitStarts(start: Date, end: Date, unitMin: number) {
  const out: Date[] = [];
  for (let t = start.getTime(); t < end.getTime(); t += unitMin * MINUTE) out.push(new Date(t));
  return out;
}

function lockRows(barberId: string, start: Date, end: Date) {
  return unitStarts(start, end, LOCK_UNIT_MIN).map((u) => ({ barberId, startsAt: u }));
}

function durationMsFor(durationMin: number, tenant: Tenant) {
  return Math.max(1, Math.ceil(durationMin / tenant.slotDurationMin)) * tenant.slotDurationMin * MINUTE;
}

type WithHours = Pick<Tenant, "weeklyHours">;

/** Franjas de un barbero en una fecha: su horario propio recortado al del local. Sin franjas, no trabaja. */
export function barberHours(tenant: WithHours, barber: Pick<Barber, "weeklyHours">, dateKey: string): DayHours {
  const local = hoursFor(tenant.weeklyHours, dateKey);
  return barber.weeklyHours ? commonHours(local, hoursFor(barber.weeklyHours, dateKey)) : local;
}

/**
 * Turnos que quedaron fuera del horario después de cambiarlo (constitución 3.1: solo de ese local). Mira a los
 * barberos a los que el cambio les modificó algún día, y sus turnos activos que todavía no empezaron.
 */
export async function appointmentsOutsideHours(
  tenant: WithHours & { id: string },
  before: { tenant: WithHours; barber?: Pick<Barber, "id" | "weeklyHours"> },
) {
  await releaseExpired();
  const appointments = await prisma.appointment.findMany({
    where: {
      tenantId: tenant.id,
      barberId: before.barber?.id,
      status: { in: ACTIVE_STATUSES },
      startsAt: { gt: new Date() },
    },
    select: { startsAt: true, endsAt: true, barber: { select: { id: true, weeklyHours: true } } },
    orderBy: { startsAt: "asc" },
  });
  // Una fecha por día de la semana alcanza para comparar los horarios.
  const week = Array.from({ length: 7 }, (_, i) => addDaysToKey(todayKey(), i));
  const changed = new Map<string, boolean>();
  return appointments.filter(({ barber, startsAt, endsAt }) => {
    if (!changed.has(barber.id)) {
      const old = before.barber ?? barber;
      const same = (day: string) =>
        describeDay(barberHours(before.tenant, old, day)) === describeDay(barberHours(tenant, barber, day));
      changed.set(barber.id, !week.every(same));
    }
    if (!changed.get(barber.id)) return false;
    const day = dateKeyOf(startsAt);
    return !barberHours(tenant, barber, day).some(
      (r) => zonedInstant(day, r.open) <= startsAt && endsAt <= zonedInstant(day, r.close),
    );
  });
}

/** Días que se pueden reservar (el local abre), desde hoy hasta el límite configurado. */
export function bookableDates(tenant: Tenant) {
  const hours = parseWeeklyHours(tenant.weeklyHours);
  const today = todayKey();
  const dates: string[] = [];
  for (let i = 0; i <= tenant.bookingWindowDays; i++) {
    const key = addDaysToKey(today, i);
    if (hours[weekdayOf(key)]) dates.push(key);
  }
  return dates;
}

export function activeBarbers(tenantId: string) {
  return prisma.barber.findMany({
    where: { tenantId, active: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
}

export function activeServices(tenantId: string) {
  return prisma.service.findMany({ where: { tenantId, active: true }, orderBy: { sortOrder: "asc" } });
}

export type SlotOption = { time: string; available: boolean };

/** En la web, los horarios se ofrecen con la anticipación mínima del local. */
function earliestForClients(tenant: Tenant) {
  return new Date(Date.now() + tenant.minNoticeMin * MINUTE);
}

/** Para cada barbero, los inicios posibles del día desde `earliest` y si están libres. */
async function slotsByBarber(tenant: Tenant, dateKey: string, durationMs: number, barbers: Barber[], earliest: Date) {
  const dayStart = zonedInstant(dateKey, "00:00");
  const dayEnd = zonedInstant(addDaysToKey(dateKey, 1), "00:00");
  const locks = await prisma.slotLock.findMany({
    where: { barberId: { in: barbers.map((b) => b.id) }, startsAt: { gte: dayStart, lt: dayEnd } },
    select: { barberId: true, startsAt: true },
  });
  const taken = new Set(locks.map((l) => `${l.barberId}|${l.startsAt.getTime()}`));

  const result = new Map<string, Map<string, boolean>>();
  for (const barber of barbers) {
    const slots = new Map<string, boolean>();
    result.set(barber.id, slots);
    // Franja por franja: un turno entra completo antes del corte (o del cierre) o no se ofrece.
    for (const range of barberHours(tenant, barber, dateKey)) {
      const open = zonedInstant(dateKey, range.open);
      const close = zonedInstant(dateKey, range.close);
      for (const start of unitStarts(open, close, tenant.slotDurationMin)) {
        const end = new Date(start.getTime() + durationMs);
        if (end > close) break;
        if (start < earliest) continue;
        const free = unitStarts(start, end, LOCK_UNIT_MIN).every((u) => !taken.has(`${barber.id}|${u.getTime()}`));
        slots.set(formatTime(start), free);
      }
    }
  }
  return result;
}

async function findService(tenant: Tenant, serviceId: number) {
  const service = await prisma.service.findFirst({ where: { id: serviceId, tenantId: tenant.id, active: true } });
  if (!service) throw new BookingError(404, "Servicio no encontrado");
  return service;
}

/** Barberos entre los que se busca: uno elegido o todos los activos ("El primero disponible"). */
async function candidateBarbers(tenant: Tenant, barberChoice: string) {
  const barbers = await activeBarbers(tenant.id);
  if (barberChoice === ANY_BARBER) return barbers;
  const barber = barbers.find((b) => b.id === barberChoice);
  if (!barber) throw new BookingError(404, `Ese ${palabras(tenant.rubro).profesional} no está disponible`);
  return [barber];
}

export async function getAvailability(tenant: Tenant, dateKey: string, serviceId: number, barberChoice: string) {
  if (!isDateKey(dateKey)) throw new BookingError(400, "Fecha inválida");
  const service = await findService(tenant, serviceId);
  const barbers = await candidateBarbers(tenant, barberChoice);
  if (!bookableDates(tenant).includes(dateKey)) return { dateKey, open: false, slots: [] as SlotOption[] };

  await releaseExpired();
  const durationMs = durationMsFor(service.durationMin, tenant);
  const byBarber = await slotsByBarber(tenant, dateKey, durationMs, barbers, earliestForClients(tenant));

  // Un horario está libre si al menos uno de los barberos considerados lo tiene libre.
  const merged = new Map<string, boolean>();
  for (const slots of byBarber.values()) {
    for (const [time, free] of slots) merged.set(time, (merged.get(time) ?? false) || free);
  }
  const slots = [...merged].sort(([a], [b]) => a.localeCompare(b)).map(([time, available]) => ({ time, available }));
  return { dateKey, open: slots.length > 0, slots };
}

/** Lo que se puede elegir al reservar en un local. */
export async function bookingOptions(tenant: Tenant) {
  const [services, barbers] = await Promise.all([activeServices(tenant.id), activeBarbers(tenant.id)]);
  return { services, barbers, dates: bookableDates(tenant) };
}

/**
 * Revisa lo elegido que viene en la dirección (ver `reservePath`) contra lo que el local ofrece ahora. Lo que ya no se
 * puede elegir se descarta junto con el horario. `lost` dice qué avisar: se ocupó el horario o cambió otra cosa.
 * Lo de otro local se trata como inexistente (constitución 3.1).
 */
export async function restoreSelection(
  tenant: Tenant,
  params: Record<string, unknown>,
  options?: Awaited<ReturnType<typeof bookingOptions>>,
) {
  const { services, barbers, dates } = options ?? (await bookingOptions(tenant));
  const { servicio, profesional = ANY_BARBER, dia, hora } = params;

  const serviceId = services.find((s) => String(s.id) === servicio)?.id ?? null;
  const barberId = barbers.find((b) => b.id === profesional)?.id ?? ANY_BARBER;
  const date = dates.find((d) => d === dia) ?? null;
  const selection: Selection = { serviceId, barberId, date, time: null };

  const changed =
    (servicio !== undefined && !serviceId) ||
    barberId !== profesional ||
    (dia !== undefined && !date) ||
    (hora !== undefined && !(typeof hora === "string" && isTimeKey(hora)));
  let lost: "horario" | "opcion" | null = changed ? "opcion" : null;

  let slots: SlotOption[] | null = null;
  if (serviceId && date) {
    slots = (await getAvailability(tenant, date, serviceId, barberId)).slots;
    if (!changed && typeof hora === "string") {
      if (slots.some((s) => s.time === hora && s.available)) selection.time = hora;
      else lost = "horario";
    }
  }
  return { selection, slots, lost };
}

function generateCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) code += alphabet[randomInt(alphabet.length)];
  return `TURN-${code}`;
}

function clientTaken(tenant: Tenant) {
  return new BookingError(
    409,
    `Ya tenés un turno activo en ${palabras(tenant.rubro).esteLocal}. Podés verlo o cancelarlo desde "Mis turnos".`,
  );
}

export type CreateAppointmentInput = {
  serviceId: number;
  date: string;
  time: string;
  barberId: string; // id del barbero o ANY_BARBER
  paymentMethod: "EFECTIVO" | "MERCADOPAGO";
};

export type BookingClient = { id: string; name: string; phone: string };

/**
 * Límite de reservas por IP (la IP se comparte en redes móviles, por eso no es 1). Va en la misma transacción que
 * la reserva: el candado por IP hace esperar a las simultáneas, así cada una cuenta las anteriores.
 */
async function assertIpLimit(tx: Tx, clientIp: string, now: Date) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reserva:${clientIp}`}))`;
  const recent = await tx.appointment.count({
    where: { clientIp, createdAt: { gt: new Date(now.getTime() - 60 * MINUTE) } },
  });
  if (recent >= MAX_BOOKINGS_PER_IP_PER_HOUR) {
    throw new BookingError(429, "Demasiadas reservas desde tu conexión. Probá de nuevo más tarde.");
  }
}

export async function createAppointment(
  tenant: Tenant,
  client: BookingClient,
  input: CreateAppointmentInput,
  clientIp: string,
) {
  if (!tenant.active) throw notTakingBookings(tenant);
  if (input.paymentMethod === "MERCADOPAGO") {
    throw new BookingError(400, "El pago con Mercado Pago todavía no está disponible");
  }
  if (!isDateKey(input.date) || !isTimeKey(input.time)) throw new BookingError(400, "Fecha u hora inválida");

  const now = new Date();
  await releaseExpired();

  // Un solo turno activo por cliente en cada barbería.
  const active = await prisma.appointment.count({
    where: { tenantId: tenant.id, clientId: client.id, status: { in: ACTIVE_STATUSES }, endsAt: { gt: now } },
  });
  if (active > 0) throw clientTaken(tenant);

  const service = await findService(tenant, input.serviceId);
  const barbers = await candidateBarbers(tenant, input.barberId);
  if (!bookableDates(tenant).includes(input.date)) throw new BookingError(400, "Ese día no se puede reservar");
  const durationMs = durationMsFor(service.durationMin, tenant);
  const byBarber = await slotsByBarber(tenant, input.date, durationMs, barbers, earliestForClients(tenant));

  const offered = barbers.filter((b) => byBarber.get(b.id)?.has(input.time));
  if (offered.length === 0) throw new BookingError(400, "Ese horario no está disponible para reservar");
  let free = offered.filter((b) => byBarber.get(b.id)?.get(input.time));
  if (free.length === 0) throw new BookingError(409, "Ese horario ya está ocupado. Elegí otro.");

  // "El primero disponible": primero el que tiene menos turnos ese día, para repartir el trabajo.
  if (free.length > 1) {
    const dayStart = zonedInstant(input.date, "00:00");
    const dayEnd = zonedInstant(addDaysToKey(input.date, 1), "00:00");
    const counts = await prisma.appointment.groupBy({
      by: ["barberId"],
      where: {
        barberId: { in: free.map((b) => b.id) },
        status: { in: ACTIVE_STATUSES },
        startsAt: { gte: dayStart, lt: dayEnd },
      },
      _count: true,
    });
    const load = new Map(counts.map((c) => [c.barberId, c._count]));
    free = [...free].sort((a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0));
  }

  const startsAt = zonedInstant(input.date, input.time);
  const endsAt = new Date(startsAt.getTime() + durationMs);

  // Si el turno anterior de este cliente en esta barbería ya pasó, su ClientHold quedó: se libera acá.
  await prisma.clientHold.deleteMany({
    where: {
      tenantId: tenant.id,
      clientId: client.id,
      appointment: { OR: [{ status: "CANCELADO" }, { endsAt: { lte: now } }] },
    },
  });

  for (const barber of free) {
    try {
      return await prisma.$transaction(async (tx) => {
        await assertIpLimit(tx, clientIp, now);
        return tx.appointment.create({
          data: {
            tenantId: tenant.id,
            barberId: barber.id,
            clientId: client.id,
            code: generateCode(),
            accessToken: randomBytes(24).toString("base64url"),
            startsAt,
            endsAt,
            clientName: client.name,
            clientPhone: client.phone,
            clientIp,
            serviceId: service.id,
            price: service.price,
            paymentMethod: input.paymentMethod,
            status: "PENDIENTE_WHATSAPP",
            expiresAt: new Date(now.getTime() + CASH_HOLD_MIN * MINUTE),
            slotLocks: { create: lockRows(barber.id, startsAt, endsAt) },
            clientHold: { create: { tenantId: tenant.id, clientId: client.id } },
          },
        });
      });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      // Chocó con otra reserva simultánea: si fue el mismo cliente, se corta; si fue el horario, se prueba otro barbero.
      if (
        await prisma.clientHold.findUnique({
          where: { tenantId_clientId: { tenantId: tenant.id, clientId: client.id } },
        })
      ) {
        throw clientTaken(tenant);
      }
    }
  }
  throw new BookingError(409, "Ese horario se acaba de ocupar. Elegí otro.");
}

export async function getAppointmentByToken(token: string) {
  await releaseExpired();
  return prisma.appointment.findUnique({
    where: { accessToken: token },
    include: { service: true, barber: true, tenant: true },
  });
}

/**
 * El cliente indica que ya mandó el WhatsApp. Como no se puede comprobar, no anula el
 * vencimiento: lo extiende NOTIFIED_HOLD_HOURS (sin pasar el inicio del turno) para darle
 * tiempo a la barbería a confirmar.
 */
export async function markClientNotified(clientId: string, token: string) {
  await releaseExpired();
  const now = new Date();
  const appt = await prisma.appointment.findUnique({
    where: { accessToken: token },
    select: { startsAt: true, clientId: true },
  });
  if (!appt || appt.clientId !== clientId) throw new BookingError(404, "Turno no encontrado");
  const holdUntil = Math.min(now.getTime() + NOTIFIED_HOLD_HOURS * 60 * MINUTE, appt.startsAt.getTime());
  const { count } = await prisma.appointment.updateMany({
    where: { accessToken: token, status: "PENDIENTE_WHATSAPP", clientNotifiedAt: null, expiresAt: { gt: now } },
    data: { clientNotifiedAt: now, expiresAt: new Date(Math.max(holdUntil, now.getTime() + CASH_HOLD_MIN * MINUTE)) },
  });
  if (count === 0) throw new BookingError(409, "El turno ya no está pendiente de confirmación");
}

export function canSelfCancel(appt: { status: string; startsAt: Date }) {
  return (
    ACTIVE_STATUSES.includes(appt.status) && appt.startsAt.getTime() - Date.now() > SELF_CANCEL_MIN_HOURS * 60 * MINUTE
  );
}

/** Cancela solo si el turno sigue en alguno de los estados esperados y anota el aviso en la misma transacción. */
async function cancel(
  appt: { id: string; origin: string; startsAt: Date },
  reason: string,
  from: string[],
  kind: NotificationKind,
  discard: NotificationKind[] = [],
) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.appointment.updateMany({
      where: { id: appt.id, status: { in: from } },
      data: { status: "CANCELADO", cancelReason: reason, cancelledAt: now },
    });
    if (count === 0) return { cancelled: false as const, notifId: null };
    await releaseHolds(tx, { id: appt.id });
    if (discard.length > 0) await discardPendingNotifications(tx, appt.id, discard);
    const notifId =
      appt.origin === "WEB" && appt.startsAt > now ? await enqueueNotification(tx, appt.id, kind, now) : null;
    return { cancelled: true as const, notifId };
  });
}

export async function cancelByClient(clientId: string, token: string, defer: Defer = runNow) {
  const appt = await getAppointmentByToken(token);
  if (!appt || appt.clientId !== clientId) throw new BookingError(404, "Turno no encontrado");
  if (!ACTIVE_STATUSES.includes(appt.status)) throw new BookingError(409, "El turno ya está cancelado");
  if (!canSelfCancel(appt)) {
    throw new BookingError(
      400,
      `Faltan menos de ${SELF_CANCEL_MIN_HOURS} horas para el turno. Para cancelarlo comunicate con ${palabras(appt.tenant.rubro).elLocal} por WhatsApp.`,
    );
  }
  // TODO(Mercado Pago): si el turno está pago, devolver el 100% antes de cancelar.
  const { cancelled, notifId } = await cancel(appt, "CLIENTE", ACTIVE_STATUSES, "CANCELADO_CLIENTE", [
    "CONFIRMADO",
    "RECORDATORIO",
  ]);
  if (!cancelled) throw new BookingError(409, "El turno ya está cancelado");
  await deliverDeferred(defer, notifId);
}

/** "Mis turnos": los del cliente en todas las barberías, los próximos primero. */
export async function listClientAppointments(clientId: string) {
  await releaseExpired();
  const all = await prisma.appointment.findMany({
    where: { clientId },
    include: { service: true, barber: true, tenant: true },
    orderBy: { startsAt: "desc" },
    take: 50,
  });
  const now = Date.now();
  const upcoming = all.filter((a) => a.endsAt.getTime() > now && ACTIVE_STATUSES.includes(a.status)).reverse();
  const past = all.filter((a) => !upcoming.includes(a));
  return { upcoming, past };
}

/** El cliente corrige su celular: cambia en su cuenta y en sus turnos activos que no empezaron, para que el local lo ubique. */
export async function updateClientPhone(clientId: string, rawPhone: string) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new BookingError(400, "Ingresá un celular válido con código de área");
  await prisma.$transaction([
    prisma.client.update({ where: { id: clientId }, data: { phone } }),
    prisma.appointment.updateMany({
      where: { clientId, status: { in: ACTIVE_STATUSES }, startsAt: { gt: new Date() } },
      data: { clientPhone: phone },
    }),
  ]);
}

// ---------- Panel de la barbería ----------

/**
 * Turno que el usuario puede gestionar: el admin, cualquiera de su barbería; el barbero, solo los suyos.
 * Si no existe o es de otra barbería u otro barbero, responde 404 (no revela que existe).
 */
async function findManaged(staff: StaffScope, id: string) {
  const appt = await prisma.appointment.findUnique({ where: { id } });
  if (!appt || !canManage(staff, appt)) throw new BookingError(404, "Turno no encontrado");
  return appt;
}

export function canManage(staff: StaffScope, target: { tenantId: string; barberId: string }) {
  if (staff.role === "ADMIN") return target.tenantId === staff.tenantId;
  if (staff.role === "BARBER") return target.tenantId === staff.tenantId && target.barberId === staff.barberId;
  return false;
}

export async function adminConfirm(staff: StaffScope, id: string, defer: Defer = runNow) {
  await releaseExpired();
  const appt = await findManaged(staff, id);
  const now = new Date();
  const notifId = await prisma.$transaction(async (tx) => {
    const { count } = await tx.appointment.updateMany({
      where: { id, status: "PENDIENTE_WHATSAPP" },
      data: { status: "CONFIRMADO", confirmedAt: now, expiresAt: null },
    });
    if (count === 0) throw new BookingError(409, "El turno ya no está pendiente (puede haber vencido)");
    if (appt.origin !== "WEB" || appt.startsAt <= now) return null;
    const rem = reminderAt(appt.startsAt);
    if (now <= rem) await enqueueNotification(tx, id, "RECORDATORIO", rem);
    return enqueueNotification(tx, id, "CONFIRMADO", now);
  });
  await deliverDeferred(defer, notifId);
}

export async function adminReject(staff: StaffScope, id: string, defer: Defer = runNow) {
  await releaseExpired();
  const appt = await findManaged(staff, id);
  const { cancelled, notifId } = await cancel(appt, "RECHAZADO", ["PENDIENTE_WHATSAPP"], "RECHAZADO");
  if (!cancelled) throw new BookingError(409, "El turno ya no está pendiente");
  await deliverDeferred(defer, notifId);
}

export async function adminCancel(staff: StaffScope, id: string, defer: Defer = runNow) {
  await releaseExpired();
  const appt = await findManaged(staff, id);
  // TODO(Mercado Pago): si el turno está pago, ofrecer el reembolso total.
  const { cancelled, notifId } = await cancel(appt, "BARBERO", ACTIVE_STATUSES, "CANCELADO_LOCAL", [
    "CONFIRMADO",
    "RECORDATORIO",
  ]);
  if (!cancelled) throw new BookingError(409, "El turno ya está cancelado");
  await deliverDeferred(defer, notifId);
}

export type Attendance = "ASISTIO" | "NO_VINO" | null;

/** Si el turno ya empezó (desde ahí se puede marcar la asistencia). */
export function hasStarted(appt: { startsAt: Date }) {
  return appt.startsAt.getTime() <= Date.now();
}

/** Marca si el cliente vino. Solo para turnos confirmados que ya empezaron. */
export async function markAttendance(staff: StaffScope, id: string, attendance: Attendance) {
  const appt = await findManaged(staff, id);
  if (appt.status !== "CONFIRMADO") throw new BookingError(409, "Solo se marca la asistencia de turnos confirmados");
  if (!hasStarted(appt)) throw new BookingError(409, "El turno todavía no empezó");
  await prisma.appointment.update({ where: { id }, data: { attendance } });
}

export const MAX_CLIENT_NAME = 60;

export type ShopAppointmentInput = {
  serviceId: number;
  barberId: string;
  date: string;
  time: string;
  name: string;
  phone?: string;
};

/**
 * Horarios en los que el personal puede cargar un turno. A diferencia de la web, hoy se ofrece el día entero,
 * sin anticipación mínima: también se anota a quien ya se está atendiendo o ya se atendió.
 */
async function shopSlots(staff: StaffScope, tenant: Tenant, dateKey: string, serviceId: number, barberId: string) {
  if (!isDateKey(dateKey)) throw new BookingError(400, "Fecha inválida");
  const barber = (await activeBarbers(tenant.id)).find(
    (b) => b.id === barberId && canManage(staff, { tenantId: b.tenantId, barberId: b.id }),
  );
  if (!barber) throw new BookingError(404, `${mayuscula(palabras(tenant.rubro).profesional)} no encontrado`);
  const service = await findService(tenant, serviceId);
  if (dateKey < todayKey()) throw new BookingError(400, "No se pueden cargar turnos en días que ya pasaron");
  if (!bookableDates(tenant).includes(dateKey)) throw new BookingError(400, "Ese día no se puede reservar");

  await releaseExpired();
  const durationMs = durationMsFor(service.durationMin, tenant);
  const byBarber = await slotsByBarber(tenant, dateKey, durationMs, [barber], zonedInstant(dateKey, "00:00"));
  return { barber, service, durationMs, slots: byBarber.get(barber.id)! };
}

export async function getShopAvailability(
  staff: StaffScope,
  tenant: Tenant,
  dateKey: string,
  serviceId: number,
  barberId: string,
) {
  const { slots } = await shopSlots(staff, tenant, dateKey, serviceId, barberId);
  return { slots: [...slots].map(([time, available]): SlotOption => ({ time, available })) };
}

/**
 * El personal carga un turno para alguien sin cuenta (llamó, escribió o pasó por el local). Nace confirmado y no
 * cuenta para los límites de la web (constitución 3.9): no crea ClientHold ni guarda la IP.
 */
export async function createShopAppointment(staff: StaffScope, tenant: Tenant, input: ShopAppointmentInput) {
  const name = input.name.trim();
  if (!name || name.length > MAX_CLIENT_NAME) {
    throw new BookingError(400, `Ingresá el nombre (hasta ${MAX_CLIENT_NAME} letras)`);
  }
  const rawPhone = input.phone?.trim();
  const phone = rawPhone ? normalizePhone(rawPhone) : null;
  if (rawPhone && !phone) {
    throw new BookingError(400, "Ingresá un celular válido con código de área, o dejalo vacío");
  }
  if (!isTimeKey(input.time)) throw new BookingError(400, "Elegí un horario");

  const { barber, service, durationMs, slots } = await shopSlots(
    staff,
    tenant,
    input.date,
    input.serviceId,
    input.barberId,
  );
  const free = slots.get(input.time);
  if (free === undefined) {
    throw new BookingError(400, `Ese horario no está disponible para ese ${palabras(tenant.rubro).profesional}`);
  }
  const taken = new BookingError(409, "Ese horario ya está ocupado. Elegí otro.");
  if (!free) throw taken;

  const startsAt = zonedInstant(input.date, input.time);
  const endsAt = new Date(startsAt.getTime() + durationMs);
  try {
    return await prisma.appointment.create({
      data: {
        tenantId: tenant.id,
        barberId: barber.id,
        origin: "LOCAL",
        code: generateCode(),
        accessToken: randomBytes(24).toString("base64url"),
        startsAt,
        endsAt,
        clientName: name,
        clientPhone: phone,
        serviceId: service.id,
        price: service.price,
        paymentMethod: "EFECTIVO",
        status: "CONFIRMADO",
        confirmedAt: new Date(),
        slotLocks: { create: lockRows(barber.id, startsAt, endsAt) },
      },
      select: { id: true },
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw taken; // se ocupó mientras tanto: lo frena SlotLock
    throw e;
  }
}

type WhatsappData = {
  origin: string;
  clientName: string;
  clientPhone: string | null;
  code: string;
  startsAt: Date;
  service: { name: string };
  barber: { name: string };
};

/** Link para escribirle al cliente de un turno, o null si no dejó celular. */
export function clientWhatsapp(appt: WhatsappData) {
  if (!appt.clientPhone) return null;
  const text =
    appt.origin === "LOCAL"
      ? `Te anoté un turno: ${appt.service.name} con ${appt.barber.name} el ${formatLongDate(appt.startsAt)} a las ${formatTime(appt.startsAt)}.`
      : `Te escribo por tu turno ${appt.code}.`;
  return whatsappLink(appt.clientPhone, `Hola ${appt.clientName}! ${text}`);
}

export type BlockInput = { barberId: string; date: string; from: string; to: string; reason?: string };

/** Bloquea un horario de un barbero, o de todos (barberId = ANY_BARBER, solo el admin). */
export async function createBlock(staff: StaffScope, tenant: Tenant, input: BlockInput) {
  const { date, from, to } = input;
  if (!isDateKey(date) || !isTimeKey(from) || !isTimeKey(to)) throw new BookingError(400, "Datos inválidos");

  const p = palabras(tenant.rubro);
  let barbers = await activeBarbers(tenant.id);
  if (input.barberId === ANY_BARBER) {
    if (staff.role !== "ADMIN")
      throw new BookingError(403, `Solo el admin puede bloquear a todos los ${p.profesionales}`);
  } else {
    barbers = barbers.filter(
      (b) => b.id === input.barberId && canManage(staff, { tenantId: b.tenantId, barberId: b.id }),
    );
    if (barbers.length === 0) throw new BookingError(404, `${mayuscula(p.profesional)} no encontrado`);
  }

  const local = hoursFor(tenant.weeklyHours, date);
  if (local.length === 0) throw new BookingError(400, "Ese día el local está cerrado");
  const hours = input.barberId === ANY_BARBER ? local : barberHours(tenant, barbers[0], date);
  if (hours.length === 0) throw new BookingError(400, `Ese día el ${p.profesional} no trabaja`);

  const startsAt = zonedInstant(date, from);
  const endsAt = zonedInstant(date, to);
  if (endsAt <= startsAt) throw new BookingError(400, "La hora de fin tiene que ser posterior a la de inicio");
  // Puede cruzar el corte, pero no empezar ni terminar en él.
  const first = hours.find((r) => minutesOf(from) >= minutesOf(r.open) && minutesOf(from) < minutesOf(r.close));
  const last = hours.find((r) => minutesOf(to) > minutesOf(r.open) && minutesOf(to) <= minutesOf(r.close));
  if (!first || !last) {
    throw new BookingError(
      400,
      `El bloqueo tiene que empezar y terminar dentro del horario de atención (${describeDay(hours)})`,
    );
  }
  const unit = tenant.slotDurationMin;
  if ((minutesOf(from) - minutesOf(first.open)) % unit !== 0 || (minutesOf(to) - minutesOf(last.open)) % unit !== 0) {
    throw new BookingError(400, `Los horarios tienen que coincidir con la grilla de ${unit} minutos`);
  }

  await releaseExpired();
  try {
    // Todos o ninguno: si un barbero tiene un turno en ese rango, no se bloquea a nadie.
    await prisma.$transaction(async (tx) => {
      for (const barber of barbers) {
        await tx.blockedSlot.create({
          data: {
            tenantId: tenant.id,
            barberId: barber.id,
            startsAt,
            endsAt,
            reason: input.reason?.trim() || null,
            slotLocks: { create: lockRows(barber.id, startsAt, endsAt) },
          },
        });
      }
    });
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw new BookingError(409, "Hay turnos o bloqueos en ese rango. Cancelalos primero o elegí otro horario.");
    }
    throw e;
  }
}

export async function deleteBlock(staff: StaffScope, id: string) {
  const block = await prisma.blockedSlot.findUnique({ where: { id } });
  if (!block || !canManage(staff, block)) throw new BookingError(404, "El bloqueo no existe");
  await prisma.blockedSlot.deleteMany({ where: { id } });
}

/** Lunes de la semana de la fecha dada. */
export function weekStartOf(dateKey: string) {
  return addDaysToKey(dateKey, -((weekdayOf(dateKey) + 6) % 7));
}

/**
 * Agenda del panel. El admin ve a todos (o filtra por barbero); el barbero, solo la suya.
 */
export async function getAgenda(staff: StaffScope, tenant: Tenant, dateKey: string, barberFilter?: string) {
  if (staff.role !== "ADMIN" && staff.role !== "BARBER")
    throw new BookingError(403, "No tenés permiso para ver la agenda");
  await releaseExpired();
  const barberId = staff.role === "BARBER" ? (staff.barberId ?? "ninguno") : barberFilter || undefined;
  const scope = { tenantId: tenant.id, ...(barberId ? { barberId } : {}) };

  const dayStart = zonedInstant(dateKey, "00:00");
  const dayEnd = zonedInstant(addDaysToKey(dateKey, 1), "00:00");
  const weekStart = zonedInstant(weekStartOf(dateKey), "00:00");
  const weekEnd = zonedInstant(addDaysToKey(weekStartOf(dateKey), 7), "00:00");

  const [barbers, appointments, blocks, pending, week] = await Promise.all([
    prisma.barber.findMany({ where: { tenantId: tenant.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    prisma.appointment.findMany({
      where: { ...scope, startsAt: { gte: dayStart, lt: dayEnd } },
      include: { service: true, barber: true },
      orderBy: { startsAt: "asc" },
    }),
    prisma.blockedSlot.findMany({
      where: { ...scope, startsAt: { gte: dayStart, lt: dayEnd } },
      include: { barber: true },
      orderBy: { startsAt: "asc" },
    }),
    prisma.appointment.findMany({
      where: { ...scope, status: "PENDIENTE_WHATSAPP", endsAt: { gt: new Date() } },
      include: { service: true, barber: true },
      orderBy: { startsAt: "asc" },
    }),
    prisma.appointment.findMany({
      where: { ...scope, startsAt: { gte: weekStart, lt: weekEnd }, status: { in: ACTIVE_STATUSES } },
      select: { startsAt: true },
    }),
  ]);

  return { barbers, appointments, blocks, pending, week, barberId: barberId ?? null };
}
