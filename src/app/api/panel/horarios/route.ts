import { z } from "zod";
import { getShopAvailability } from "@/lib/booking";
import { handleStaff, staffTenant } from "@/lib/http";

const schema = z.object({
  date: z.string(),
  serviceId: z.coerce.number({ error: "Servicio inválido" }).int("Servicio inválido").positive("Servicio inválido"),
  barberId: z.string().min(1).max(40),
});

/** Horarios en los que el personal puede cargar un turno. */
export async function GET(request: Request) {
  return handleStaff(request, ["ADMIN", "BARBER"], async (user) => {
    const { date, serviceId, barberId } = schema.parse(Object.fromEntries(new URL(request.url).searchParams));
    return getShopAvailability(user, staffTenant(user), date, serviceId, barberId);
  });
}
