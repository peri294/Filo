import { barberSchema, createBarber } from "@/lib/admin-config";
import { handleStaff, staffTenant } from "@/lib/http";
import { palabras } from "@/lib/rubros";

export async function POST(request: Request) {
  return handleStaff(request, ["ADMIN"], async (user) => {
    const tenant = staffTenant(user);
    await createBarber(tenant, user, barberSchema(palabras(tenant.rubro)).parse(await request.json()));
  });
}
