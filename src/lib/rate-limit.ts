import { prisma } from "@/lib/db";

/**
 * Suma un intento a `key` y devuelve false si ya se alcanzó el límite en la ventana actual.
 * Vive en la base (no en memoria) para que funcione con varias instancias serverless, y es una sola
 * sentencia para que los pedidos simultáneos no pasen todos juntos: leer primero y sumar después los dejaría.
 */
export async function consume(key: string, limit: number, windowMs: number) {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowMs);
  const rows = await prisma.$executeRaw`
    INSERT INTO "RateLimit" AS r ("key", "count", "resetAt") VALUES (${key}, 1, ${resetAt}::timestamp)
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN r."resetAt" <= ${now}::timestamp THEN 1 ELSE r."count" + 1 END,
      "resetAt" = CASE WHEN r."resetAt" <= ${now}::timestamp THEN EXCLUDED."resetAt" ELSE r."resetAt" END
    WHERE r."resetAt" <= ${now}::timestamp OR r."count" < ${limit}`;
  return rows > 0;
}

/** Devuelve un intento sumado con `consume` que al final no tenía que contar. */
export async function giveBack(key: string) {
  await prisma.rateLimit.updateMany({ where: { key, count: { gt: 0 } }, data: { count: { decrement: 1 } } });
}

export async function resetLimit(key: string) {
  await prisma.rateLimit.deleteMany({ where: { key } });
}

/** Borra los límites vencidos: ya no sirven y sus claves llevan celulares e IPs (constitución 5.4). Sin cron (6.3). */
export async function purgeExpiredLimits() {
  await prisma.rateLimit.deleteMany({ where: { resetAt: { lte: new Date() } } });
}
