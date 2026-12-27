"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MailCheck } from "lucide-react";
import { CodeField, EmailField, FormError, PasswordField, post } from "@/components/auth-forms";

/** El email del personal (recuperar la clave y, en locales, avisos si un cliente cancela). */
export function StaffEmail({ current, forLocal = true }: { current: string | null; forLocal?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setOpen(false);
    setSent(false);
    setEmail("");
    setPassword("");
    setOtp("");
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const err = sent
      ? await post("/api/panel/email/confirmar", { email, code: otp })
      : await post("/api/panel/email", { email, password });
    setBusy(false);
    if (err) return setError(err);
    if (!sent) return setSent(true);
    close();
    router.refresh();
  }

  return (
    <section className={`card space-y-4 ${current ? "" : "border-warn/40"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 text-sm">
          <h2 className="font-semibold">Tu email</h2>
          <p className="break-words text-muted">
            {current
              ? forLocal
                ? `Usamos ${current} para recuperar tu contraseña y avisarte si un cliente cancela.`
                : `Si olvidás tu contraseña, te mandamos un código a ${current}.`
              : forLocal
                ? "Cargá tu email para recuperar tu contraseña y enterarte cuando un cliente cancela."
                : "Cargá tu email para poder recuperar tu contraseña."}
          </p>
        </div>
        {!open && (
          <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={() => setOpen(true)}>
            {current ? "Cambiar email" : "Cargar email"}
          </button>
        )}
      </div>
      {open && (
        <form onSubmit={submit} className="space-y-4">
          <EmailField value={email} onChange={setEmail} disabled={sent} />
          {sent ? (
            <>
              <p role="status" className="text-sm text-muted">
                Si el email es correcto, te llega un código de 6 números. Si no lo ves, mirá en spam.
              </p>
              <CodeField value={otp} onChange={setOtp} />
            </>
          ) : (
            <PasswordField label="Tu contraseña actual" value={password} onChange={setPassword} />
          )}
          <FormError error={error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <MailCheck className="size-4" aria-hidden />
              )}
              {sent ? "Confirmar email" : "Enviarme el código"}
            </button>
            <button type="button" className="btn-ghost" onClick={close} disabled={busy}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
