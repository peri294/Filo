import { timingSafeEqual } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { canSendEmail, sendEmail, type Email } from "@/lib/email";
import { formatPrice } from "@/lib/format";
import { consumeEmailQuota, giveBackEmailQuota } from "@/lib/otp";
import { mayuscula, palabras } from "@/lib/rubros";
import { addDaysToKey, dateKeyOf, formatLongDate, formatTime, minutesOf, zonedInstant } from "@/lib/time";

export type NotificationKind =
  "CONFIRMADO" | "CANCELADO_LOCAL" | "RECHAZADO" | "EXPIRADO" | "RECORDATORIO" | "CANCELADO_CLIENTE";

type Tx = Prisma.TransactionClient;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const REMINDER_LEAD_HOURS = 28;
const SELF_CANCEL_MIN_HOURS = 24;
const QUIET_END_MIN = 9 * 60; // 09:00
const QUIET_START_MIN = 21 * 60; // 21:00
/** Si un proceso se cortó mientras enviaba, otro puede retomar el aviso después de este tiempo. */
const CLAIM_STALE_MS = 10 * MINUTE;

function appBaseUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

function shopWhatsappUrl(whatsapp: string) {
  return `https://wa.me/${whatsapp.replace(/\D/g, "")}`;
}

/** "a la barbería", "a la peluquería", "al centro de estética". */
function aElLocal(elLocal: string) {
  return elLocal.startsWith("el ") ? `al ${elLocal.slice(3)}` : `a ${elLocal}`;
}

/**
 * Momento en que debe salir el recordatorio de un turno (hora de Argentina): 28 horas antes,
 * y si caería entre las 21 y las 9 se adelanta a las 21 anteriores (nunca de madrugada).
 */
export function reminderAt(startsAt: Date): Date {
  const raw = new Date(startsAt.getTime() - REMINDER_LEAD_HOURS * HOUR);
  const day = dateKeyOf(raw);
  const mins = minutesOf(formatTime(raw));
  if (mins < QUIET_END_MIN) return zonedInstant(addDaysToKey(day, -1), "21:00");
  if (mins > QUIET_START_MIN) return zonedInstant(day, "21:00");
  return raw;
}

/** Verifica `Authorization: Bearer <CRON_SECRET>` en tiempo constante. Sin secreto configurado, rechaza todo. */
export function isAuthorizedCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Anota un aviso pendiente para un turno (idempotente por `(appointmentId, kind)`). */
export async function enqueueNotification(
  tx: Tx,
  appointmentId: string,
  kind: NotificationKind,
  sendAfter: Date = new Date(),
): Promise<string> {
  const row = await tx.appointmentNotification.upsert({
    where: { appointmentId_kind: { appointmentId, kind } },
    create: { appointmentId, kind, sendAfter },
    update: {},
    select: { id: true },
  });
  return row.id;
}

/** Descarta avisos pendientes que ya no aplican porque el turno cambió de estado. */
export async function discardPendingNotifications(tx: Tx, appointmentId: string, kinds: NotificationKind[]) {
  if (kinds.length === 0) return;
  await tx.appointmentNotification.updateMany({
    where: { appointmentId, kind: { in: kinds }, status: { in: ["PENDIENTE", "ENVIANDO"] } },
    data: { status: "DESCARTADO", claimedAt: null },
  });
}

type LoadedAppointment = {
  id: string;
  tenantId: string;
  barberId: string;
  origin: string;
  status: string;
  cancelReason: string | null;
  clientNotifiedAt: Date | null;
  startsAt: Date;
  clientName: string;
  price: number;
  accessToken: string;
  tenant: { slug: string; name: string; rubro: string; address: string; whatsapp: string; active: boolean };
  service: { name: string };
  barber: { name: string };
  client: { email: string } | null;
};

