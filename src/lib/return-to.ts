/** Ruta interna a la que volver después de ingresar. Solo rutas propias: evita redirecciones a otros sitios. */
export function safeReturnTo(value: unknown, fallback: string) {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  // Se interpreta como lo haría el navegador, que toma "//sitio", "/\sitio" y "/<tabulador>/sitio" como otro sitio.
  const base = "http://interno.invalid";
  return URL.canParse(value, base) && new URL(value, base).origin === base ? value : fallback;
}
