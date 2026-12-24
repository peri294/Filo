import { z } from "zod";
import { updateClientPhone } from "@/lib/booking";
import { handleClient } from "@/lib/http";

const schema = z.object({ phone: z.string().min(1, "Ingresá tu celular").max(30) });

/** El cliente corrige su celular de contacto. */
export async function PUT(request: Request) {
  return handleClient(request, async (client) => {
    await updateClientPhone(client.id, schema.parse(await request.json()).phone);
  });
}
