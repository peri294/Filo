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
  confirmStaffEmail,
  getCurrentClient,
  getCurrentStaff,
  loginClient,
  loginStaff,
  registerClient,
  requestStaffEmail,
  requireStaff,
  resetPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { devOutbox } from "@/lib/email";
import { requestCode, verifyCode } from "@/lib/otp";
import { hashPassword } from "@/lib/passwords";
import { setTenantActive } from "@/lib/superadmin";
import { advance, expectBookingError, makeShop, resetDb } from "./fixtures";

const PHONE = "5491160000000";
const EMAIL = "laura@example.com";
const OTRO = "otra@example.com";
const DATOS = { email: EMAIL, phone: PHONE, name: "Laura", password: "clave-segura", acceptTerms: true };

function lastCode(email = EMAIL) {
  const mail = devOutbox.filter((m) => m.to === email).at(-1);
  return mail?.text.match(/\b(\d{6})\b/)?.[1];
}

/** Un código que seguro no es el correcto. */
const otroCodigo = (code: string) => (code === "000000" ? "111111" : "000000");

async function signUp(datos: Partial<typeof DATOS> = {}) {
  const input = { ...DATOS, ...datos };
  await requestCode(input.email, "SIGNUP", "1.1.1.1");
  return registerClient({ ...input, code: lastCode(input.email)! });
}

/** Un barbero con usuario del panel. */
async function makeStaff(email: string | null = null) {
  const shop = await makeShop();
  return prisma.staffUser.create({
    data: {
      phone: PHONE,
      email,
      passwordHash: await hashPassword("clave-barbero"),
      name: "Ana",
      role: "BARBER",
      tenantId: shop.tenant.id,
      barberId: shop.ana.id,
    },
  });
}

/** Resend configurado pero sin responder bien. */
function resendCaido() {
  vi.stubEnv("RESEND_API_KEY", "re_prueba");
  vi.stubEnv("EMAIL_FROM", "Filo <codigos@example.com>");
  vi.stubGlobal("fetch", async () => new Response("caído", { status: 500 }));
  vi.spyOn(console, "error").mockImplementation(() => {});
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-05T11:00:00Z"));
  await resetDb();
  jar.clear();
  devOutbox.length = 0;
});

afterAll(async () => {
  vi.useRealTimers();
  await prisma.$disconnect();
});

