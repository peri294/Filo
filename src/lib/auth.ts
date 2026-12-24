import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { isUniqueViolation, prisma } from "@/lib/db";
import { BookingError } from "@/lib/errors";
import { normalizeEmail, normalizePhone } from "@/lib/format";
import { INVALID_CODE, INVALID_EMAIL, requestCode, verifyCode } from "@/lib/otp";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/passwords";
import { mayuscula, palabras } from "@/lib/rubros";
import { consume, giveBack, purgeExpiredLimits, resetLimit } from "@/lib/rate-limit";

/**
 * Dos tipos de sesión con cookies separadas:
 * - STAFF: superadmin, admin de barbería y barberos (/panel, /superadmin).
 * - CLIENT: clientes (/cuenta y reservas).
 * La cookie lleva un id aleatorio; en la tabla Session se guarda su hash.
 */
export type SessionKind = "STAFF" | "CLIENT";
export type StaffRole = "SUPERADMIN" | "ADMIN" | "BARBER";

const PROD = process.env.NODE_ENV === "production";
// En producción el prefijo __Host- obliga a HTTPS, path=/ y sin dominio.
const COOKIE: Record<SessionKind, string> = {
  STAFF: PROD ? "__Host-panel_session" : "panel_session",
  CLIENT: PROD ? "__Host-cliente_session" : "cliente_session",
};
const SESSION_HOURS: Record<SessionKind, number> = { STAFF: 12, CLIENT: 24 * 30 };

const WINDOW_MS = 15 * 60_000;
// Solo cuentan los intentos fallidos, y el bloqueo es por IP o por cuenta (el email o el celular con que se entra): nunca para toda la
// plataforma (un tope global dejaría que una sola persona deje sin acceso a todos).
const MAX_FAILS_PER_IP = 10;
const MAX_FAILS_PER_ACCOUNT = 5;

function hashId(id: string) {
  return createHash("sha256").update(id).digest("hex");
}

async function startSession(kind: SessionKind, ownerId: string) {
  const id = randomBytes(32).toString("base64url");
  const now = Date.now();
  await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date(now) } } });
  await prisma.session.create({
    data: {
      idHash: hashId(id),
      kind,
      staffUserId: kind === "STAFF" ? ownerId : null,
      clientId: kind === "CLIENT" ? ownerId : null,
      expiresAt: new Date(now + SESSION_HOURS[kind] * 3_600_000),
    },
  });
  (await cookies()).set(COOKIE[kind], id, {
    httpOnly: true,
    sameSite: "lax",
    secure: PROD,
    path: "/",
    maxAge: SESSION_HOURS[kind] * 3600,
  });
}

async function currentSession(kind: SessionKind) {
  const id = (await cookies()).get(COOKIE[kind])?.value;
  if (!id) return null;
  const session = await prisma.session.findUnique({ where: { idHash: hashId(id) } });
  if (!session || session.kind !== kind || session.expiresAt <= new Date()) return null;
  return session;
}

export async function getCurrentStaff() {
  const session = await currentSession("STAFF");
  if (!session?.staffUserId) return null;
  const user = await prisma.staffUser.findUnique({
    where: { id: session.staffUserId },
    include: { tenant: true, barber: true },
  });
  return user?.active ? user : null;
}

export type CurrentStaff = NonNullable<Awaited<ReturnType<typeof getCurrentStaff>>>;

export async function getCurrentClient() {
  const session = await currentSession("CLIENT");
  if (!session?.clientId) return null;
  return prisma.client.findUnique({ where: { id: session.clientId } });
}

export type CurrentClient = NonNullable<Awaited<ReturnType<typeof getCurrentClient>>>;

/** Personal logueado con alguno de los roles pedidos y con su barbería activa. */
export async function requireStaff(roles: StaffRole[] = ["SUPERADMIN", "ADMIN", "BARBER"]) {
  const user = await getCurrentStaff();
  if (!user) throw new BookingError(401, "Iniciá sesión para continuar");
  if (!roles.includes(user.role as StaffRole)) throw new BookingError(403, "No tenés permiso para hacer esto");
  if (user.role !== "SUPERADMIN" && !user.tenant?.active) {
    const p = user.tenant ? palabras(user.tenant.rubro) : null;
    const local = p ? `${mayuscula(p.esteLocal)} está ${p.suspendido}` : "Este local está suspendido";
    throw new BookingError(403, `${local}. Comunicate con soporte.`);
  }
  return user;
}

