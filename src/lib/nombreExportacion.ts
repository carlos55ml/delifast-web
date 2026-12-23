/**
 * Nombre del fichero exportado del histórico, igual que el del backend (contrato v0.20.1):
 * `pedidos_<negocio>_<estado>_<origen>_<fechas>[_productos].csv|xlsx`, p. ej.
 * `pedidos_hamburgueseria-pepe_completo_todos_20261201-20261223.csv`. La web usa el que manda
 * el backend en Content-Disposition; este es el de reserva y el del modo de demostración.
 */
export function nombreExportacion(f: {
  /** Nombre del negocio; sin él (administración sin filtro de negocio), "todos". */
  negocio?: string;
  estados: readonly string[];
  soloAceptados: boolean;
  origen?: string;
  /** Días "aaaa-mm-dd". */
  desde?: string;
  hasta?: string;
  porProducto: boolean;
  extension: "csv" | "xlsx";
}): string {
  const estado = f.estados.length
    ? [...new Set(f.estados)].map((e) => e.toLowerCase().replaceAll("_", "-")).join("-")
    : f.soloAceptados ? "aceptados" : "completo";
  const origen = f.origen === "APP" ? "app" : f.origen === "NEGOCIO" ? "tlfn" : "todos";
  const partes = ["pedidos", f.negocio ? slug(f.negocio) : "todos", estado, origen, fechas(f.desde, f.hasta)];
  return `${partes.join("_")}${f.porProducto ? "_productos" : ""}.${f.extension}`;
}

function fechas(desde?: string, hasta?: string): string {
  const dia = (iso: string) => iso.replaceAll("-", "");
  if (!desde && !hasta) return "todas-las-fechas";
  if (!hasta) return `desde-${dia(desde!)}`;
  if (!desde) return `hasta-${dia(hasta)}`;
  return desde === hasta ? dia(desde) : `${dia(desde)}-${dia(hasta)}`;
}

/** "Pizzería Lú" → "pizzeria-lu", como el backend. */
export function slug(texto: string): string {
  const s = texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return s || "negocio";
}