describe("registro de clientes con código por email", () => {
  it("[003-CA-1] crea la cuenta con el código y deja la sesión iniciada", async () => {
    const client = await signUp({ phone: "11 6000-0000" });
    expect(client).toMatchObject({ email: EMAIL, phone: PHONE, emailVerifiedAt: new Date() });
    expect((await getCurrentClient())?.id).toBe(client.id);
  });

  it("[003-CA-1] sin aceptar los términos, con código incorrecto o ya usado, falla", async () => {
    await requestCode(EMAIL, "SIGNUP", "1.1.1.1");
    const code = lastCode()!;
    await expectBookingError(registerClient({ ...DATOS, code, acceptTerms: false }), 400);
    await expectBookingError(registerClient({ ...DATOS, code: otroCodigo(code) }), 400);
    await registerClient({ ...DATOS, code });
    jar.clear();
    await expectBookingError(registerClient({ ...DATOS, code }), 400);
  });

  it("[003-CA-2] con un email o un celular inválido no crea la cuenta", async () => {
    const pedido = await expectBookingError(requestCode("laura@", "SIGNUP", "1.1.1.1"), 400);
    expect(pedido.message).toBe("Ingresá un email válido");
    expect(devOutbox).toHaveLength(0);

    await requestCode(EMAIL, "SIGNUP", "1.1.1.1");
    const code = lastCode()!;
    const email = await expectBookingError(registerClient({ ...DATOS, email: "laura@", code }), 400);
    expect(email.message).toBe("Ingresá un email válido");
    const celular = await expectBookingError(registerClient({ ...DATOS, phone: "123", code }), 400);
    expect(celular.message).toMatch(/celular válido/);
    expect(await prisma.client.count()).toBe(0);
    await registerClient({ ...DATOS, code }); // el código no se gastó por un dato mal escrito
  });

  it("[003-CA-3] si el email ya tiene cuenta, se le avisa por email y no se manda código", async () => {
    await signUp();
    advance(2);
    devOutbox.length = 0;
    await requestCode(EMAIL, "SIGNUP", "1.1.1.1"); // misma respuesta que siempre
    expect(devOutbox).toHaveLength(1);
    expect(devOutbox[0].text).toMatch(/Ya tenés una cuenta/);
    expect(lastCode()).toBeUndefined();
  });

  it("[003-CA-4] se registra con el email escrito con mayúsculas y espacios", async () => {
    await requestCode(" Laura@Example.com ", "SIGNUP", "1.1.1.1");
    const client = await registerClient({ ...DATOS, email: "LAURA@example.com", code: lastCode()! });
    expect(client.email).toBe(EMAIL);
  });

  it("[003-CA-13] el código vence a los 10 minutos", async () => {
    await requestCode(EMAIL, "SIGNUP", "1.1.1.1");
    advance(11);
    await expectBookingError(verifyCode(EMAIL, "SIGNUP", lastCode()!), 400);
  });

  it("[003-CA-13] el código sirve una sola vez, aunque se use dos veces juntas", async () => {
    await requestCode(EMAIL, "SIGNUP", "1.1.1.1");
    const code = lastCode()!;
    const usos = await Promise.allSettled([verifyCode(EMAIL, "SIGNUP", code), verifyCode(EMAIL, "SIGNUP", code)]);
    expect(usos.filter((u) => u.status === "fulfilled")).toHaveLength(1);
  });

  it("[003-CA-13] después de 5 intentos fallidos el código deja de servir", async () => {
    await requestCode(EMAIL, "SIGNUP", "1.1.1.1");
    const code = lastCode()!;
    for (let i = 0; i < 5; i++) await expectBookingError(verifyCode(EMAIL, "SIGNUP", otroCodigo(code)), 400);
    await expectBookingError(verifyCode(EMAIL, "SIGNUP", code), 400);
  });

  it("[003-CA-13] con 50 intentos simultáneos solo se evalúan 5: el código correcto en el lugar 50 no entra", async () => {
    await requestCode(EMAIL, "SIGNUP", "1.1.1.1");
    const code = lastCode()!;
    const intentos = Array.from({ length: 49 }, (_, i) => String((Number(code) + 1 + i) % 1_000_000).padStart(6, "0"));
    const resultados = await Promise.allSettled([...intentos, code].map((c) => verifyCode(EMAIL, "SIGNUP", c)));
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(0);
    expect((await prisma.otpCode.findFirstOrThrow({ where: { email: EMAIL } })).attempts).toBe(5);
  });
});

describe("límites de envío de códigos", () => {
  it("[003-CA-14] un código por minuto y 5 por día por email", async () => {
    await requestCode(EMAIL, "SIGNUP", "1.1.1.1");
    await expectBookingError(requestCode(EMAIL, "SIGNUP", "1.1.1.1"), 429);
    for (let i = 0; i < 4; i++) {
      advance(2);
      await requestCode(EMAIL, "SIGNUP", "1.1.1.1");
    }
    advance(2);
    await expectBookingError(requestCode(EMAIL, "SIGNUP", "1.1.1.1"), 429);
  });

  it("[003-CA-14] 20 pedidos simultáneos con el mismo email mandan un solo código", async () => {
    const pedidos = Array.from({ length: 20 }, () => requestCode(EMAIL, "SIGNUP", "1.1.1.1"));
    await Promise.allSettled(pedidos);
    expect(devOutbox).toHaveLength(1);
  });

  it("[003-CA-14] 40 pedidos simultáneos desde una IP con emails distintos mandan 10 códigos", async () => {
    const pedidos = Array.from({ length: 40 }, (_, i) => requestCode(`c${i}@example.com`, "SIGNUP", "2.2.2.2"));
    await Promise.allSettled(pedidos);
    expect(devOutbox).toHaveLength(10);
  });

  it("[003-CA-14] 10 por hora por IP aunque cambie el email", async () => {
    for (let i = 0; i < 10; i++) await requestCode(`c${i}@example.com`, "SIGNUP", "2.2.2.2");
    await expectBookingError(requestCode("c99@example.com", "SIGNUP", "2.2.2.2"), 429);
  });

  it("[003-CA-15] al llegar al tope diario (100) no sale ningún email más hasta el otro día", async () => {
    await signUp();
    await prisma.rateLimit.update({ where: { key: "otp:global" }, data: { count: 99 } });
    await requestCode("c1@example.com", "SIGNUP", "2.2.2.1"); // el número 100
    devOutbox.length = 0;
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expectBookingError(requestCode("c2@example.com", "SIGNUP", "2.2.2.2"), 503);
    advance(2);
    await requestCode(EMAIL, "RESET_CLIENT", "2.2.2.3"); // no revela que la cuenta existe
    expect(devOutbox).toHaveLength(0);

    advance(24 * 60);
    await requestCode("c3@example.com", "SIGNUP", "2.2.2.4");
    expect(devOutbox).toHaveLength(1);
  });
});