export async function requireClient() {
  const client = await getCurrentClient();
  if (!client) throw new BookingError(401, "Iniciá sesión para continuar");
  return client;
}

let dummyHash: Promise<string> | null = null;

const TOO_MANY_ATTEMPTS = "Demasiados intentos. Esperá unos minutos.";

const failKeys = (scope: string, account: string, ip: string) => ({
  ip: `login:${scope}:ip:${ip}`,
  account: `login:${scope}:account:${account}`,
});

/**
 * Cuenta el intento antes de mirar la clave (si se contara después, muchos intentos simultáneos pasarían juntos).
 * Devuelve false si esta IP o esta cuenta ya acumularon demasiados fallidos. Si la clave era correcta, el intento
 * se devuelve con loginSucceeded.
 */
async function startAttempt(scope: string, account: string, ip: string) {
  const keys = failKeys(scope, account, ip);
  if (!(await consume(keys.ip, MAX_FAILS_PER_IP, WINDOW_MS))) return false;
  if (await consume(keys.account, MAX_FAILS_PER_ACCOUNT, WINDOW_MS)) return true;
  await giveBack(keys.ip);
  return false;
}

/** Los fallidos de la IP quedan: si no, quien prueba claves ajenas los borraría entrando con su propia cuenta. */
async function loginSucceeded(scope: string, account: string, ip: string) {
  const keys = failKeys(scope, account, ip);
  await giveBack(keys.ip);
  await resetLimit(keys.account);
}

async function checkPassword(password: string, hash: string | undefined) {
  // Con un usuario inexistente igual se calcula un hash, para no revelar por el tiempo de respuesta.
  dummyHash ??= hashPassword("contraseña-de-relleno");
  return verifyPassword(password, hash ?? (await dummyHash));
}

const WRONG_STAFF_LOGIN = "Celular o contraseña incorrectos";
const WRONG_CLIENT_LOGIN = "Email o contraseña incorrectos";

/** Devuelve un mensaje de error, o null si el login fue correcto. */
export async function loginStaff(rawPhone: string, password: string, ip: string): Promise<string | null> {
  const phone = normalizePhone(rawPhone) ?? "invalido";
  if (!(await startAttempt("staff", phone, ip))) return TOO_MANY_ATTEMPTS;
  const user = await prisma.staffUser.findUnique({ where: { phone } });
  const ok = await checkPassword(password, user?.passwordHash);
  if (!user || !ok || !user.active) {
    await purgeExpiredLimits();
    return WRONG_STAFF_LOGIN;
  }
  await loginSucceeded("staff", phone, ip);
  await startSession("STAFF", user.id);
  return null;
}

export async function loginClient(rawEmail: string, password: string, ip: string): Promise<string | null> {
  const email = normalizeEmail(rawEmail) ?? "invalido";
  if (!(await startAttempt("client", email, ip))) return TOO_MANY_ATTEMPTS;
  const client = await prisma.client.findUnique({ where: { email } });
  const ok = await checkPassword(password, client?.passwordHash);
  if (!client || !ok) {
    await purgeExpiredLimits();
    return WRONG_CLIENT_LOGIN;
  }
  await loginSucceeded("client", email, ip);
  await startSession("CLIENT", client.id);
  return null;
}

export type RegisterInput = {
  email: string;
  phone: string;
  code: string;
  name: string;
  password: string;
  acceptTerms: boolean;
};

/** Crea la cuenta del cliente (con el email verificado por código) y deja la sesión iniciada. */
export async function registerClient(input: RegisterInput) {
  const email = normalizeEmail(input.email);
  if (!email) throw INVALID_EMAIL;
  const phone = normalizePhone(input.phone);
  if (!phone) throw new BookingError(400, "Ingresá un celular válido con código de área");
  if (!input.acceptTerms)
    throw new BookingError(400, "Para crear la cuenta tenés que aceptar los términos y la política de privacidad");
  const problem = passwordProblem(input.password);
  if (problem) throw new BookingError(400, problem);

  await verifyCode(email, "SIGNUP", input.code);
  if (await prisma.client.findUnique({ where: { email } })) {
    throw new BookingError(409, "Ya hay una cuenta con ese email. Ingresá o recuperá tu contraseña.");
  }
  const now = new Date();
  const client = await prisma.client.create({
    data: {
      email,
      emailVerifiedAt: now,
      phone,
      name: input.name.trim(),
      passwordHash: await hashPassword(input.password),
      acceptedTermsAt: now,
    },
  });
  await startSession("CLIENT", client.id);
  return client;
}

