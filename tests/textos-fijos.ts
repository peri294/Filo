import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

function archivos(ruta: string): string[] {
  if (statSync(ruta).isFile()) return [ruta];
  return readdirSync(ruta).flatMap((nombre) => archivos(join(ruta, nombre)));
}

/** Nombres internos y rutas: conservan "barber" a propósito (constitución 1.3). */
function esNombreInterno(texto: string) {
  return /^[a-z][\w-]*$|^[A-Z_]+$|^@?\/|\/api\/|[?&]barbero=/.test(texto);
}

/** La plataforma puede nombrar los rubros si nombra los tres. */
function nombraLosTres(texto: string) {
  return /barber/i.test(texto) && /peluquer/i.test(texto) && /est[eé]tica/i.test(texto);
}

/**
 * Textos del código que nombran un rubro escrito fijo ("archivo:línea: texto") en lugar de usar `palabras`.
 * Mira solo cadenas, plantillas y texto de JSX; los comentarios y los identificadores no cuentan.
 */
export function textosConRubroFijo(...rutas: string[]): string[] {
  const encontrados: string[] = [];
  for (const archivo of rutas.flatMap(archivos).filter((a) => /\.tsx?$/.test(a))) {
    const fuente = ts.createSourceFile(archivo, readFileSync(archivo, "utf-8"), ts.ScriptTarget.Latest, true);
    const revisar = (nodo: ts.Node) => {
      if (
        ts.isStringLiteralLike(nodo) ||
        ts.isJsxText(nodo) ||
        ts.isTemplateHead(nodo) ||
        ts.isTemplateMiddleOrTemplateTail(nodo)
      ) {
        const texto = nodo.text.replace(/\s+/g, " ").trim();
        const interno = !ts.isJsxText(nodo) && esNombreInterno(texto);
        if (/barber|peluquer|est[eé]tica/i.test(texto) && !interno && !nombraLosTres(texto)) {
          const linea = fuente.getLineAndCharacterOfPosition(nodo.getStart()).line + 1;
          encontrados.push(`${archivo.replace(/\\/g, "/")}:${linea}: ${texto}`);
        }
      }
      ts.forEachChild(nodo, revisar);
    };
    revisar(fuente);
  }
  return encontrados;
}
