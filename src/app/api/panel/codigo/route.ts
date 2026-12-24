import { after } from "next/server";
import { z } from "zod";
import { clientIp, handleSameSite } from "@/lib/http";
import { requestCode } from "@/lib/otp";

const schema = z.object({ email: z.string().min(1, "Ingresá tu email").max(300) });

/** Código por email para que el personal recupere su clave (siempre responde igual). */
export async function POST(request: Request) {
  return handleSameSite(request, async () => {
    const { email } = schema.parse(await request.json());
    await requestCode(email, "RESET_STAFF", clientIp(request), after);
  });
}
