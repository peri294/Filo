import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canSendEmail, devOutbox, sendEmail } from "@/lib/email";

const EMAIL = { to: "laura@example.com", subject: "Tu código de Filo", text: "Tu código es 123456." };

beforeEach(() => {
  devOutbox.length = 0;
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("EMAIL_FROM", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("envío de emails", () => {
  it("sin configurar, fuera de producción queda en la bandeja de prueba", async () => {
    expect(canSendEmail()).toBe(true);
    await sendEmail(EMAIL);
    expect(devOutbox).toEqual([EMAIL]);
  });

  it("sin configurar, en producción falla y no lo escribe en ningún lado", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(canSendEmail()).toBe(false);
    await expect(sendEmail(EMAIL)).rejects.toThrow(/no está configurado/);
    expect(devOutbox).toHaveLength(0);
  });

  it("configurado, se lo pide a Resend con la clave y el remitente", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_prueba");
    vi.stubEnv("EMAIL_FROM", "Filo <codigos@example.com>");
    const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetch);
    await sendEmail(EMAIL);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers).toMatchObject({ Authorization: "Bearer re_prueba" });
    expect(JSON.parse(String(init.body))).toEqual({ from: "Filo <codigos@example.com>", ...EMAIL });
    expect(devOutbox).toHaveLength(0);
  });

  it("si Resend responde con un error, falla", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_prueba");
    vi.stubEnv("EMAIL_FROM", "Filo <codigos@example.com>");
    vi.stubGlobal("fetch", async () => new Response("caído", { status: 500 }));
    await expect(sendEmail(EMAIL)).rejects.toThrow(/500/);
  });
});
