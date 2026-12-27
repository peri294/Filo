/** Lo elegido en la reserva. Viaja en la dirección para no perderse mientras la persona crea la cuenta o ingresa. */
export type Selection = {
  serviceId: number | null;
  barberId: string; // id del barbero o ANY_BARBER
  date: string | null;
  time: string | null;
};

/** Página de reserva del local con lo elegido. Solo lleva la elección, nunca datos de la persona. */
export function reservePath(slug: string, { serviceId, barberId, date, time }: Partial<Selection>) {
  const query = new URLSearchParams();
  if (serviceId) query.set("servicio", String(serviceId));
  if (barberId) query.set("profesional", barberId);
  if (date) query.set("dia", date);
  if (time) query.set("hora", time);
  return `/${slug}/reservar${query.size > 0 ? `?${query}` : ""}`;
}

/** Registro o ingreso, para volver después a la reserva con lo elegido. */
export function accountPath(page: "registro" | "ingresar", slug: string, selection: Partial<Selection>) {
  return `/cuenta/${page}?volver=${encodeURIComponent(reservePath(slug, selection))}`;
}
