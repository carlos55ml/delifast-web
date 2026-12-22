import type { GrupoDeProducto } from "@/lib/api/tipos";
import type { CambioLinea } from "@/lib/formato";

/** Lo elegido en cada grupo de un producto: grupoId → ids de ingrediente. */
export type Elecciones = Record<number, number[]>;

type Regla = Pick<GrupoDeProducto, "minimo" | "maximo" | "gratis">;

/** "Elige 1 · obligatorio", "Elige 1 · opcional", "Hasta 3 · 1 gratis", "De 2 a 3"… */
export function textoRegla({ minimo, maximo, gratis }: Regla, { conObligatorio = true } = {}): string {
  let texto: string;
  if (maximo === 1) texto = minimo === 1 ? `Elige 1${conObligatorio ? " · obligatorio" : ""}` : "Elige 1 · opcional";
  else if (minimo === maximo) texto = `Elige ${maximo}`;
  else if (minimo === 0) texto = `Hasta ${maximo}`;
  else texto = `De ${minimo} a ${maximo}`;
  return gratis > 0 ? `${texto} · ${gratis} gratis` : texto;
}

/**
 * Opciones elegidas en el orden de los grupos y de sus opciones, con lo que se paga por cada una:
 * las "gratis" más caras de cada grupo no pagan su suplemento (lo mismo que calcula el backend).
 */
export function opcionesElegidas(grupos: GrupoDeProducto[] | undefined, elecciones: Elecciones): CambioLinea[] {
  return (grupos ?? []).flatMap((g) => {
    const ids = elecciones[g.id] ?? [];
    const elegidas = g.opciones.filter((o) => ids.includes(o.ingredienteId));
    const gratis = new Set([...elegidas].sort((a, b) => b.suplemento - a.suplemento).slice(0, g.gratis).map((o) => o.ingredienteId));
    return elegidas.map((o) => ({
      tipo: "OPCION",
      grupo: g.nombre,
      nombre: o.nombre,
      precio: gratis.has(o.ingredienteId) ? 0 : o.suplemento,
    }));
  });
}

/** Suma de los suplementos que se pagan. */
export function precioOpciones(grupos: GrupoDeProducto[] | undefined, elecciones: Elecciones): number {
  return opcionesElegidas(grupos, elecciones).reduce((s, o) => s + (o.precio ?? 0), 0);
}

/** Primer grupo que aún no llega a su mínimo, o undefined si todo está bien. */
export function grupoSinElegir(grupos: GrupoDeProducto[] | undefined, elecciones: Elecciones): GrupoDeProducto | undefined {
  return (grupos ?? []).find((g) => (elecciones[g.id] ?? []).length < g.minimo);
}

/** Tiene algún grupo obligatorio: no se puede añadir sin pasar por "Personalizar". */
export const tieneObligatorios = (grupos: GrupoDeProducto[] | undefined) => (grupos ?? []).some((g) => g.minimo > 0);

/** Marca o desmarca una opción respetando el máximo (en "elige 1" cambia la elegida). */
export function alternarOpcion(g: GrupoDeProducto, elecciones: Elecciones, id: number): Elecciones {
  const actual = elecciones[g.id] ?? [];
  let nueva: number[];
  if (actual.includes(id)) nueva = g.minimo === 1 && g.maximo === 1 ? actual : actual.filter((x) => x !== id);
  else if (g.maximo === 1) nueva = [id];
  else if (actual.length >= g.maximo) return elecciones;
  else nueva = [...actual, id];
  return { ...elecciones, [g.id]: nueva };
}

/** Texto estable para comparar elecciones (líneas iguales se juntan). */
export function claveElecciones(elecciones: Elecciones): string {
  return Object.entries(elecciones)
    .filter(([, ids]) => ids.length)
    .map(([g, ids]) => `${g}:${[...ids].sort((a, b) => a - b).join(".")}`)
    .sort()
    .join(";");
}

/** Para el cuerpo del pedido: solo los grupos con algo elegido. */
export function opcionesParaPedido(elecciones: Elecciones) {
  return Object.entries(elecciones)
    .filter(([, ids]) => ids.length)
    .map(([grupoId, ingredienteIds]) => ({ grupoId: Number(grupoId), ingredienteIds }));
}
