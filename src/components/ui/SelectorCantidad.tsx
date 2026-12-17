/** "Selector cantidad" de Figma: botones − / + con la cantidad en medio. */
export function SelectorCantidad({ cantidad, onCambiar, nombre, maximo = 50 }: {
  cantidad: number;
  onCambiar: (cantidad: number) => void;
  /** Para los lectores de pantalla ("Quitar una unidad de …"). */
  nombre: string;
  maximo?: number;
}) {
  const boton =
    "flex size-10 cursor-pointer items-center justify-center rounded-full texto-subtitulo transition focus-visible:outline-2 focus-visible:outline-marca-rojo disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div className="flex items-center gap-3">
      <button type="button" onClick={() => onCambiar(cantidad - 1)} aria-label={`Quitar una unidad de ${nombre}`} className={`${boton} border border-neutro-borde bg-white`}>
        −
      </button>
      <span aria-live="polite" className="w-7 text-center texto-subtitulo tabular-nums">{cantidad}</span>
      <button
        type="button"
        onClick={() => onCambiar(cantidad + 1)}
        disabled={cantidad >= maximo}
        aria-label={`Añadir una unidad de ${nombre}`}
        className={`${boton} bg-marca-rojo-claro text-marca-rojo`}
      >
        +
      </button>
    </div>
  );
}