describe("recuperación de contraseña", () => {
  it("[003-CA-9] con un email sin cuenta responde igual y no manda nada", async () => {
    await requestCode(EMAIL, "RESET_CLIENT", "1.1.1.1");
    expect(devOutbox).toHaveLength(0);
  });

  it("[003-CA-16] sin email configurado en producción avisa igual, tenga o no cuenta", async () => {
    await signUp();
    advance(2);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "");
    const conCuenta = await expectBookingError(requestCode(EMAIL, "RESET_CLIENT", "1.1.1.1"), 503);
    const sinCuenta = await expectBookingError(requestCode(OTRO, "RESET_CLIENT", "1.1.1.1"), 503);
    const registro = await expectBookingError(requestCode("c1@example.com", "SIGNUP", "1.1.1.1"), 503);
    expect(sinCuenta.message).toMatch(/No podemos mandar códigos en este momento/);
    expect(conCuenta.message).toBe(sinCuenta.message);
    expect(registro.message).toBe(sinCuenta.message);
  });

  it("[003-CA-9] si el proveedor de email falla, recuperar la clave no revela que la cuenta existe", async () => {
    await signUp();
    advance(2);
    resendCaido();
    await expect(requestCode(EMAIL, "RESET_CLIENT", "1.1.1.1")).resolves.toBeUndefined();
    await expect(requestCode(OTRO, "RESET_CLIENT", "1.1.1.1")).resolves.toBeUndefined();
  });

  it("[003-CA-3] si el proveedor de email falla, el registro avisa igual tenga o no cuenta el email", async () => {
    await signUp();
    advance(2);
    resendCaido();
    const conCuenta = await expectBookingError(requestCode(EMAIL, "SIGNUP", "1.1.1.1"), 503);
    const sinCuenta = await expectBookingError(requestCode(OTRO, "SIGNUP", "1.1.1.1"), 503);
    expect(conCuenta.message).toBe(sinCuenta.message);
  });

  it("[003-CA-9] la búsqueda de la cuenta y el email quedan para después de responder", async () => {
    await signUp();
    advance(2);
    devOutbox.length = 0;
    const pendientes: (() => Promise<void>)[] = [];
    await requestCode(EMAIL, "RESET_CLIENT", "1.1.1.1", (tarea) => void pendientes.push(tarea));
    expect(devOutbox).toHaveLength(0);
    expect(pendientes).toHaveLength(1);
    await pendientes[0]();
    expect(devOutbox).toHaveLength(1);
  });

  it("[003-CA-8] cambia la clave y cierra las demás sesiones", async () => {
    await signUp();
    const viejaSesion = new Map(jar);
    advance(2);
    await requestCode(EMAIL, "RESET_CLIENT", "1.1.1.1");
    await resetPassword("CLIENT", EMAIL, lastCode()!, "clave-nueva-1");
    expect((await getCurrentClient())?.email).toBe(EMAIL);
    // La sesión vieja ya no sirve.
    jar.clear();
    for (const [k, v] of viejaSesion) jar.set(k, v);
    expect(await getCurrentClient()).toBeNull();
    jar.clear();
    expect(await loginClient(EMAIL, "clave-segura", "1.1.1.1")).toMatch(/incorrectos/);
    expect(await loginClient(EMAIL, "clave-nueva-1", "1.1.1.1")).toBeNull();
  });

  it("[003-CA-4] recupera la clave con el email escrito distinto", async () => {
    await signUp();
    advance(2);
    await requestCode("LAURA@Example.com", "RESET_CLIENT", "1.1.1.1");
    await resetPassword("CLIENT", " Laura@example.com", lastCode()!, "clave-nueva-1");
    expect((await getCurrentClient())?.email).toBe(EMAIL);
  });

  it("[003-CA-11] el personal recupera su clave sin tocar su cuenta de cliente con el mismo email", async () => {
    await makeStaff(EMAIL);
    await signUp();
    advance(2);
    await requestCode(EMAIL, "RESET_STAFF", "1.1.1.1");
    await resetPassword("STAFF", EMAIL, lastCode()!, "clave-barbero-2");
    expect((await getCurrentStaff())?.role).toBe("BARBER");
    expect(await loginStaff(PHONE, "clave-barbero-2", "1.1.1.1")).toBeNull();
    expect(await loginClient(EMAIL, "clave-segura", "1.1.1.1")).toBeNull(); // la de cliente no cambió
  });

  it("[003-CA-12] el personal sin email confirmado no recibe nada y la respuesta no lo revela", async () => {
    await makeStaff(null);
    await expect(requestCode(EMAIL, "RESET_STAFF", "1.1.1.1")).resolves.toBeUndefined();
    expect(devOutbox).toHaveLength(0);
    await expectBookingError(resetPassword("STAFF", EMAIL, "123456", "clave-barbero-2"), 400);
    expect(await loginStaff(PHONE, "clave-barbero", "1.1.1.1")).toBeNull();
  });
});

