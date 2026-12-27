import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import { BRAND_NAME } from "@/lib/brand";
import { BookingError } from "@/lib/errors";
import { canSendEmail, sendEmail } from "@/lib/email";
import { normalizeEmail } from "@/lib/format";
import { consume, giveBack, purgeExpiredLimits } from "@/lib/rate-limit";

/** Códigos de 6 dígitos por email para verificarlo y para recuperar la clave. */
export type OtpPurpose = "SIGNUP" | "RESET_CLIENT" | "RESET_STAFF" | StaffEmailPurpose;
/** Lleva el id del usuario del panel que lo pidió: el código de uno no le sirve a otro. */
type StaffEmailPurpose = `VERIFY_STAFF:${string}`;

const CODE_TTL_MS = 10 * 60_000;
export const MAX_CODE_ATTEMPTS = 5;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Tope de emails por día en todo el sistema (100 en el plan gratis de Resend). */
const RESERVED_FOR_CODES = 30;

function dailyGlobalCap() {
  return Number(process.env.OTP_DAILY_CAP || 100);
}

/**
 * Suma un email al tope diario compartido (`otp:global`).
 * Los avisos frenan antes para reservar 30 emails por día a los códigos (spec 007, CA-18).
 */
export function consumeEmailQuota(kind: "otp" | "notice") {
  const total = dailyGlobalCap();
  const limit = kind === "otp" ? total : Math.max(0, total - RESERVED_FOR_CODES);
  return consume("otp:global", limit, DAY);
}

/** Devuelve el lugar de un aviso que al final no salió: si no, un proveedor caído agotaría el tope a reintentos. */
export const giveBackEmailQuota = () => giveBack("otp:global");

function hashCode(email: string, purpose: OtpPurpose, code: string) {
  return createHash("sha256").update(`${email}:${purpose}:${code}`).digest("hex");
}

async function accountExists(email: string, purpose: OtpPurpose) {
  if (purpose.startsWith("VERIFY_STAFF:")) return !!(await prisma.staffUser.findUnique({ where: { email } }));
  if (purpose === "RESET_STAFF") return !!(await prisma.staffUser.findFirst({ where: { email, active: true } }));
  return !!(await prisma.client.findUnique({ where: { email } }));
}

export const INVALID_EMAIL = new BookingError(400, "Ingresá un email válido");
export const INVALID_CODE = new BookingError(400, "El código es incorrecto o venció. Pedí uno nuevo.");
const TOO_MANY = new BookingError(429, "Pediste demasiados códigos. Esperá un rato y probá de nuevo.");
const UNAVAILABLE = new BookingError(503, "No podemos mandar códigos en este momento. Probá más tarde.");

/** Suma un email al tope diario de todo el sistema. */
const consumeDailyCap = () => consumeEmailQuota("otp");

/** Guarda un código nuevo (invalida los anteriores del mismo tipo) y lo manda. */
async function sendCode(email: string, purpose: OtpPurpose) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await prisma.$transaction([
    prisma.otpCode.updateMany({ where: { email, purpose, usedAt: null }, data: { usedAt: new Date() } }),
    prisma.otpCode.create({
      data: { email, purpose, codeHash: hashCode(email, purpose, code), expiresAt: new Date(Date.now() + CODE_TTL_MS) },
    }),
  ]);
  await sendEmail({
    to: email,
    subject: `Tu código de ${BRAND_NAME}`,
    text: `Tu código es ${code}. Vence en 10 minutos. No se lo pases a nadie. Si no lo pediste, ignorá este email.`,
  });
}

/**
 * Verificar un email nuevo (registro, o el del personal): siempre sale un email, así que un error se puede mostrar sin
 * revelar si ya está en uso. Si lo está, se le avisa a su dueño por email y no en la web.
 */
