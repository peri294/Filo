import { z } from "zod";
import { confirmStaffEmail } from "@/lib/auth";
import { handleStaff } from "@/lib/http";

const schema = z.object({
  email: z.string().min(1, "Ingresá tu email").max(300),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "El código tiene 6 números"),
});

/** El personal confirma su email con el código que le llegó. */
export async function POST(request: Request) {
  return handleStaff(request, ["SUPERADMIN", "ADMIN", "BARBER"], async (user) => {
    const { email, code } = schema.parse(await request.json());
    await confirmStaffEmail(user.id, email, code);
  });
}