describe("login de clientes", () => {
  it("[003-CA-5] entra con email y clave, y el error no revela si la cuenta existe", async () => {
    const client = await signUp();
    jar.clear();
    const claveMala = await loginClient(EMAIL, "mala", "1.1.1.1");
    expect(claveMala).toBe("Email o contraseña incorrectos");
    expect(await loginClient(OTRO, "mala", "1.1.1.1")).toBe(claveMala);
    expect(await loginClient(PHONE, "clave-segura", "1.1.1.1")).toBe(claveMala); // con el celular ya no se entra
    expect(await getCurrentClient()).toBeNull();
    expect(await loginClient(EMAIL, "clave-segura", "1.1.1.1")).toBeNull();
    expect((await getCurrentClient())?.id).toBe(client.id);
  });

  it("[003-CA-4] entra con el email escrito con mayúsculas y espacios", async () => {
    await signUp();
    expect(await loginClient(" LAURA@Example.com ", "clave-segura", "1.1.1.1")).toBeNull();
  });

  it("[003-CA-6] 5 fallos con el mismo email lo frenan solo a él", async () => {
    await signUp();
    await signUp({ email: OTRO, phone: "11 6000-0001" });
    for (let i = 0; i < 5; i++) expect(await loginClient(EMAIL, "mala", `3.3.3.${i}`)).toMatch(/incorrectos/);
    expect(await loginClient(EMAIL, "clave-segura", "4.4.4.4")).toMatch(/Demasiados intentos/);
    expect(await loginClient(OTRO, "clave-segura", "4.4.4.4")).toBeNull();
    advance(16);
    expect(await loginClient(EMAIL, "clave-segura", "4.4.4.4")).toBeNull();
  });

  it("[003-CA-6] 10 fallos desde una IP la frenan solo a ella", async () => {
    await signUp();
    for (let i = 0; i < 10; i++)
      expect(await loginClient(`c${i}@example.com`, "mala", "6.6.6.6")).toMatch(/incorrectos/);
    expect(await loginClient(EMAIL, "clave-segura", "6.6.6.6")).toMatch(/Demasiados intentos/);
    expect(await loginClient(EMAIL, "clave-segura", "7.7.7.7")).toBeNull();
  });
});

describe("celular de contacto", () => {
  it("[003-CA-17] dos cuentas pueden tener el mismo celular", async () => {
    const una = await signUp();
    const otra = await signUp({ email: OTRO });
    expect(otra.id).not.toBe(una.id);
    expect(otra.phone).toBe(una.phone);
  });
});

