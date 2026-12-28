/**
 * Envío de emails. En producción usa Resend (RESEND_API_KEY, EMAIL_FROM).
 * Sin esas variables, fuera de producción el mensaje se escribe en la consola y queda en
 * `devOutbox` (lo usan los tests); en producción, sin configurar, falla.
 */
export type Email = { to: string; subject: string; text: string };

export const devOutbox: Email[] = [];

const TIMEOUT_MS = 10_000;

function resendConfig() {
  const { RESEND_API_KEY: key, EMAIL_FROM: from } = process.env;
  return key && from ? { key, from } : null;
}

/** Si hay cómo mandar un email: en producción hace falta Resend; fuera de producción va a la consola. */
export function canSendEmail() {
  return resendConfig() !== null || process.env.NODE_ENV !== "production";
}

/** `idempotencyKey`: si se repite un envío con la misma clave, Resend no manda otro email (durante 24 horas). */
export async function sendEmail(email: Email, idempotencyKey?: string) {
  const resend = resendConfig();
  if (!resend) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("El envío de emails no está configurado (RESEND_API_KEY, EMAIL_FROM)");
    }
    devOutbox.push(email);
    if (process.env.NODE_ENV !== "test") console.info(`[Email a ${email.to}] ${email.subject}: ${email.text}`);
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resend.key}`,
      "Content-Type": "application/json",
      ...(idempotencyKey && { "Idempotency-Key": idempotencyKey }),
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({ from: resend.from, ...email }),
  });
  if (!res.ok) throw new Error(`Resend respondió ${res.status}`);
}
