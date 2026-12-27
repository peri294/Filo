"use client";

import { CopyCheck } from "lucide-react";
import { parseWeeklyHours, WEEK } from "@/lib/schedule";
import { minutesOf } from "@/lib/time";

type RangeRow = { from: string; to: string };
/** `second` es la franja de después del corte. */
export type DayRow = RangeRow & { open: boolean; second: RangeRow | null };
export type WeekRows = Record<number, DayRow>;

/** Filas editables a partir del JSON guardado (los días que no figuran, cerrados). */
export function weekRowsFrom(weeklyHours: string | null, fallback = { open: "09:00", close: "20:00" }): WeekRows {
  const hours = weeklyHours ? parseWeeklyHours(weeklyHours) : {};
  const example = Object.values(hours)[0] ?? [fallback];
  return Object.fromEntries(
    WEEK.map((d) => {
      const [first, second] = hours[d.value] ?? example;
      return [
        d.value,
        {
          open: !!hours[d.value],
          from: first.open,
          to: first.close,
          second: second ? { from: second.open, to: second.close } : null,
        },
      ];
    }),
  );
}

/** Lo que espera la API: solo los días abiertos, con una entrada por franja. */
export function weekRowsPayload(rows: WeekRows) {
  return WEEK.filter((d) => rows[d.value].open).flatMap((d) => {
    const { from, to, second } = rows[d.value];
    return [{ from, to }, ...(second ? [second] : [])].map((r) => ({ weekday: d.value, open: r.from, close: r.to }));
  });
}

const BREAK = { from: "13:00", to: "16:00" };

/** Parte el día en dos. Propone el corte más común si entra en el horario y en la grilla; si no, deja las horas vacías. */
export function addBreak(day: DayRow, unit: number): DayRow {
  const fits =
    minutesOf(day.from) < minutesOf(BREAK.from) &&
    minutesOf(day.to) > minutesOf(BREAK.to) &&
    [BREAK.from, BREAK.to].every((t) => minutesOf(t) % unit === 0);
  return { ...day, to: fits ? BREAK.from : "", second: { from: fits ? BREAK.to : "", to: day.to } };
}

/** Vuelve a una sola franja, hasta el último cierre. */
export function removeBreak(day: DayRow): DayRow {
  return { ...day, to: day.second?.to ?? day.to, second: null };
}

/** Copia el horario de un día, con su corte, a los demás días abiertos. */
export function copyToOpenDays(rows: WeekRows, day: number): WeekRows {
  const { from, to, second } = rows[day];
  return Object.fromEntries(Object.entries(rows).map(([k, d]) => [k, d.open ? { ...d, from, to, second } : d]));
}

/**
 * En el celular, los dos campos comparten renglón solo si la hora entra completa ("09:00 a. m."). Con pantalla táctil
 * no hace falta el ícono del reloj: tocar el campo ya abre el selector.
 */
const timeInput =
  "input min-w-32 flex-1 px-2 py-2 sm:min-w-0 sm:px-3 pointer-coarse:min-w-24 pointer-coarse:[&::-webkit-calendar-picker-indicator]:hidden";

/** Desde y hasta de una franja. */
function RangeInputs({
  id,
  label,
  unit,
  value,
  onChange,
}: {
  id: string;
  label: string;
  unit: number;
  value: RangeRow;
  onChange: (patch: Partial<RangeRow>) => void;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 sm:flex-nowrap">
      <input
        id={`${id}-from`}
        type="time"
        className={timeInput}
        step={unit * 60}
        value={value.from}
        onChange={(e) => onChange({ from: e.target.value })}
        aria-label={`${label}: desde`}
        required
      />
      <span className="text-sm text-muted">a</span>
      <input
        id={`${id}-to`}
        type="time"
        className={timeInput}
        step={unit * 60}
        value={value.to}
        onChange={(e) => onChange({ to: e.target.value })}
        aria-label={`${label}: hasta`}
        required
      />
    </div>
  );
}

/** Una fila por día: abierto o cerrado, apertura y cierre, el corte si lo hay, y copiar el horario a los demás días. */
export function WeekHoursFields({
  value,
  onChange,
  unit,
  legend,
  idPrefix,
}: {
  value: WeekRows;
  onChange: (rows: WeekRows) => void;
  unit: number;
  legend: string;
  idPrefix: string;
}) {
  const update = (day: number, patch: Partial<DayRow>) => onChange({ ...value, [day]: { ...value[day], ...patch } });

  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="label">{legend}</legend>
      {WEEK.map((d) => {
        const day = value[d.value];
        return (
          <div
            key={d.value}
            className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2 ${day.open ? "border-brass/60" : "border-line"}`}
          >
            <label className="flex w-28 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-[var(--color-brass)]"
                checked={day.open}
                onChange={(e) => update(d.value, { open: e.target.checked })}
              />
              <span className={day.open ? "text-ink" : "text-muted"}>{d.label}</span>
            </label>
            {day.open ? (
              <>
                {/* En el celular las horas van en su propio renglón y el botón de copiar queda al lado del día. */}
                <div className="order-last min-w-0 basis-full space-y-2 sm:order-none sm:flex-1">
                  <RangeInputs
                    id={`${idPrefix}-${d.value}`}
                    label={d.label}
                    unit={unit}
                    value={day}
                    onChange={(patch) => update(d.value, patch)}
                  />
                  {day.second && (
                    <RangeInputs
                      id={`${idPrefix}-${d.value}-2`}
                      label={`${d.label}, después del corte`}
                      unit={unit}
                      value={day.second}
                      onChange={(patch) => update(d.value, { second: { ...day.second!, ...patch } })}
                    />
                  )}
                  <button
                    type="button"
                    className="py-1 text-sm text-muted underline underline-offset-2 hover:text-ink"
                    onClick={() => update(d.value, day.second ? removeBreak(day) : addBreak(day, unit))}
                  >
                    {day.second ? "Quitar corte" : "Agregar corte"}
                    <span className="sr-only"> del {d.label.toLowerCase()}</span>
                  </button>
                </div>
                <button
                  type="button"
                  className="btn-ghost ml-auto shrink-0 px-2.5 py-2 sm:ml-0"
                  onClick={() => onChange(copyToOpenDays(value, d.value))}
                  title="Copiar este horario a los demás días marcados"
                  aria-label={`Copiar el horario del ${d.label.toLowerCase()} a los demás días marcados`}
                >
                  <CopyCheck className="size-4" aria-hidden />
                </button>
              </>
            ) : (
              <span className="text-sm text-muted">No</span>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}