describe("email del personal", () => {
  it("[003-CA-10] el personal confirma su email y queda solo en su usuario", async () => {
    const ana = await makeStaff();
    const admin = await prisma.staffUser.create({
      data: { phone: "5491160000009", passwordHash: "x", name: "Admin", role: "ADMIN", tenantId: ana.tenantId },
    });
    await requestStaffEmail(ana, " Ana@Example.com ", "clave-barbero", "1.1.1.1");
    expect((await prisma.staffUser.findUniqueOrThrow({ where: { id: ana.id } })).email).toBeNull(); // falta confirmar
    await expectBookingError(confirmStaffEmail(ana.id, "ana@example.com", "000000x"), 400);
    await confirmStaffEmail(ana.id, "ana@example.com", lastCode("ana@example.com")!);
    expect((await prisma.staffUser.findUniqueOrThrow({ where: { id: ana.id } })).email).toBe("ana@example.com");
    expect((await prisma.staffUser.findUniqueOrThrow({ where: { id: admin.id } })).email).toBeNull();
  });

  it("[003-CA-10] con la clave actual incorrecta no sale el código, y a los 5 fallos se frena", async () => {
    const ana = await makeStaff();
    for (let i = 0; i < 5; i++) await expectBookingError(requestStaffEmail(ana, EMAIL, "mala", `3.3.3.${i}`), 400);
    await expectBookingError(requestStaffEmail(ana, EMAIL, "clave-barbero", "4.4.4.4"), 429);
    expect(devOutbox).toHaveLength(0);
  });

  it("[003-CA-10] un email de otro usuario del panel no se guarda ni se revela", async () => {
    const ana = await makeStaff();
    await prisma.staffUser.create({
      data: { phone: "5491160000009", email: EMAIL, passwordHash: "x", name: "S", role: "SUPERADMIN" },
    });
    await expect(requestStaffEmail(ana, EMAIL, "clave-barbero", "1.1.1.1")).resolves.toBeUndefined();
    expect(devOutbox).toHaveLength(1); // se le avisa al dueño del email, sin código
    expect(lastCode()).toBeUndefined();
    await expectBookingError(confirmStaffEmail(ana.id, EMAIL, "123456"), 400);
  });

  it("[003-CA-10] si dos usuarios confirman el mismo email, queda en el primero y el otro ve un código inválido", async () => {
    const ana = await makeStaff();
    const beto = await prisma.staffUser.create({
      data: {
        phone: "5491160000009",
        passwordHash: await hashPassword("clave-beto-1"),
        name: "Beto",
        role: "ADMIN",
        tenantId: ana.tenantId,
      },
    });
    await requestStaffEmail(ana, EMAIL, "clave-barbero", "1.1.1.1");
    const codigoAna = lastCode()!;
    advance(2);
    await requestStaffEmail(beto, EMAIL, "clave-beto-1", "1.1.1.1");
    await confirmStaffEmail(ana.id, EMAIL, codigoAna);
    const error = await expectBookingError(confirmStaffEmail(beto.id, EMAIL, lastCode()!), 400);
    expect(error.message).toMatch(/código es incorrecto o venció/);
  });

  it("[003-CA-10] el código que pidió un usuario no le sirve a otro", async () => {
    const ana = await makeStaff();
    const beto = await prisma.staffUser.create({
      data: { phone: "5491160000009", passwordHash: "x", name: "Beto", role: "ADMIN", tenantId: ana.tenantId },
    });
    await requestStaffEmail(ana, EMAIL, "clave-barbero", "1.1.1.1");
    await expectBookingError(confirmStaffEmail(beto.id, EMAIL, lastCode()!), 400);
  });
});

