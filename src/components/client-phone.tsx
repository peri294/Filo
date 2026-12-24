"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { request } from "@/components/admin-controls";
import { FormError, PhoneField } from "@/components/auth-forms";

/** El celular de contacto del cliente, con la opción de corregirlo. */
export function ClientPhone({ current }: { current: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setOpen(false);
    setPhone("");
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const err = await request("/api/cuenta/celular", "PUT", { phone });
    setBusy(false);
    if (err) return setError(err);
    close();
    router.refresh();
  }

  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm">
          <h2 className="font-semibold">Tu celular</h2>
          <p className="text-muted">+{current}</p>
        </div>
        {!open && (
          <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={() => setOpen(true)}>
            Cambiar celular
          </button>
        )}
      </div>
      {open && (
        <form onSubmit={submit} className="space-y-4">
          <PhoneField
            value={phone}
            onChange={setPhone}
            hint="Lo ven los locales donde tenés turno. Con código de área, sin 0 ni 15."
          />
          <FormError error={error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Guardar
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
