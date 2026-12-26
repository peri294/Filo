import { z } from "zod";
import { createShopAppointment } from "@/lib/booking";
import { handleStaff, staffTenant } from "@/lib/http";

const schema = z.object({
  serviceId: z.number({ error: "Elegí el servicio" }).int("Elegí el servicio").positive("Elegí el servicio"),
  barberId: z.string().min(1).max(40),
  date: z.string(),
  time: z.string({ error: "Elegí un horario" }),
  name: z.string().max(200),
  phone: z.string().max(30, "Ingresá un celular válido con código de área, o dejalo vacío").optional(),
});

/** El personal carga un turno para alguien sin cuenta. */
export async function POST(request: Request) {
  return handleStaff(request, ["ADMIN", "BARBER"], async (user) =>
    createShopAppointment(user, staffTenant(user), schema.parse(await request.json())),
  );
}