describe("login del personal", () => {
  it("frena después de 5 intentos fallidos con el mismo celular", async () => {
    await prisma.staffUser.create({
      data: { phone: PHONE, passwordHash: await hashPassword("clave-buena"), name: "X", role: "SUPERADMIN" },
    });
    for (let i = 0; i < 5; i++) expect(await loginStaff(PHONE, "mala", `3.3.3.${i}`)).toMatch(/incorrectos/);
    expect(await loginStaff(PHONE, "clave-buena", "4.4.4.4")).toMatch(/Demasiados intentos/);
  });

  it("un ataque desde una IP no bloquea el ingreso del resto del personal", async () => {
    await prisma.staffUser.create({
      data: { phone: PHONE, passwordHash: await hashPassword("clave-buena"), name: "X", role: "SUPERADMIN" },
    });
    // 250 intentos fallidos desde una sola IP, con celulares distintos.
    for (let i = 0; i < 250; i++) await loginStaff(`11 7000-${String(i).padStart(4, "0")}`, "mala", "66.66.66.66");
    expect(await loginStaff("11 7000-9999", "mala", "66.66.66.66")).toMatch(/Demasiados intentos/);
    // El resto entra normalmente desde otra IP.
    expect(await loginStaff(PHONE, "clave-buena", "10.0.0.7")).toBeNull();
  });

  it("30 intentos simultáneos con el mismo celular: solo se prueban 5 claves", async () => {
    const intentos = Array.from({ length: 30 }, (_, i) => loginStaff(PHONE, "mala", `3.3.4.${i}`));
    const errores = await Promise.all(intentos);
    expect(errores.filter((e) => /incorrectos/.test(e!))).toHaveLength(5);
  });

  it("entrar con una cuenta propia no borra los intentos fallidos de esa IP", async () => {
    await prisma.staffUser.create({
      data: { phone: PHONE, passwordHash: await hashPassword("clave-buena"), name: "X", role: "SUPERADMIN" },
    });
    for (let i = 0; i < 9; i++) await loginStaff(`11 7000-000${i}`, "mala", "66.66.66.66");
    expect(await loginStaff(PHONE, "clave-buena", "66.66.66.66")).toBeNull();
    expect(await loginStaff("11 7000-0010", "mala", "66.66.66.66")).toMatch(/incorrectos/); // el décimo
    expect(await loginStaff("11 7000-0011", "mala", "66.66.66.66")).toMatch(/Demasiados intentos/);
  });

  it("los ingresos correctos no consumen ningún límite", async () => {
    await prisma.staffUser.create({
      data: { phone: PHONE, passwordHash: await hashPassword("clave-buena"), name: "X", role: "SUPERADMIN" },
    });
    for (let i = 0; i < 30; i++) expect(await loginStaff(PHONE, "clave-buena", "10.0.0.8")).toBeNull();
  });

  it("con la barbería suspendida, el panel queda bloqueado", async () => {
    const shop = await makeShop();
    await prisma.staffUser.create({
      data: {
        phone: PHONE,
        passwordHash: await hashPassword("clave-buena"),
        name: "Admin",
        role: "ADMIN",
        tenantId: shop.tenant.id,
      },
    });
    expect(await loginStaff(PHONE, "clave-buena", "1.1.1.1")).toBeNull();
    expect((await requireStaff(["ADMIN"])).role).toBe("ADMIN");
    await setTenantActive(shop.tenant.id, false);
    await expectBookingError(requireStaff(["ADMIN"]), 401); // suspender cierra sus sesiones
    expect(await loginStaff(PHONE, "clave-buena", "1.1.1.1")).toBeNull();
    await expectBookingError(requireStaff(["ADMIN"]), 403);
  });

  it("un barbero no pasa un chequeo de admin", async () => {
    const shop = await makeShop();
    await prisma.staffUser.create({
      data: {
        phone: PHONE,
        passwordHash: await hashPassword("clave-buena"),
        name: "Ana",
        role: "BARBER",
        tenantId: shop.tenant.id,
        barberId: shop.ana.id,
      },
    });
    await loginStaff(PHONE, "clave-buena", "1.1.1.1");
    await expectBookingError(requireStaff(["ADMIN"]), 403);
  });
});

describe("datos que no hace falta guardar", () => {
  it("los límites y los códigos vencidos se borran solos; los vigentes quedan", async () => {
    await requestCode("c1@example.com", "SIGNUP", "5.5.5.5");
    await loginStaff("11 6200-0002", "mala", "5.5.5.6");
    advance(25 * 60);
    await requestCode("c3@example.com", "SIGNUP", "5.5.5.7");
    const claves = (await prisma.rateLimit.findMany()).map((r) => r.key);
    expect(claves.sort()).toEqual(["otp:day:c3@example.com", "otp:global", "otp:ip:5.5.5.7", "otp:min:c3@example.com"]);
    expect((await prisma.otpCode.findMany()).map((c) => c.email)).toEqual(["c3@example.com"]);
  });

  it("un intento fallido de login también limpia los límites vencidos", async () => {
    await loginStaff("11 6200-0002", "mala", "5.5.5.6");
    advance(16);
    await loginStaff("11 6200-0004", "mala", "5.5.5.8");
    const claves = (await prisma.rateLimit.findMany()).map((r) => r.key);
    expect(claves.sort()).toEqual(["login:staff:account:5491162000004", "login:staff:ip:5.5.5.8"]);
  });
});
