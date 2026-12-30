/** Pie de la tabla: "Mostrando 1–20 de 168" y los botones de página (1 2 3 … 24). */
export function Paginacion({ etiqueta, pagina, totalPaginas, tamano, total, onIr }: {
  /** Nombre accesible de la navegación ("Páginas del histórico"). */
  etiqueta: string;
  pagina: number;
  totalPaginas: number;
  tamano: number;
  total: number;
  onIr: (pagina: number) => void;
}) {
  const visibles = paginasVisibles(pagina, totalPaginas);
  const boton = "flex h-10 min-w-10 items-center justify-center rounded-lg px-2 texto-pequeno tabular-nums focus-visible:outline-2 focus-visible:outline-marca-rojo";
  return (
    <nav aria-label={etiqueta} className="flex flex-wrap items-center gap-1.5 border-t border-neutro-borde px-4 py-3 md:px-5">
      <p className="w-full texto-pequeno md:w-auto md:flex-1 text-neutro-texto-secundario">
        Mostrando {pagina * tamano + 1}–{Math.min((pagina + 1) * tamano, total)} de {total.toLocaleString("es-ES")}
      </p>
      <button type="button" disabled={pagina === 0} onClick={() => onIr(pagina - 1)} aria-label="Página anterior"
        className={`${boton} cursor-pointer border border-neutro-borde bg-white disabled:cursor-not-allowed disabled:opacity-40`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- icono SVG de Figma */}
        <img src="/iconos/chevron-izquierda.svg" alt="" width={16} height={16} className="size-4" />
      </button>
      {visibles.map((p, i) =>
        p === null ? (
          <span key={`hueco-${i}`} aria-hidden className={`${boton} border border-neutro-borde bg-white`}>…</span>
        ) : (
          <button key={p} type="button" onClick={() => onIr(p)} aria-current={p === pagina ? "page" : undefined}
            className={`${boton} cursor-pointer ${p === pagina ? "bg-marca-rojo-claro texto-destacado text-marca-rojo" : "border border-neutro-borde bg-white hover:bg-neutro-fondo"}`}>
            {p + 1}
          </button>
        ),
      )}
      <button type="button" disabled={pagina >= totalPaginas - 1} onClick={() => onIr(pagina + 1)} aria-label="Página siguiente"
        className={`${boton} cursor-pointer border border-neutro-borde bg-white disabled:cursor-not-allowed disabled:opacity-40`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- icono SVG de Figma */}
        <img src="/iconos/chevron-derecha.svg" alt="" width={16} height={16} className="size-4" />
      </button>
    </nav>
  );
}

/** Páginas a mostrar (base 0) con huecos (null): la primera, la última y las de alrededor de la actual. */
export function paginasVisibles(actual: number, total: number): (number | null)[] {
  const paginas = new Set([0, total - 1, actual - 1, actual, actual + 1].filter((p) => p >= 0 && p < total));
  if (actual <= 2) [1, 2].forEach((p) => p < total && paginas.add(p));
  if (actual >= total - 3) [total - 2, total - 3].forEach((p) => p >= 0 && paginas.add(p));
  const ordenadas = [...paginas].sort((a, b) => a - b);
  const resultado: (number | null)[] = [];
  ordenadas.forEach((p, i) => {
    if (i > 0 && p - ordenadas[i - 1]! > 1) resultado.push(null);
    resultado.push(p);
  });
  return resultado;
}