/** Destinatarios del aviso de cancelación al local: el profesional del turno, o los admins con email confirmado. */
async function staffCancellationRecipients(appt: LoadedAppointment): Promise<{ id: string; email: string | null }[]> {
  const barberUser = await prisma.staffUser.findFirst({
    where: { tenantId: appt.tenantId, barberId: appt.barberId, active: true, email: { not: null } },
    select: { id: true, email: true },
  });
  if (barberUser) return [barberUser];

  return prisma.staffUser.findMany({
    where: { tenantId: appt.tenantId, role: "ADMIN", active: true, email: { not: null } },
    select: { id: true, email: true },
  });
}

function buildClientEmail(
  kind: Exclude<NotificationKind, "CANCELADO_CLIENTE">,
  appt: LoadedAppointment,
  now: Date,
): Email {
  const p = palabras(appt.tenant.rubro);
  const elLocal = p.elLocal;
  const ElLocal = mayuscula(elLocal);
  const dia = formatLongDate(appt.startsAt);
  const hora = formatTime(appt.startsAt);
  const precio = formatPrice(appt.price);
  const base = appBaseUrl();
  const turnoUrl = `${base}/${appt.tenant.slug}/turno/${appt.accessToken}`;
  const reservarUrl = `${base}/${appt.tenant.slug}/reservar`;
  const waUrl = shopWhatsappUrl(appt.tenant.whatsapp);
  const direccion = appt.tenant.address ? `\nDirección: ${appt.tenant.address}.` : "";
  const pie = `Este email es automático, no lo respondas. Para hablar con ${elLocal}: ${waUrl}`;
  const to = appt.client!.email;

  if (kind === "CONFIRMADO") {
    return {
      to,
      subject: `Turno confirmado en ${appt.tenant.name}: ${dia}, ${hora}`,
      text:
        `Hola ${appt.clientName}. ${ElLocal} confirmó tu turno: ${appt.service.name} con ${appt.barber.name}, ` +
        `el ${dia} a las ${hora}.${direccion}\n` +
        `Precio: ${precio}.\n` +
        `Ver o cancelar tu turno: ${turnoUrl}\n\n${pie}`,
    };
  }

  if (kind === "RECORDATORIO") {
    const canCancelOnline = appt.startsAt.getTime() - now.getTime() > SELF_CANCEL_MIN_HOURS * HOUR;
    const cancelLimit = new Date(appt.startsAt.getTime() - SELF_CANCEL_MIN_HOURS * HOUR);
    const cancelLine = canCancelOnline
      ? `Si no podés ir, cancelalo antes del ${formatLongDate(cancelLimit)} a las ${formatTime(cancelLimit)} así otra persona usa el horario: ${turnoUrl}`
      : `Si no podés ir, avisale ${aElLocal(elLocal)} por WhatsApp: ${waUrl}\nVer tu turno: ${turnoUrl}`;
    return {
      to,
      subject: `Recordatorio: tu turno en ${appt.tenant.name} es el ${dia}, ${hora}`,
      text:
        `Hola ${appt.clientName}. Te recordamos tu turno en ${appt.tenant.name}: ${appt.service.name} con ${appt.barber.name}, ` +
        `el ${dia} a las ${hora}.${direccion}\n` +
        `Precio: ${precio}.\n` +
        `${cancelLine}\n\n${pie}`,
    };
  }

  if (kind === "CANCELADO_LOCAL") {
    return {
      to,
      subject: `${ElLocal} canceló tu turno del ${dia}, ${hora}`,
      text:
        `Hola ${appt.clientName}. ${ElLocal} (${appt.tenant.name}) canceló tu turno de ${appt.service.name} ` +
        `con ${appt.barber.name} del ${dia} a las ${hora}.\n` +
        `Podés elegir otro horario: ${reservarUrl}\n\n${pie}`,
    };
  }

  if (kind === "RECHAZADO") {
    return {
      to,
      subject: `${ElLocal} no pudo tomar tu turno del ${dia}, ${hora}`,
      text:
        `Hola ${appt.clientName}. ${ElLocal} (${appt.tenant.name}) no pudo tomar tu turno de ${appt.service.name} ` +
        `con ${appt.barber.name} del ${dia} a las ${hora}.\n` +
        `Podés elegir otro horario: ${reservarUrl}\n\n${pie}`,
    };
  }

  return {
    to,
    subject: `Tu turno del ${dia}, ${hora} no se confirmó`,
    text:
      `Hola ${appt.clientName}. ${ElLocal} (${appt.tenant.name}) no llegó a confirmar tu turno de ${appt.service.name} ` +
      `con ${appt.barber.name} del ${dia} a las ${hora} y el horario se liberó.\n` +
      `Podés elegir otro: ${reservarUrl}\n\n${pie}`,
  };
}