async function sendNewEmail(email: string, purpose: "SIGNUP" | StaffEmailPurpose) {
  const taken = await accountExists(email, purpose);
  if (!(await consumeDailyCap())) throw UNAVAILABLE;
  try {
    if (!taken) await sendCode(email, purpose);
    else if (purpose === "SIGNUP")
      await sendEmail({
        to: email,
        subject: `Ya tenés una cuenta en ${BRAND_NAME}`,
        text: 'Ya tenés una cuenta con este email. Si no recordás la clave, usá "Olvidé mi contraseña".',
      });
    else
      await sendEmail({
        to: email,
        subject: `Tu email ya está en uso en ${BRAND_NAME}`,
        text: "Quisieron usar este email en otro usuario del panel, pero ya está en el tuyo. No hace falta que hagas nada.",
      });
  } catch (e) {
    console.error("No se pudo mandar el email de verificación:", e instanceof Error ? e.message : e);
    throw UNAVAILABLE;
  }
}

/** Recuperar la clave: solo sale un email si la cuenta existe, así que los errores van al log y nunca a la respuesta. */
async function sendResetEmail(email: string, purpose: OtpPurpose) {
  try {
    if (!(await accountExists(email, purpose))) return;
    if (!(await consumeDailyCap())) throw new Error("se alcanzó el tope diario de emails (OTP_DAILY_CAP)");
    await sendCode(email, purpose);
  } catch (e) {
    console.error("No se pudo mandar el email para recuperar la clave:", e instanceof Error ? e.message : e);
  }
}

/** Borra los códigos y los límites vencidos: guardan emails e IPs que ya no hacen falta (constitución 5.4). */
async function purgeExpired() {
  await prisma.otpCode.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  await purgeExpiredLimits();
}

/**
 * Pide un código. La respuesta es la misma exista o no la cuenta, para no revelar qué emails están
 * registrados (constitución 4.7). Al recuperar la clave, tampoco se nota en la demora: buscar la cuenta y mandar
 * el email pasa por `defer`, y las rutas le pasan `after` de Next para hacerlo después de responder.
 */
export async function requestCode(
  rawEmail: string,
  purpose: OtpPurpose,
  ip: string,
  defer: (task: () => Promise<void>) => unknown = (task) => task(),
) {
  const email = normalizeEmail(rawEmail);
  if (!email) throw INVALID_EMAIL;
  if (!canSendEmail()) throw UNAVAILABLE;

  if (!(await consume(`otp:ip:${ip}`, 10, 60 * MINUTE))) throw TOO_MANY;
  if (!(await consume(`otp:min:${email}`, 1, MINUTE))) {
    throw new BookingError(429, "Ya te mandamos un código. Esperá un minuto para pedir otro.");
  }
  if (!(await consume(`otp:day:${email}`, 5, DAY))) throw TOO_MANY;
  await purgeExpired();

  if (purpose === "RESET_CLIENT" || purpose === "RESET_STAFF") await defer(() => sendResetEmail(email, purpose));
  else await sendNewEmail(email, purpose);
}

/** Verifica y consume el código. Tira 400 si es incorrecto, vencido o ya usado. */
export async function verifyCode(email: string, purpose: OtpPurpose, code: string) {
  const otp = await prisma.otpCode.findFirst({
    where: { email, purpose, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!otp) throw INVALID_CODE;

  // El intento se cuenta antes de comparar y solo si queda alguno: así los simultáneos no pasan todos juntos.
  const { count: allowed } = await prisma.otpCode.updateMany({
    where: { id: otp.id, usedAt: null, attempts: { lt: MAX_CODE_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (allowed === 0) throw INVALID_CODE;

  const given = Buffer.from(hashCode(email, purpose, code.trim()));
  const expected = Buffer.from(otp.codeHash);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw INVALID_CODE;
  // Marcarlo usado de forma atómica: si dos pedidos llegan juntos, solo uno lo consume.
  const { count } = await prisma.otpCode.updateMany({
    where: { id: otp.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  if (count === 0) throw INVALID_CODE;
}
