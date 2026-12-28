import { BRAND_NAME } from "@/lib/brand";
import { normalizePhone, whatsappLink } from "@/lib/format";

/**
 * Link al WhatsApp de la plataforma (no el de un local), con el mensaje ya escrito. Sale de CONTACT_WHATSAPP, que termina
 * publicado en la portada: sin ese dato o si es inválido devuelve null, y nunca se reemplaza por otro celular.
 */
export function contactLink(): string | null {
  const phone = normalizePhone(process.env.CONTACT_WHATSAPP ?? "");
  return phone && whatsappLink(phone, `Hola, tengo un local y quiero saber más sobre ${BRAND_NAME}.`);
}