function buildStaffCancellationEmail(to: string, appt: LoadedAppointment): Email {
  const dia = formatLongDate(appt.startsAt);
  const hora = formatTime(appt.startsAt);
  const agendaUrl = `${appBaseUrl()}/panel?fecha=${dateKeyOf(appt.startsAt)}`;
  return {
    to,
    subject: `${appt.clientName} canceló su turno del ${dia}, ${hora}`,
    text:
      `${appt.clientName} canceló su turno de ${appt.service.name} con ${appt.barber.name}, el ${dia} a las ${hora}.\n` +
      `El horario ya está libre en la agenda: ${agendaUrl}\n\n` +
      "Este email es automático, no lo respondas.",
  };
}

async function releaseClaim(id: string) {
  await prisma.appointmentNotification.updateMany({
    where: { id, status: "ENVIANDO" },
    data: { status: "PENDIENTE", claimedAt: null },
  });
}

async function discardNotification(id: string) {
  await prisma.appointmentNotification.updateMany({
    where: { id, status: "ENVIANDO" },
    data: { status: "DESCARTADO", claimedAt: null },
  });
}

function stillValid(kind: NotificationKind, appt: LoadedAppointment, now: Date) {
  if (appt.origin !== "WEB" || appt.startsAt <= now) return false;
  if (kind === "CONFIRMADO" || kind === "RECORDATORIO") return appt.status === "CONFIRMADO" && appt.client !== null;
  if (kind === "CANCELADO_LOCAL") {
    return appt.status === "CANCELADO" && appt.cancelReason === "BARBERO" && appt.client !== null;
  }
  if (kind === "RECHAZADO") {
    return appt.status === "CANCELADO" && appt.cancelReason === "RECHAZADO" && appt.client !== null;
  }
  if (kind === "EXPIRADO") {
    return (
      appt.status === "CANCELADO" &&
      appt.cancelReason === "EXPIRADO" &&
      appt.clientNotifiedAt !== null &&
      appt.client !== null
    );
  }
  return appt.status === "CANCELADO" && appt.cancelReason === "CLIENTE";
}

/**
 * Intenta enviar un aviso por su id. Toma el registro con un UPDATE atómico para evitar duplicados,
 * vuelve a validar el estado real del turno, respeta el tope diario (70/100) y nunca lanza errores.
 */
