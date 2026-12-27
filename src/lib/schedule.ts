import { minutesOf, weekdayOf } from "@/lib/time";

/** Una franja de atención. */
export type HoursRange = { open: string; close: string };
/** Franjas de un día, en orden y sin pisarse: una, o dos si hay corte. Sin franjas, está cerrado. */
export type DayHours = HoursRange[];
/** Clave: día de la semana (0 = domingo ... 6 = sábado). Un día que no figura está cerrado. */
export type WeeklyHours = Partial<Record<number, DayHours>>;

/** Lunes primero, como se muestra en pantalla. */
export const WEEK = [
  { value: 1, label: "Lunes" },
  { value: 2, label: "Martes" },
  { value: 3, label: "Miércoles" },
  { value: 4, label: "Jueves" },
  { value: 5, label: "Viernes" },
  { value: 6, label: "Sábado" },
  { value: 0, label: "Domingo" },
];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Lee el JSON de weeklyHours: {"1": ["09:00", "20:00"], "2": ["09:00", "13:00", "16:00", "20:00"], ...}. */
export function parseWeeklyHours(raw: string): WeeklyHours {
  const out: WeeklyHours = {};
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return out;
  }
  if (!data || typeof data !== "object") return out;
  for (const [day, times] of Object.entries(data as Record<string, unknown>)) {
    const weekday = Number(day);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6 || !Array.isArray(times)) continue;
    const ranges: DayHours = [];
    for (let i = 0; i < times.length; i += 2) {
      const [open, close] = times.slice(i, i + 2);
      if (typeof open === "string" && typeof close === "string" && TIME.test(open) && TIME.test(close)) {
        if (minutesOf(close) > minutesOf(open)) ranges.push({ open, close });
      }
    }
    if (ranges.length > 0) out[weekday] = ranges;
  }
  return out;
}

export function serializeWeeklyHours(hours: WeeklyHours) {
  const out: Record<string, string[]> = {};
  for (let d = 0; d <= 6; d++) {
    const ranges = hours[d];
    if (ranges) out[d] = ranges.flatMap((r) => [r.open, r.close]);
  }
  return JSON.stringify(out);
}

/** Franjas de una fecha "YYYY-MM-DD" (ninguna si ese día está cerrado). */
export function hoursFor(weeklyHours: string, dateKey: string): DayHours {
  return parseWeeklyHours(weeklyHours)[weekdayOf(dateKey)] ?? [];
}

/** Lo que tienen en común dos horarios del mismo día: el horario de un profesional recortado al del local. */
export function commonHours(a: DayHours, b: DayHours): DayHours {
  return a.flatMap((x) =>
    b
      .map((y) => ({
        open: minutesOf(x.open) > minutesOf(y.open) ? x.open : y.open,
        close: minutesOf(x.close) < minutesOf(y.close) ? x.close : y.close,
      }))
      .filter((r) => minutesOf(r.close) > minutesOf(r.open)),
  );
}

/** "09:00 a 13:00 y 16:00 a 20:00" */
export function describeDay(ranges: DayHours) {
  return ranges.map((r) => `${r.open} a ${r.close}`).join(" y ");
}

/** Horas en las que puede empezar y terminar un bloqueo: las de la grilla dentro de cada franja. */
export function gridTimes(ranges: DayHours, unit: number) {
  const starts: string[] = [];
  const ends: string[] = [];
  const time = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  for (const { open, close } of ranges) {
    for (let m = minutesOf(open); m + unit <= minutesOf(close); m += unit) {
      starts.push(time(m));
      ends.push(time(m + unit));
    }
  }
  return { starts, ends };
}

/** "Lunes a Viernes 09:00 a 20:00 · Sábado 10:00 a 14:00" (agrupa días seguidos con el mismo horario). */
export function describeWeek(weeklyHours: string) {
  const hours = parseWeeklyHours(weeklyHours);
  const groups: { from: string; to: string; range: string }[] = [];
  let previousOpen = false;
  for (const day of WEEK) {
    const ranges = hours[day.value];
    if (!ranges) {
      previousOpen = false;
      continue;
    }
    const range = describeDay(ranges);
    const last = groups.at(-1);
    if (previousOpen && last?.range === range) last.to = day.label;
    else groups.push({ from: day.label, to: day.label, range });
    previousOpen = true;
  }
  return groups.map((g) => {
    const days = g.from === g.to ? g.from : `${g.from} a ${g.to}`;
    return `${days} ${g.range}`;
  });
}
