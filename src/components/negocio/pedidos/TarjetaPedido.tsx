import Link from "next/link";
import { Boton } from "@/components/ui/Boton";
import { EtiquetaOrigen } from "@/components/ui/EtiquetaOrigen";
import { Icono } from "@/components/ui/Icono";
import type { IncidenciaNegocio, PedidoNegocio } from "@/lib/api/tipos";
import { TEXTO_METODO_PAGO, TEXTO_TIPO_INCIDENCIA, refPedido, euros, hora, resumenLineas } from "@/lib/formato";

/**
 * "Tarjeta pedido" de Figma. Los pedidos creados por el negocio llevan la etiqueta "Teléfono" (RF-32). `nuevo` resalta un pedido recién llegado (borde rojo e insignia).
 * Si ya tiene reparto, muestra el repartidor asignado y la hora de salida dentro de la propia tarjeta.
 * Toda la tarjeta abre el detalle; el botón hace la acción del estado.
 * Con `incidencia` (abierta) se marca en rojo y lleva un aviso que abre esa incidencia en N05.
 * Los pedidos aceptados llevan el botón de impresora ("Con imprimir"), que abre el detalle con la
 * sección Tickets (N14); si algún ticket falló, en rojo (N14b).
 */
export function TarjetaPedido({ pedido, nuevo, incidencia, accion, ocupado, onAbrir }: {
  pedido: PedidoNegocio;
  nuevo?: boolean;
  incidencia?: IncidenciaNegocio;
  accion?: { texto: string; ejecutar: () => void };
  ocupado?: boolean;
  onAbrir: () => void;
}) {
  return (
    <article
      onClick={onAbrir}
      aria-label={`Pedido ${refPedido(pedido)} de ${pedido.cliente.nombre}${nuevo ? ", nuevo" : ""}${incidencia ? ", con incidencia abierta" : ""}`}
      className={`flex w-full cursor-pointer flex-col gap-2.5 rounded-[0.875rem] bg-white p-4 drop-shadow-[0_4px_8px_rgba(0,0,0,0.08)] transition hover:drop-shadow-[0_6px_12px_rgba(0,0,0,0.12)] ${
        nuevo || incidencia ? "border-2 border-marca-rojo p-[0.875rem]" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        {/* Botón real para el teclado y los lectores de pantalla; el clic en la tarjeta es un atajo. */}
        <button type="button" onClick={(e) => { e.stopPropagation(); onAbrir(); }} className="cursor-pointer rounded texto-destacado focus-visible:outline-2 focus-visible:outline-marca-rojo">
          {refPedido(pedido)}
        </button>
        <div className="flex items-center gap-2">
          {incidencia && (
            <Link
              href={`/negocio/incidencias?incidencia=${incidencia.id}`}
              onClick={(e) => e.stopPropagation()}
              title={`Incidencia: ${TEXTO_TIPO_INCIDENCIA[incidencia.tipo]}`}
              aria-label={`Ver la incidencia: ${TEXTO_TIPO_INCIDENCIA[incidencia.tipo]}`}
              className="flex size-7 items-center justify-center rounded-full bg-marca-rojo-claro hover:bg-marca-rojo/20 focus-visible:outline-2 focus-visible:outline-marca-rojo"
            >
              <Icono nombre="incidencia" className="size-[1.125rem]!" />
            </Link>
          )}
          {nuevo && <span className="rounded-full bg-marca-rojo px-2 py-0.5 texto-etiqueta text-white">Nuevo</span>}
          <time dateTime={pedido.fechaCreacion} className="texto-pequeno text-neutro-texto-secundario">{hora(pedido.fechaCreacion)}</time>
          {ACEPTADO.has(pedido.estado) && <BotonImprimir pedido={pedido} onAbrir={onAbrir} />}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate texto-normal">{pedido.cliente.nombre}</p>
        {pedido.origen === "NEGOCIO" && <EtiquetaOrigen />}
      </div>
      <p className="texto-pequeno text-neutro-texto-secundario">{resumenLineas(pedido.lineas)}</p>
      {pedido.reparto && (
        <p className="flex items-start gap-2 rounded-[0.625rem] bg-neutro-fondo px-2.5 py-1.5 texto-pequeno">
          <Icono nombre="moto" className="size-5!" />
          <span className="min-w-0">
            <span className="sr-only">Repartidor: </span>
            {pedido.reparto.repartidor.nombre}
            <span className="text-neutro-texto-secundario"> · salió a las {hora(pedido.reparto.fechaAsignacion)}</span>
          </span>
        </p>
      )}
      <div className="h-px w-full bg-neutro-borde" />
      <div className="flex items-center justify-between">
        <p className="texto-destacado">{euros(pedido.total)}</p>
        <p className="texto-etiqueta text-neutro-texto-secundario">{TEXTO_METODO_PAGO[pedido.metodoPago]}</p>
      </div>
      {accion && (
        <Boton
          className="w-full"
          disabled={ocupado}
          onClick={(e) => {
            e.stopPropagation();
            accion.ejecutar();
          }}
        >
          {ocupado ? "Guardando…" : accion.texto}
        </Boton>
      )}
    </article>
  );
}

const ACEPTADO = new Set<PedidoNegocio["estado"]>(["EN_PREPARACION", "LISTO", "EN_REPARTO"]);

const TEXTO_IMPRESION: Record<NonNullable<PedidoNegocio["impresion"]>, string> = {
  IMPRESO: "Tickets impresos",
  PENDIENTE: "Imprimiendo tickets",
  ERROR: "Error al imprimir un ticket",
  SIN_IMPRESORAS: "Sin impresoras configuradas",
};

/** Botón de icono de 28 px junto a la hora: abre el detalle con los tickets y el menú Reimprimir. */
function BotonImprimir({ pedido, onAbrir }: { pedido: PedidoNegocio; onAbrir: () => void }) {
  const error = pedido.impresion === "ERROR";
  const texto = `${pedido.impresion ? TEXTO_IMPRESION[pedido.impresion] : "Tickets"}. Ver o reimprimir`;
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onAbrir(); }}
      title={texto}
      aria-label={texto}
      className={`flex size-7 cursor-pointer items-center justify-center rounded-lg border focus-visible:outline-2 focus-visible:outline-marca-rojo ${
        error ? "border-marca-rojo bg-marca-rojo-claro" : "border-neutro-borde bg-white hover:bg-neutro-fondo"
      } ${pedido.impresion === "PENDIENTE" ? "animate-pulse" : ""}`}
    >
      <Icono nombre={error ? "imprimir-activo" : "imprimir"} className="size-[1.125rem]!" />
    </button>
  );
}
