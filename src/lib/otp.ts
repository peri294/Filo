import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import { BookingError } from "@/lib/errors";
import { normalizePhone } from "@/lib/format";
import { consume, purgeExpiredLimits } from "@/lib/rate-limit";
import { canSendSms, sendSms } from "@/lib/sms";

/** Códigos de 6 dígitos por SMS para verificar el celular al registrarse y para recuperar la clave. */
export type OtpPurpose = "SIGNUP" | "RESET_CLIENT" | "RESET_STAFF";

const CODE_TTL_MS = 10 * 60_000;
export const MAX_CODE_ATTEMPTS = 5;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Tope de SMS por día en todo el sistema (freno al fraude de "bombeo" de SMS). */
const DAILY_GLOBAL_CAP = Number(process.env.OTP_DAILY_CAP ?? 500);

function hashCode(phone: string, purpose: OtpPurpose, code: string) {
  return createHash("sha256").update(`${phone}:${purpose}:${code}`).digest("hex");
}

async function accountExists(phone: string, purpose: OtpPurpose) {
  if (purpose === "RESET_STAFF") return !!(await prisma.staffUser.findFirst({ where: { phone, active: true } }));
  return !!(await prisma.client.findUnique({ where: { phone } }));
}

const TOO_MANY = new BookingError(429, "Pediste demasiados códigos. Esperá un rato y probá de nuevo.");
const UNAVAILABLE = new BookingError(503, "No podemos mandar códigos en este momento. Probá más tarde.");

/** Suma un SMS al tope diario de todo el sistema. */
const consumeDailyCap = () => consume("otp:global", DAILY_GLOBAL_CAP, DAY);

/** Guarda un código nuevo (invalida los anteriores del mismo tipo) y lo manda. */
async function sendCode(phone: string, purpose: OtpPurpose) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await prisma.$transaction([
    prisma.otpCode.updateMany({ where: { phone, purpose, usedAt: null }, data: { usedAt: new Date() } }),
    prisma.otpCode.create({
      data: { phone, purpose, codeHash: hashCode(phone, purpose, code), expiresAt: new Date(Date.now() + CODE_TTL_MS) },
    }),
  ]);
  await sendSms(phone, `Tu código de verificación es ${code}. Vence en 10 minutos. No se lo pases a nadie.`);
}

/** Registro: siempre sale un SMS, así que un error se puede mostrar sin revelar si la cuenta existe. */
async function sendSignupSms(phone: string) {
  const exists = await accountExists(phone, "SIGNUP");
  if (!(await consumeDailyCap())) throw UNAVAILABLE;
  try {
    // Un celular que ya tiene cuenta: se avisa por SMS al dueño del número, no en la web.
    if (exists)
      await sendSms(
        phone,
        'Ya tenés una cuenta con este celular. Si no recordás la clave, usá "Olvidé mi contraseña".',
      );
    else await sendCode(phone, "SIGNUP");
  } catch (e) {
    console.error("No se pudo mandar el SMS de registro:", e instanceof Error ? e.message : e);
    throw UNAVAILABLE;
  }
}

/** Recuperar la clave: solo sale un SMS si la cuenta existe, así que los errores van al log y nunca a la respuesta. */
async function sendResetSms(phone: string, purpose: OtpPurpose) {
  try {
    if (!(await accountExists(phone, purpose))) return;
    if (!(await consumeDailyCap())) throw new Error("se alcanzó el tope diario de SMS (OTP_DAILY_CAP)");
    await sendCode(phone, purpose);
  } catch (e) {
    console.error("No se pudo mandar el SMS para recuperar la clave:", e instanceof Error ? e.message : e);
  }
}

/** Borra los códigos y los límites vencidos: guardan celulares e IPs que ya no hacen falta (constitución 5.4). */
async function purgeExpired() {
  await prisma.otpCode.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  await purgeExpiredLimits();
}

/**
 * Pide un código. La respuesta es la misma exista o no la cuenta, para no revelar qué celulares están
 * registrados (constitución 4.7). Al recuperar la clave, tampoco se nota en la demora: buscar la cuenta y mandar
 * el SMS pasa por `defer`, y las rutas le pasan `after` de Next para hacerlo después de responder.
 */
export async function requestCode(
  rawPhone: string,
  purpose: OtpPurpose,
  ip: string,
  defer: (task: () => Promise<void>) => unknown = (task) => task(),
) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new BookingError(400, "Ingresá un celular válido con código de área");
  if (!canSendSms()) throw UNAVAILABLE;

  if (!(await consume(`otp:ip:${ip}`, 10, 60 * MINUTE))) throw TOO_MANY;
  if (!(await consume(`otp:min:${phone}`, 1, MINUTE))) {
    throw new BookingError(429, "Ya te mandamos un código. Esperá un minuto para pedir otro.");
  }
  if (!(await consume(`otp:day:${phone}`, 5, DAY))) throw TOO_MANY;
  await purgeExpired();

  if (purpose === "SIGNUP") await sendSignupSms(phone);
  else await defer(() => sendResetSms(phone, purpose));
}

/** Verifica y consume el código. Tira 400 si es incorrecto, vencido o ya usado. */
export async function verifyCode(phone: string, purpose: OtpPurpose, code: string) {
  const invalid = new BookingError(400, "El código es incorrecto o venció. Pedí uno nuevo.");
  const otp = await prisma.otpCode.findFirst({
    where: { phone, purpose, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!otp) throw invalid;

  // El intento se cuenta antes de comparar y solo si queda alguno: así los simultáneos no pasan todos juntos.
  const { count: allowed } = await prisma.otpCode.updateMany({
    where: { id: otp.id, usedAt: null, attempts: { lt: MAX_CODE_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (allowed === 0) throw invalid;

  const given = Buffer.from(hashCode(phone, purpose, code.trim()));
  const expected = Buffer.from(otp.codeHash);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw invalid;
  // Marcarlo usado de forma atómica: si dos pedidos llegan juntos, solo uno lo consume.
  const { count } = await prisma.otpCode.updateMany({
    where: { id: otp.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  if (count === 0) throw invalid;
}
