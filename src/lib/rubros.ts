/**
 * Rubros que atiende la plataforma y las palabras que usa cada uno en pantalla (constitución 1.1 y 1.3).
 * Sumar un rubro necesita una enmienda. En el código y en la base siguen los nombres de siempre (`Barber`, `barberId`).
 * Sin dependencias: lo usan el servidor y los componentes de cliente.
 */
export const RUBROS = ["BARBERIA", "PELUQUERIA", "ESTETICA"] as const;
export type Rubro = (typeof RUBROS)[number];

/** El local va con el artículo puesto porque cambia de género; "barbero" y "profesional" llevan los mismos. */
export type Palabras = {
  rubro: string;
  esteLocal: string;
  elLocal: string;
  /** "esta barbería está suspendida" */
  suspendido: string;
  /** "para reactivarla" */
  reactivarlo: string;
  profesional: string;
  profesionales: string;
};

const PALABRAS: Record<Rubro, Palabras> = {
  BARBERIA: {
    rubro: "Barbería",
    esteLocal: "esta barbería",
    elLocal: "la barbería",
    suspendido: "suspendida",
    reactivarlo: "reactivarla",
    profesional: "barbero",
    profesionales: "barberos",
  },
  PELUQUERIA: {
    rubro: "Peluquería",
    esteLocal: "esta peluquería",
    elLocal: "la peluquería",
    suspendido: "suspendida",
    reactivarlo: "reactivarla",
    profesional: "profesional",
    profesionales: "profesionales",
  },
  ESTETICA: {
    rubro: "Centro de estética",
    esteLocal: "este centro de estética",
    elLocal: "el centro de estética",
    suspendido: "suspendido",
    reactivarlo: "reactivarlo",
    profesional: "profesional",
    profesionales: "profesionales",
  },
};

/** Palabras de un local. `rubro` es el de la base (`Tenant.rubro`), que solo guarda los de RUBROS. */
export function palabras(rubro: string): Palabras {
  return PALABRAS[rubro as Rubro];
}

/** Para empezar una frase: "esta barbería" → "Esta barbería". */
export function mayuscula(texto: string) {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
