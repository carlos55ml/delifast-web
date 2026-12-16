/**
 * "Etiqueta origen" de Figma: píldora oscura con un teléfono para los pedidos que crea el propio
 * negocio (origen NEGOCIO, RF-32). El texto es genérico para poder cambiarlo más adelante.
 */
export function EtiquetaOrigen({ texto = "Teléfono" }: { texto?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-neutro-texto px-2.5 py-1 texto-etiqueta whitespace-nowrap text-white">
      {/* eslint-disable-next-line @next/next/no-img-element -- icono SVG de Figma, en blanco */}
      <img src="/iconos/telefono.svg" alt="" width={14} height={14} aria-hidden className="block size-3.5 brightness-0 invert" />
      {texto}
      <span className="sr-only"> (pedido creado por el negocio)</span>
    </span>
  );
}
