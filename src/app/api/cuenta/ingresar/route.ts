import { z } from "zod";
import { loginClient } from "@/lib/auth";
import { BookingError } from "@/lib/errors";
import { clientIp, handleSameSite } from "@/lib/http";

const schema = z.object({ email: z.string().max(300), password: z.string().max(200) });

export async function POST(request: Request) {
  return handleSameSite(request, async () => {
    const { email, password } = schema.parse(await request.json());
    const error = await loginClient(email, password, clientIp(request));
    if (error) throw new BookingError(401, error);
  });
}
