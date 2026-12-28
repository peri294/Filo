import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("notFound");
  },
}));

import Home, { metadata } from "@/app/(sistema)/page";
import LocalPage, { generateMetadata } from "@/app/[slug]/page";
import { contactLink } from "@/lib/contact";
import { prisma } from "@/lib/db";
import { makeShop, resetDb } from "./fixtures";
import { textosConRubroFijo } from "./textos-fijos";

const MENSAJE = "Hola, tengo un local y quiero saber más sobre Filo.";
const NUMERO = "11 2345 6789";

/** El texto que se lee, sin etiquetas. */
const texto = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const portada = () => renderToStaticMarkup(Home());

beforeEach(() => {
  vi.stubEnv("CONTACT_WHATSAPP", NUMERO);
});
afterEach(() => {
  vi.unstubAllEnvs();
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("contacto", () => {
  it("[008-CA-7] el botón abre WhatsApp con el número configurado y un mensaje ya escrito", () => {
    const url = new URL(contactLink() ?? "about:blank");
    expect(url.origin + url.pathname).toBe("https://wa.me/5491123456789");
    expect(url.searchParams.get("text")).toBe(MENSAJE);
    const botones = portada().match(/<a [^>]*href="https:\/\/wa\.me\/5491123456789\?[^>]*>.*?<\/a>/g) ?? [];
    expect(botones.map(texto)).toEqual(["Escribinos por WhatsApp", "Escribinos por WhatsApp"]);
  });

  it.each(["11 2345 6789", "+54 9 11 2345-6789", "011 15 2345 6789", "5491123456789"])(
    "[008-CA-8] acepta el número escrito como %s",
    (numero) => {
      vi.stubEnv("CONTACT_WHATSAPP", numero);
      expect(contactLink()).toContain("https://wa.me/5491123456789?text=");
    },
  );

  it.each([undefined, "", "   ", "1234", "no es un número"])(
    "[008-CA-9] con el contacto en %j la portada anda sin botón ni link roto",
    (numero) => {
      vi.stubEnv("CONTACT_WHATSAPP", numero);
      expect(contactLink()).toBeNull();
      const html = portada();
      expect(html).not.toMatch(/wa\.me|Escribinos/);
      expect(texto(html)).toContain("Los turnos de tu local");
    },
  );

  it("[008-CA-10] sin contacto cargado no usa el celular del superadmin", () => {
    vi.stubEnv("CONTACT_WHATSAPP", undefined);
    vi.stubEnv("SUPERADMIN_PHONE", "11 9876 5432");
    expect(contactLink()).toBeNull();
    expect(portada()).not.toMatch(/9876/);
  });
});

describe("portada", () => {
  it("[008-CA-1] el título le habla a quien tiene un local y el texto nombra los tres rubros", () => {
    const html = portada();
    const titulos = html.match(/<h1[^>]*>.*?<\/h1>/g) ?? [];
    expect(titulos.map(texto)).toEqual(["Los turnos de tu local, desde un solo link"]);
    expect(texto(html)).toContain("barberías, peluquerías y centros de estética");
  });

  it("[008-CA-2] habla de local y profesional, sin nombrar un solo rubro", () => {
    expect(texto(portada())).toMatch(/profesional/);
    expect(textosConRubroFijo("src/app/(sistema)/page.tsx", "src/components/shop-previews.tsx")).toEqual([]);
  });

  it("[008-CA-3] muestra la página del local, la elección del horario y la agenda", () => {
    const html = portada();
    const pies = html.match(/<figcaption[^>]*>.*?<\/figcaption>/g) ?? [];
    expect(pies.map(texto)).toEqual([
      "Tu página, con tus servicios y precios",
      "Tus clientes eligen día y horario",
      "Vos ves la agenda de cada profesional",
    ]);
    // Cada ejemplo se anuncia como una imagen con su descripción.
    expect(html.match(/role="img" aria-label="Ejemplo[^"]+"/g)).toHaveLength(3);
  });

  it("[008-CA-4] los ejemplos avisan que son inventados y no dependen de los locales cargados", async () => {
    await resetDb();
    const sinLocales = portada();
    expect(texto(sinLocales)).toContain("Ejemplo con datos inventados");
    const { tenant } = await makeShop("prueba-filo");
    const conLocal = portada();
    expect(conLocal).toBe(sinLocales);
    expect(conLocal).not.toContain(tenant.name);
  });

  it("[008-CA-5] promete solo funciones ya publicadas", () => {
    const lista = portada().match(/<dl[^>]*>.*?<\/dl>/)?.[0] ?? "";
    expect((lista.match(/<dt[^>]*>.*?<\/dt>/g) ?? []).map(texto)).toEqual([
      "Reservas",
      "Agenda",
      "Turnos a mano",
      "Confirmación",
      "Recordatorios",
      "Métricas",
    ]);
    expect(texto(lista)).toMatch(/corte al mediodía/);
    expect(texto(lista)).toMatch(/WhatsApp/);
    expect(texto(lista)).toMatch(/email/);
    expect(texto(portada())).not.toMatch(/Mercado Pago|tarjeta|SMS|app store/i);
  });

  it("[008-CA-6] no muestra testimonios, cantidad de locales ni el precio de Filo", () => {
    const sinEjemplos = texto(portada().replace(/<figure.*<\/figure>/g, ""));
    expect(sinEjemplos).toContain("Cómo se empieza");
    expect(sinEjemplos).not.toMatch(/\$|gratis|por mes|testimonio|\d+ (locales|clientes)|confían/i);
  });

  it("[008-CA-11] mantiene las entradas de quienes ya usan Filo", () => {
    const html = portada();
    expect(texto(html)).toContain("¿Ya usás Filo?");
    expect(texto(html)).toContain("Para reservar, entrá al link de tu local.");
    expect(html).toMatch(/<a [^>]*href="\/cuenta"/);
    expect(html).toMatch(/<a [^>]*href="\/panel"/);
  });
});

describe("al compartir el link", () => {
  it("[008-CA-13] el título y la descripción le hablan a quien tiene un local", () => {
    const titulo = "Turnos online para tu local · Filo";
    expect(metadata.title).toEqual({ absolute: titulo });
    expect(metadata.openGraph?.title).toBe(titulo);
    expect(metadata.twitter?.title).toBe(titulo);
    for (const d of [metadata.description, metadata.openGraph?.description, metadata.twitter?.description]) {
      expect(d).toContain("Tus clientes reservan solos y vos ves todo en una agenda.");
    }
  });

  it("[008-CA-12] [008-CA-13] la página de cada local y su link no cambian", async () => {
    await resetDb();
    await makeShop("uno");
    const props = { params: Promise.resolve({ slug: "uno" }), searchParams: Promise.resolve({}) };
    const meta = await generateMetadata(props);
    expect(meta.title).toEqual({ absolute: "Barbería uno · Turnos online" });
    const html = renderToStaticMarkup(await LocalPage(props));
    expect(html).toContain("Reservar turno");
    expect(html).not.toMatch(/wa\.me|Escribinos|inventados/);
  });
});
