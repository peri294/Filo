import { after } from "next/server";
import { z } from "zod";
import { clientIp, handleSameSite } from "@/lib/http";
import { requestCode } from "@/lib/otp";

const schema = z.object({
  email: z.string().min(1, "Ingresá tu email").max(300),
  purpose: z.enum(["SIGNUP", "RESET"]),
});

/** Pide un código por email para registrarse o recuperar la clave (siempre responde igual). */
export async function POST(request: Request) {
  return handleSameSite(request, async () => {
    const { email, purpose } = schema.parse(await request.json());
    await requestCode(email, purpose === "SIGNUP" ? "SIGNUP" : "RESET_CLIENT", clientIp(request), after);
  });
}
