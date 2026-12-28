import { formatPrice } from "@/lib/format";

// Datos inventados: los ejemplos no leen la base, así se ven igual aunque no haya ningún local cargado.
const LOCAL = "Estudio Ejemplo";
const SERVICIOS = [
  { nombre: "Corte", min: 30, precio: 15000 },
  { nombre: "Color", min: 90, precio: 42000 },
  { nombre: "Peinado", min: 45, precio: 20000 },
];
const DIAS = [
  { dia: "mié", numero: 13 },
  { dia: "jue", numero: 14 },
  { dia: "vie", numero: 15 },
  { dia: "sáb", numero: 16 },
];
const ELEGIDO = { dia: 14, hora: "10:30" };
const HORARIOS = [
  { hora: "09:00", libre: false },
  { hora: "09:30", libre: true },
  { hora: "10:00", libre: false },
  { hora: "10:30", libre: true },
  { hora: "11:00", libre: true },
  { hora: "11:30", libre: true },
  { hora: "16:00", libre: false },
  { hora: "16:30", libre: true },
  { hora: "17:00", libre: true },
];
const AGENDA = [
  { hora: "09:00", cliente: "Carla", detalle: "Color · con Sofi", confirmado: true },
  { hora: "10:00", cliente: "Martín", detalle: "Corte · con Leo", confirmado: true },
  { hora: "10:30", cliente: "Julia", detalle: "Corte · con Sofi", confirmado: false },
];

/** Una pantalla de muestra. Para los lectores de pantalla es una imagen: lo de adentro no se puede tocar. */
function Ejemplo({ pie, descripcion, children }: { pie: string; descripcion: string; children: React.ReactNode }) {
  return (
    <figure className="flex w-64 shrink-0 snap-start flex-col gap-3 sm:w-auto">
      <div
        role="img"
        aria-label={`Ejemplo: ${descripcion}`}
        className="flex-1 space-y-3 rounded-2xl border border-line bg-surface p-4 text-sm select-none"
      >
        {children}
      </div>
      <figcaption className="text-sm text-muted sm:min-h-10">{pie}</figcaption>
    </figure>
  );
}

/** Los tres ejemplos de la portada: la página del local, la reserva y la agenda. En el celular se deslizan. */
export function ShopPreviews() {
  return (
    <div
      role="region"
      aria-labelledby="asi-se-ve"
      tabIndex={0}
      className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto overscroll-x-contain px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0"
    >
      <Ejemplo
        pie="Tu página, con tus servicios y precios"
        descripcion="la página de un local, con sus servicios, cuánto duran y cuánto salen."
      >
        <p className="font-display text-lg uppercase">{LOCAL}</p>
        <p className="rounded-lg bg-brass py-2 text-center font-semibold text-black">Reservar turno</p>
        <ul className="space-y-2">
          {SERVICIOS.map((s) => (
            <li key={s.nombre} className="flex items-start justify-between gap-2 rounded-lg border border-line p-2.5">
              <span>
                <span className="block font-medium">{s.nombre}</span>
                <span className="text-xs text-muted">{s.min} min</span>
              </span>
              <span className="font-semibold whitespace-nowrap text-brass">{formatPrice(s.precio)}</span>
            </li>
          ))}
        </ul>
      </Ejemplo>

      <Ejemplo
        pie="Tus clientes eligen día y horario"
        descripcion="la reserva de un corte, con el jueves 14 a las 10:30 elegido y los horarios ocupados tachados."
      >
        <p className="font-semibold">Elegí el día</p>
        <ul className="grid grid-cols-4 gap-1.5 text-center">
          {DIAS.map((d) => (
            <li
              key={d.numero}
              className={`rounded-lg border py-1.5 ${
                d.numero === ELEGIDO.dia ? "border-brass bg-brass text-black" : "border-line"
              }`}
            >
              <span className={`block text-xs ${d.numero === ELEGIDO.dia ? "" : "text-muted"}`}>{d.dia}</span>
              <span className="font-semibold tabular-nums">{d.numero}</span>
            </li>
          ))}
        </ul>
        <p className="font-semibold">Elegí el horario</p>
        <ul className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
          {HORARIOS.map((h) => (
            <li
              key={h.hora}
              className={`rounded-lg border py-2 ${
                !h.libre
                  ? "border-transparent bg-surface-2 text-muted/50 line-through"
                  : h.hora === ELEGIDO.hora
                    ? "border-brass bg-brass font-semibold text-black"
                    : "border-line"
              }`}
            >
              {h.hora}
            </li>
          ))}
        </ul>
      </Ejemplo>

      <Ejemplo
        pie="Vos ves la agenda de cada profesional"
        descripcion="la agenda de un jueves, con tres turnos de dos profesionales: dos confirmados y uno por confirmar."
      >
        <p className="font-semibold">Jueves 14</p>
        <ul className="space-y-2">
          {AGENDA.map((t) => (
            <li key={t.hora} className="flex gap-2.5 rounded-lg bg-surface-2 p-2.5">
              <span className="font-display tabular-nums">{t.hora}</span>
              <span>
                <span className="block font-medium">{t.cliente}</span>
                <span className="block text-xs text-muted">{t.detalle}</span>
                <span className={`block text-xs ${t.confirmado ? "text-ok" : "text-warn"}`}>
                  {t.confirmado ? "Confirmado" : "Por confirmar"}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </Ejemplo>
    </div>
  );
}