/** Cambia la clave con un código por email, cierra todas las sesiones de esa cuenta y abre una nueva. */
export async function resetPassword(kind: SessionKind, rawEmail: string, code: string, password: string) {
  const email = normalizeEmail(rawEmail);
  if (!email) throw INVALID_EMAIL;
  const problem = passwordProblem(password);
  if (problem) throw new BookingError(400, problem);

  await verifyCode(email, kind === "STAFF" ? "RESET_STAFF" : "RESET_CLIENT", code);
  const passwordHash = await hashPassword(password);
  if (kind === "STAFF") {
    const user = await prisma.staffUser.findUnique({ where: { email } });
    if (!user || !user.active) throw INVALID_CODE;
    await prisma.$transaction([
      prisma.staffUser.update({ where: { id: user.id }, data: { passwordHash } }),
      prisma.session.deleteMany({ where: { staffUserId: user.id } }),
    ]);
    await startSession("STAFF", user.id);
  } else {
    const client = await prisma.client.findUnique({ where: { email } });
    if (!client) throw INVALID_CODE;
    await prisma.$transaction([
      prisma.client.update({ where: { id: client.id }, data: { passwordHash } }),
      prisma.session.deleteMany({ where: { clientId: client.id } }),
    ]);
    await startSession("CLIENT", client.id);
  }
}

type StaffIdentity = { id: string; phone: string; email: string | null; passwordHash: string };

/**
 * El personal pide el código para cargar o cambiar el email con el que recupera su clave. Pide la clave actual, con los
 * mismos límites que el ingreso: si no, quien encuentre una sesión abierta podría quedarse con la cuenta.
 */
export async function requestStaffEmail(user: StaffIdentity, rawEmail: string, password: string, ip: string) {
  const email = normalizeEmail(rawEmail);
  if (!email) throw INVALID_EMAIL;
  if (email === user.email) throw new BookingError(400, "Ese ya es tu email");
  if (!(await startAttempt("staff", user.phone, ip))) throw new BookingError(429, TOO_MANY_ATTEMPTS);
  if (!(await verifyPassword(password, user.passwordHash))) {
    throw new BookingError(400, "La contraseña actual es incorrecta");
  }
  await loginSucceeded("staff", user.phone, ip);
  await requestCode(email, `VERIFY_STAFF:${user.id}`, ip);
}

/** Guarda el email en el usuario que pidió el código. */
export async function confirmStaffEmail(userId: string, rawEmail: string, code: string) {
  const email = normalizeEmail(rawEmail);
  if (!email) throw INVALID_EMAIL;
  await verifyCode(email, `VERIFY_STAFF:${userId}`, code);
  try {
    await prisma.staffUser.update({ where: { id: userId }, data: { email } });
  } catch (e) {
    // Otro usuario lo confirmó en el medio: se responde como un código inválido, para no revelarlo (constitución 4.7).
    if (isUniqueViolation(e)) throw INVALID_CODE;
    throw e;
  }
}

/** Plan B: el admin (a sus barberos) o el superadmin (a los admins) asignan una clave nueva. */
export async function setStaffPassword(userId: string, password: string) {
  const problem = passwordProblem(password);
  if (problem) throw new BookingError(400, problem);
  await prisma.$transaction([
    prisma.staffUser.update({ where: { id: userId }, data: { passwordHash: await hashPassword(password) } }),
    prisma.session.deleteMany({ where: { staffUserId: userId } }),
  ]);
}

/** Borra la sesión en la base: la cookie deja de servir aunque alguien la haya copiado. */
export async function logout(kind: SessionKind) {
  const store = await cookies();
  const id = store.get(COOKIE[kind])?.value;
  if (id) await prisma.session.deleteMany({ where: { idHash: hashId(id) } });
  store.delete(COOKIE[kind]);
}