export async function deliverNotification(notificationId: string): Promise<boolean> {
  if (!canSendEmail()) return false;
  const now = new Date();
  const staleBefore = new Date(now.getTime() - CLAIM_STALE_MS);

  const { count } = await prisma.appointmentNotification.updateMany({
    where: {
      id: notificationId,
      OR: [{ status: "PENDIENTE" }, { status: "ENVIANDO", claimedAt: { lte: staleBefore } }],
    },
    data: { status: "ENVIANDO", claimedAt: now },
  });
  if (count === 0) return false;

  try {
    const notif = await prisma.appointmentNotification.findUnique({
      where: { id: notificationId },
      include: {
        appointment: {
          include: {
            tenant: { select: { slug: true, name: true, rubro: true, address: true, whatsapp: true, active: true } },
            service: { select: { name: true } },
            barber: { select: { name: true } },
            client: { select: { email: true } },
          },
        },
      },
    });
    if (!notif) return false;

    const kind = notif.kind as NotificationKind;
    const appt = notif.appointment;

    if (!stillValid(kind, appt, now)) {
      await discardNotification(notificationId);
      return false;
    }
    if (kind === "RECORDATORIO" && (!appt.tenant.active || notif.sendAfter > now)) {
      await releaseClaim(notificationId);
      return false;
    }

    // Cada destinatario lleva su propia clave: al reintentar, al que ya le llegó no le llega de nuevo.
    let emails: { email: Email; key: string }[];
    if (kind === "CANCELADO_CLIENTE") {
      const recipients = await staffCancellationRecipients(appt);
      if (recipients.length === 0) {
        await discardNotification(notificationId);
        return false;
      }
      emails = recipients.map((r) => ({
        email: buildStaffCancellationEmail(r.email!, appt),
        key: `${notificationId}-${r.id}`,
      }));
    } else {
      emails = [{ email: buildClientEmail(kind, appt, now), key: notificationId }];
    }

    let complete = true;
    for (const { email, key } of emails) {
      if (!(await consumeEmailQuota("notice"))) {
        complete = false;
        break;
      }
      try {
        await sendEmail(email, key);
      } catch (e) {
        console.error("No se pudo mandar el aviso por email:", e instanceof Error ? e.message : e);
        await giveBackEmailQuota();
        complete = false;
      }
    }
    if (!complete) {
      await releaseClaim(notificationId);
      return false;
    }

    await prisma.appointmentNotification.update({
      where: { id: notificationId },
      data: { status: "ENVIADO", sentAt: new Date(), claimedAt: null },
    });
    return true;
  } catch (e) {
    console.error("No se pudo mandar el aviso por email:", e instanceof Error ? e.message : e);
    await releaseClaim(notificationId);
    return false;
  }
}

/**
 * Adopta turnos web confirmados previos a esta versión (sin fila `RECORDATORIO`) cuyo momento de recordatorio
 * recién llegó (dentro de la última hora), sin tocar los que ya pasaron su momento antes de publicar (CA-22).
 */
async function adoptLegacyReminders(now: Date) {
  const candidates = await prisma.appointment.findMany({
    where: {
      origin: "WEB",
      status: "CONFIRMADO",
      startsAt: { gt: now },
      tenant: { active: true },
      notifications: { none: { kind: "RECORDATORIO" } },
    },
    select: { id: true, startsAt: true, confirmedAt: true, createdAt: true },
  });
  const due = candidates
    .map((a) => ({ id: a.id, sendAfter: reminderAt(a.startsAt), confirmedAt: a.confirmedAt ?? a.createdAt }))
    .filter((a) => a.confirmedAt <= a.sendAfter && a.sendAfter <= now && now.getTime() - a.sendAfter.getTime() < HOUR);
  if (due.length > 0) {
    await prisma.appointmentNotification.createMany({
      data: due.map((a) => ({ appointmentId: a.id, kind: "RECORDATORIO", sendAfter: a.sendAfter })),
      skipDuplicates: true,
    });
  }
}

/**
 * Tarea programada (Vercel Schedules, de 9 a 21): libera vencidos, adopta recordatorios pendientes
 * y manda todos los avisos debidos (recordatorios, vencimientos y reintentos).
 */
export async function runScheduledNotifications(): Promise<{ sent: number; skipped: number }> {
  // En producción/preview sin Resend configurado no toca la base ni marca nada como enviado (CA-20).
  if (!canSendEmail()) return { sent: 0, skipped: 0 };

  const { releaseExpired } = await import("@/lib/booking");
  await releaseExpired();

  const now = new Date();
  await adoptLegacyReminders(now);

  const staleBefore = new Date(now.getTime() - CLAIM_STALE_MS);
  const pending = await prisma.appointmentNotification.findMany({
    where: {
      sendAfter: { lte: now },
      OR: [{ status: "PENDIENTE" }, { status: "ENVIANDO", claimedAt: { lte: staleBefore } }],
      NOT: { kind: "RECORDATORIO", appointment: { tenant: { active: false } } },
    },
    select: { id: true },
    orderBy: { sendAfter: "asc" },
    take: 100,
  });

  let sent = 0;
  let skipped = 0;
  for (const row of pending) {
    if (await deliverNotification(row.id)) sent++;
    else skipped++;
  }
  return { sent, skipped };
}
