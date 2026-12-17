import type { EstadoPedido, MetodoPago, OrdenHistorico, OrigenPedido } from "@/lib/api/tipos";

/** Ámbito del histórico: el del negocio del token (N11) o el de toda la plataforma (A05). */
export type Ambito = "negocio" | "admin";

/** Valores de los filtros tal como están en el formulario ("" = sin filtro). */
export type Filtros = {
  texto: string;
  desde: string;
  hasta: string;
  /** "ACEPTADOS" = todos menos cancelados y rechazados. */
  estado: EstadoPedido | typeof SOLO_ACEPTADOS | "";
  origen: OrigenPedido | "";
  metodoPago: MetodoPago | "";
  repartidorId: string;
  negocioId: string;
  localidadId: string;
};

/** Valor del filtro Estado "Solo aceptados". */
export const SOLO_ACEPTADOS = "ACEPTADOS";

const ZONA = "Europe/Madrid";

/** "2026-12-17" en la zona de España (los filtros desde/hasta son días de Europe/Madrid). */
export function diaIso(fecha: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(fecha);
}

/** Por defecto, el mes en curso hasta hoy (como en Figma: 01/12/2026 – 17/12/2026). */
export function filtrosIniciales(hoy: Date): Filtros {
  const dia = diaIso(hoy);
  return {
    texto: "", desde: `${dia.slice(0, 8)}01`, hasta: dia, estado: "", origen: "", metodoPago: "", repartidorId: "", negocioId: "", localidadId: "",
  };
}

/**
 * Parámetros de consulta comunes a la lista y a la exportación. El ámbito admin añade negocio
 * y localidad; el del negocio, el repartidor.
 */
export function parametros(f: Filtros, ambito: Ambito, orden: OrdenHistorico) {
  const comunes = {
    texto: f.texto.trim() || undefined,
    desde: f.desde || undefined,
    hasta: f.hasta || undefined,
    estado: f.estado && f.estado !== SOLO_ACEPTADOS ? [f.estado] : undefined,
    // Quita cancelados y rechazados de la lista, del resumen y de la exportación.
    soloAceptados: f.estado === SOLO_ACEPTADOS || undefined,
    origen: f.origen || undefined,
    metodoPago: f.metodoPago || undefined,
    orden,
  };
  return ambito === "admin"
    ? { ...comunes, negocioId: f.negocioId ? Number(f.negocioId) : undefined, localidadId: f.localidadId ? Number(f.localidadId) : undefined }
    : { ...comunes, repartidorId: f.repartidorId || undefined };
}

/** "17/12/2026" a partir de "2026-12-17". */
export function diaCorto(iso: string): string {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}
