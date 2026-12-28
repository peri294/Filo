import Link from "next/link";
import {
  BarChart3,
  BellRing,
  CalendarCheck,
  CalendarDays,
  LayoutDashboard,
  ListChecks,
  MessageCircle,
  PencilLine,
} from "lucide-react";
import { ShopPreviews } from "@/components/shop-previews";
import { BRAND_NAME } from "@/lib/brand";
import { contactLink } from "@/lib/contact";
import { pageMetadata } from "../seo";

const DESCRIPCION =
  "Turnos online para barberías, peluquerías y centros de estética. Tus clientes reservan solos y vos ves todo en una agenda.";

export const metadata = pageMetadata({ title: "Turnos online para tu local", description: DESCRIPCION });

/** Solo lo que ya funciona (spec 008, CA-5). */
const FUNCIONES = [
  {
    icon: CalendarCheck,
    nombre: "Reservas",
    texto: "Tus clientes ven los horarios libres y reservan a cualquier hora, sin escribirte para preguntar.",
  },
  {
    icon: CalendarDays,
    nombre: "Agenda",
    texto: "Cada profesional tiene su agenda y sus horarios, también con corte al mediodía.",
  },
  {
    icon: PencilLine,
    nombre: "Turnos a mano",
    texto: "Si alguien te llama o pasa por el local, anotás el turno vos y ese horario deja de ofrecerse.",
  },
  {
    icon: MessageCircle,
    nombre: "Confirmación",
    texto: "El pedido te llega por WhatsApp y vos decidís si lo confirmás.",
  },
  {
    icon: BellRing,
    nombre: "Recordatorios",
    texto: "A quien reserva online le llega un email para recordarle el turno.",
  },
  {
    icon: BarChart3,
    nombre: "Métricas",
    texto: "Ves cuántos turnos tuviste, qué servicios se piden más y cuántos faltaron.",
  },
];

const PASOS = [
  "Nos escribís y creamos la página de tu local.",
  "Cargás tus servicios, profesionales y horarios.",
  "Compartís tu link y empezás a recibir turnos.",
];

function ContactButton({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="btn-whatsapp w-full sm:w-auto">
      <MessageCircle className="size-5" aria-hidden /> Escribinos por WhatsApp
    </a>
  );
}

/** Portada de la plataforma, para quien tiene un local y todavía no la usa. */
export default function Home() {
  const contact = contactLink();
  return (
    <div className="space-y-14 pb-6">
      <section className="pt-6 text-center">
        <p className="text-sm tracking-[0.3em] text-brass uppercase">Turnos online</p>
        <h1 className="mx-auto mt-2 max-w-xl font-display text-4xl leading-tight text-balance uppercase sm:text-6xl sm:leading-tight">
          Los turnos de tu local, desde un solo link
        </h1>
        <p className="mx-auto mt-4 mb-6 max-w-md text-muted">{DESCRIPCION}</p>
        {contact && <ContactButton href={contact} />}
      </section>

      <section>
        <h2 id="asi-se-ve" className="font-display text-2xl uppercase">
          Así se ve
        </h2>
        <p className="mt-1 mb-4 text-sm text-muted">Ejemplo con datos inventados</p>
        <ShopPreviews />
      </section>

      <section>
        <h2 className="mb-5 font-display text-2xl uppercase">Todo lo que necesitás para dar turnos</h2>
        <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {FUNCIONES.map(({ icon: Icon, nombre, texto }) => (
            <div key={nombre}>
              <dt className="flex items-center gap-2 font-semibold">
                <Icon className="size-5 shrink-0 text-brass" aria-hidden /> {nombre}
              </dt>
              <dd className="mt-1 text-sm text-muted">{texto}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="card space-y-5 sm:p-8">
        <h2 className="font-display text-2xl uppercase">Cómo se empieza</h2>
        <ol className="space-y-4">
          {PASOS.map((paso, i) => (
            <li key={paso} className="flex items-baseline gap-3">
              <span className="font-display text-xl text-brass tabular-nums" aria-hidden>
                {i + 1}
              </span>
              {paso}
            </li>
          ))}
        </ol>
        {contact && <ContactButton href={contact} />}
      </section>

      <section className="space-y-3 border-t border-line pt-8">
        <h2 className="font-semibold">¿Ya usás {BRAND_NAME}?</h2>
        <p className="text-sm text-muted">Para reservar, entrá al link de tu local.</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href="/cuenta" className="btn-ghost">
            <ListChecks className="size-5" aria-hidden /> Ver mis turnos
          </Link>
          <Link href="/panel" className="btn-ghost">
            <LayoutDashboard className="size-5" aria-hidden /> Entrar al panel
          </Link>
        </div>
      </section>
    </div>
  );
}
