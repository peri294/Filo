import { z } from "zod";
import { requestStaffEmail } from "@/lib/auth";
import { clientIp, handleStaff } from "@/lib/http";

const schema = z.object({
  email: z.string().min(1, "Ingresá tu email").max(300),
  password: z.string().min(1, "Ingresá tu contraseña actual").max(200),
});

/** El personal pide el código para cargar o cambiar su email (siempre responde igual, esté o no en uso). */
export async function POST(request: Request) {
  return handleStaff(request, ["SUPERADMIN", "ADMIN", "BARBER"], async (user) => {
    const { email, password } = schema.parse(await request.json());
    await requestStaffEmail(user, email, password, clientIp(request));
  });
}
