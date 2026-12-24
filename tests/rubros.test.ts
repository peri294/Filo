import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { rubroSchema } from "@/lib/admin-config";
import { prisma } from "@/lib/db";
import { palabras, RUBROS } from "@/lib/rubros";
import { AHORA, resetDb, setNow } from "./fixtures";

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  setNow(AHORA);
  await resetDb();
});

afterAll(async () => {
  vi.useRealTimers();
  await prisma.$disconnect();
});

describe("el rubro en la base", () => {
  it("[002-CA-3] un local cargado sin rubro queda como barbería", async () => {
    // Como los que ya existían antes de la migración: nadie les puso un rubro.
    await prisma.$executeRaw`INSERT INTO "Tenant" ("id", "slug", "name", "whatsapp") VALUES ('viejo', 'viejo', 'Viejo', '5491100000000')`;
    const [local] = await prisma.$queryRaw<{ rubro?: string }[]>`SELECT * FROM "Tenant" WHERE "id" = 'viejo'`;
    expect(local.rubro).toBe("BARBERIA");
  });
});

describe("palabras de cada rubro", () => {
  it("[002-CA-5] las palabras de peluquería y estética no nombran a la barbería", () => {
    for (const rubro of RUBROS.filter((r) => r !== "BARBERIA")) {
      for (const texto of Object.values(palabras(rubro))) expect(texto).not.toMatch(/barber/i);
    }
    expect(palabras("ESTETICA")).toMatchObject({
      rubro: "Centro de estética",
      esteLocal: "este centro de estética",
      delLocal: "del centro de estética",
      profesional: "profesional",
    });
    expect(palabras("PELUQUERIA")).toMatchObject({ rubro: "Peluquería", esteLocal: "esta peluquería" });
  });

  it("[002-CA-6] las palabras de una barbería son las de siempre", () => {
    expect(palabras("BARBERIA")).toEqual({
      rubro: "Barbería",
      esteLocal: "esta barbería",
      elLocal: "la barbería",
      delLocal: "de la barbería",
      profesional: "barbero",
      profesionales: "barberos",
    });
  });

  it("[002-CA-2] solo valen los tres rubros", () => {
    for (const rubro of RUBROS) expect(rubroSchema.parse(rubro)).toBe(rubro);
    for (const malo of [undefined, "", "VETERINARIA", "barberia", 1]) {
      expect(rubroSchema.safeParse(malo).error?.issues[0].message).toBe("Elegí el rubro del local");
    }
  });
});
