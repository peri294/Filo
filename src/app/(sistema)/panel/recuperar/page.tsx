import { RecoverForm } from "@/components/auth-forms";
import { pageMetadata } from "../../../seo";

export const metadata = pageMetadata({
  title: "Recuperar contraseña del panel",
  description: "Recuperá tu contraseña con un código por email.",
  noIndex: true,
});

export default function PanelRecuperarPage() {
  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <h1 className="font-display text-3xl uppercase">Recuperar contraseña</h1>
        <p className="mt-1 text-sm text-muted">
          Te mandamos un código al email que cargaste en el panel. Si no cargaste ninguno, pedile una clave nueva al
          admin de tu local. Si el admin sos vos, comunicate con soporte.
        </p>
      </div>
      <RecoverForm codeEndpoint="/api/panel/codigo" resetEndpoint="/api/panel/recuperar" redirectTo="/panel" />
    </div>
  );
}
