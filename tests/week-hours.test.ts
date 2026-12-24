import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WeekHoursFields, weekRowsFrom } from "@/components/week-hours";

const html = renderToStaticMarkup(
  createElement(WeekHoursFields, {
    value: weekRowsFrom(JSON.stringify({ 1: ["09:00", "20:00"] })),
    onChange: () => {},
    unit: 30,
    legend: "Días y horarios de atención",
    idPrefix: "local",
  }),
);

/** Clases de la primera etiqueta que cumple el patrón. */
const clases = (etiqueta: RegExp) => html.match(etiqueta)?.[1].split(" ") ?? [];

describe("horarios por día en el celular", () => {
  // Un <fieldset> no baja del ancho de su contenido salvo que se le diga: a 390 px ensanchaba toda la página.
  it("el bloque de horarios se achica al ancho de la pantalla", () => {
    expect(clases(/<fieldset class="([^"]*)"/)).toContain("min-w-0");
  });

  it("las horas de un día abierto se achican con el bloque", () => {
    expect(clases(/<div class="([^"]*)"><input id="local-1-from"/)).toContain("min-w-0");
  });
});
