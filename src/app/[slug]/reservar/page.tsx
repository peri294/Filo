import { notFound } from "next/navigation";
import { getCurrentClient } from "@/lib/auth";
import { bookingOptions, restoreSelection } from "@/lib/booking";
import { mayuscula, palabras } from "@/lib/rubros";
import { findTenantBySlug } from "@/lib/tenant";
import { formatLongDate, formatShortDay, zonedInstant } from "@/lib/time";
import { BookingWizard } from "@/components/booking-wizard";
import { pageMetadata } from "../../seo";

export async function generateMetadata({ params }: PageProps<"/[slug]/reservar">) {
  const tenant = await findTenantBySlug((await params).slug);
  if (!tenant) return {};
  return pageMetadata({
    title: "Reservar turno",
    siteName: tenant.name,
    description: `Elegí servicio, ${palabras(tenant.rubro).profesional}, día y horario en ${tenant.name}.`,
  });
}

export default async function ReservarPage({ params, searchParams }: PageProps<"/[slug]/reservar">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const tenant = await findTenantBySlug(slug);
  if (!tenant) notFound();
  if (!tenant.active) return null; // el layout avisa que está suspendido

  // Los horarios se ven sin cuenta: se pide recién en el último paso.
  const [client, options] = await Promise.all([getCurrentClient(), bookingOptions(tenant)]);
  const { services, barbers } = options;
  const { selection, slots, lost } = await restoreSelection(tenant, query, options);
  const dates = options.dates.map((key) => ({
    key,
    label: formatShortDay(key),
    longLabel: formatLongDate(zonedInstant(key, "12:00")),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl uppercase">Reservar turno</h1>
        <p className="mt-1 text-sm text-muted">
          {client
            ? `Hola, ${client.name.split(" ")[0]}. Son unos pasos cortos.`
            : "Mirá los horarios y elegí el tuyo. La cuenta te la pedimos al final."}
        </p>
      </div>
      {barbers.length === 0 || services.length === 0 ? (
        <p className="card text-sm text-muted">
          {mayuscula(palabras(tenant.rubro).esteLocal)} todavía no tiene turnos disponibles para reservar.
        </p>
      ) : (
        <BookingWizard
          slug={tenant.slug}
          services={services.map(({ id, name, price, durationMin }) => ({ id, name, price, durationMin }))}
          barbers={barbers.map(({ id, name }) => ({ id, name }))}
          dates={dates}
          initial={selection}
          initialSlots={slots}
          lost={lost}
          lostTime={lost === "horario" ? String(query.hora) : null}
          client={client && { name: client.name, phone: `+${client.phone}` }}
        />
      )}
    </div>
  );
}
