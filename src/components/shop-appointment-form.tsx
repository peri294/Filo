"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, CheckCircle2, Loader2 } from "lucide-react";
import { request } from "@/components/admin-controls";
import { formatPrice } from "@/lib/format";
import { mayuscula, palabras } from "@/lib/rubros";

type Slot = { time: string; available: boolean };

/** Cargar un turno del día que se está mirando, para alguien que llamó, escribió o pasó por el local. */
export function ShopAppointmentForm({
  date,
  services,
  barbers,
  initialBarberId,
  rubro,
}: {
  date: string;
  services: { id: number; name: string; price: number }[];
  barbers: { id: string; name: string }[];
  initialBarberId?: string;
  rubro: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [serviceId, setServiceId] = useState(services[0].id);
  const [barberId, setBarberId] = useState(barbers.find((b) => b.id === initialBarberId)?.id ?? barbers[0].id);
  const [times, setTimes] = useState<string[] | null>(null); // null = buscando
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const requestId = useRef(0);

  async function loadTimes(nextServiceId: number, nextBarberId: string) {
    const id = ++requestId.current;
    setTime("");
    setTimes(null);
    const params = new URLSearchParams({ date, serviceId: String(nextServiceId), barberId: nextBarberId });
    let slots: Slot[] = [];
    let failure: string | null = null;
    try {
      const res = await fetch(`/api/panel/horarios?${params}`);
      const data = await res.json();
      if (res.ok) slots = data.slots;
      else failure = data.error;
    } catch {
      failure = "No pudimos cargar los horarios. Revisá tu conexión y probá de nuevo.";
    }
    if (id !== requestId.current) return; // llegó una respuesta vieja
    setTimes(slots.filter((s) => s.available).map((s) => s.time));
    if (failure) setError(failure);
  }

  function start() {
    setOpen(true);
    setDone(null);
    setError(null);
    loadTimes(serviceId, barberId);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const err = await request("/api/panel/turnos", "POST", {
      serviceId,
      barberId,
      date,
      time,
      name,
      phone: phone || undefined,
    }).catch(() => "No pudimos conectarnos. Revisá tu conexión y probá de nuevo.");
    setBusy(false);
    if (err) {
      setError(err);
      loadTimes(serviceId, barberId); // por si el horario se ocupó mientras tanto
      return;
    }
    setDone(`Turno de ${name.trim()} cargado a las ${time}.`);
    setName("");
    setPhone("");
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <div className="space-y-3">
        <button type="button" className="btn-primary w-full sm:w-auto" onClick={start}>
          <CalendarPlus className="size-4" aria-hidden /> Cargar turno
        </button>
        <p role="status" className="flex items-center gap-2 text-sm text-ok empty:hidden">
          {done && (
            <>
              <CheckCircle2 className="size-4 shrink-0" aria-hidden /> {done}
            </>
          )}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      <h2 className="font-semibold">Cargar turno</h2>
      <p className="text-sm text-muted">Para quien te llama, te escribe o pasa por el local. Queda confirmado.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="shop-service" className="label">
            Servicio
          </label>
          <select
            id="shop-service"
            className="input"
            value={serviceId}
            onChange={(e) => {
              const id = Number(e.target.value);
              setServiceId(id);
              loadTimes(id, barberId);
            }}
          >
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {formatPrice(s.price)}
              </option>
            ))}
          </select>
        </div>
        {barbers.length > 1 && (
          <div>
            <label htmlFor="shop-barber" className="label">
              {mayuscula(palabras(rubro).profesional)}
            </label>
            <select
              id="shop-barber"
              className="input"
              value={barberId}
              onChange={(e) => {
                setBarberId(e.target.value);
                loadTimes(serviceId, e.target.value);
              }}
            >
              {barbers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="shop-time" className="label">
            Horario
          </label>
          {times?.length === 0 ? (
            <p className="text-sm text-muted">No quedan horarios libres para ese servicio este día.</p>
          ) : (
            <select
              id="shop-time"
              className="input"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              disabled={!times}
              required
            >
              <option value="">{times ? "Elegí un horario" : "Buscando horarios…"}</option>
              {times?.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          )}
        </div>
        <div>
          <label htmlFor="shop-name" className="label">
            Nombre
          </label>
          <input
            id="shop-name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            autoComplete="off"
            required
          />
        </div>
        <div>
          <label htmlFor="shop-phone" className="label">
            Celular (opcional)
          </label>
          <input
            id="shop-phone"
            className="input"
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            maxLength={30}
            autoComplete="off"
            placeholder="11 2345 6789"
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary flex-1 sm:flex-none" disabled={busy || !time}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Cargar turno
        </button>
        <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
          Cerrar
        </button>
      </div>
    </form>
  );
}
