import { api, datos } from "@/lib/api/client";
import type { EstadoTrabajo, Impresora, MiNegocio, PedidoNegocio, SistemaOperativo, TipoTicket, TrabajoPedido } from "@/lib/api/tipos";
import { fechaHoraCorta, hora } from "@/lib/formato";
import { columnasPara, datosDePedido, datosDePrueba, lineasTicket, type LineaTicket, type Motivo } from "@/lib/ticketPrint";

/**
 * Impresión de tickets (N14, N14b, N15-N18). En producción imprime el programa DeliFast Print
 * del local: la web solo pide los trabajos a la API y muestra su estado. En modo demostración
 * (config.demo) no hay programa: la web abre el diálogo de impresión del navegador con el ticket
 * con el mismo texto que imprimiría el programa (ticketPrint.ts).
 */

export const TEXTO_TIPO_TICKET: Record<TipoTicket, string> = {
  COMPLETO: "Ticket completo",
  COCINA: "Ticket parcial",
};

/** Nombre corto del tipo ("Completo y Parcial"). */
export const TIPO_CORTO: Record<TipoTicket, string> = { COMPLETO: "Completo", COCINA: "Parcial" };

export const TEXTO_SISTEMA: Record<SistemaOperativo, string> = { WINDOWS: "Windows", LINUX: "Linux" };

/** Sistema del ordenador desde el que se abre la web, para ofrecer el instalador que toca. */
export function sistemaDelNavegador(): SistemaOperativo {
  if (typeof navigator === "undefined") return "WINDOWS";
  const ua = navigator.userAgent;
  return /Linux/i.test(ua) && !/Android/i.test(ua) ? "LINUX" : "WINDOWS";
}

/** Código del programa: 8 letras o cifras en dos grupos, "ABCD-1234". Acepta minúsculas y sin guion. */
export function normalizarCodigo(texto: string): string {
  const limpio = texto.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  return limpio.length > 4 ? `${limpio.slice(0, 4)}-${limpio.slice(4)}` : limpio;
}
export const CODIGO_VALIDO = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;

/** "hace 5 s", "hace 3 min", "a las 13:40" para la última conexión de un ordenador. */
export function haceCuanto(iso: string, ahora = Date.now()): string {
  const s = Math.max(0, Math.round((ahora - new Date(iso).getTime()) / 1000));
  if (s < 60) return `hace ${s} s`;
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  return new Date(iso).toDateString() === new Date(ahora).toDateString() ? `a las ${hora(iso)}` : fechaHoraCorta(iso);
}

/** Descripción de la impresora como la detectó el programa: "EPSON TM-T20III · USB" o "Red 192.168.1.50". */
export function origenImpresora(i: Impresora): string {
  return i.conexion === "RED" ? `Red ${i.host ?? ""}${i.puerto && i.puerto !== 9100 ? `:${i.puerto}` : ""}` : `${i.nombreSistema ?? i.nombre} · USB`;
}

/** Los trabajos que cuentan: el último de cada impresora (una reimpresión sustituye al anterior). */
export function ultimosPorImpresora(trabajos: TrabajoPedido[]): TrabajoPedido[] {
  const porImpresora = new Map<number, TrabajoPedido>();
  for (const t of trabajos) if (t.motivo !== "PRUEBA") porImpresora.set(t.impresoraId, t);
  return [...porImpresora.values()];
}

export const EN_CURSO: EstadoTrabajo[] = ["PENDIENTE", "ENVIADO"];

// ---------------------------------------------------------------------------------------------
// Modo demostración: ticket en el navegador
// ---------------------------------------------------------------------------------------------

type Ticket = { tipo: TipoTicket; anchoPapel: number; lineas: PedidoNegocio["lineas"]; copias: number };

/**
 * Tickets que sacaría DeliFast Print para este pedido con las impresoras de la demostración:
 * uno por impresora activa (parcial, COCINA en la API, solo con las líneas de sus categorías; si no queda ninguna, no
 * sale). Sin impresoras activas, el ticket completo.
 */
async function ticketsDemo(pedido: PedidoNegocio, filtro: { tipoTicket?: TipoTicket | null; impresoraId?: number | null }): Promise<Ticket[]> {
  const [agentes, carta] = await Promise.all([datos(api.GET("/negocio/impresion/agentes")), datos(api.GET("/negocio/carta"))]);
  const categoriaDe = new Map(carta.flatMap((c) => c.productos.map((p) => [p.nombre, c.id] as const)));
  const impresoras = agentes
    .flatMap((a) => a.impresoras)
    .filter((i): i is Impresora & { tipoTicket: TipoTicket } => i.activa && i.configurada && !!i.tipoTicket && (!filtro.impresoraId || i.id === filtro.impresoraId) && (!!filtro.impresoraId || !filtro.tipoTicket || i.tipoTicket === filtro.tipoTicket));
  if (!impresoras.length) return filtro.tipoTicket === "COCINA" ? [] : [{ tipo: "COMPLETO", anchoPapel: 80, lineas: pedido.lineas, copias: 1 }];
  return impresoras
    .map((i) => ({
      tipo: i.tipoTicket,
      anchoPapel: i.anchoPapel,
      copias: i.copias,
      // Parcial (COCINA): solo sus categorías (lista vacía = todas).
      lineas: i.tipoTicket === "COCINA" && i.categoriaIds.length
        ? pedido.lineas.filter((l) => i.categoriaIds.includes(categoriaDe.get(l.nombreProducto) ?? -1))
        : pedido.lineas,
    }))
    .filter((t) => t.lineas.length > 0);
}

const negocioTicket = (n: MiNegocio | undefined) => (n ? { nombre: n.nombre, direccion: n.direccion, telefono: n.telefono } : null);

/**
 * Demostración: abre el diálogo de impresión del navegador con los tickets del pedido, maquetados
 * igual que los imprime DeliFast Print (ticketPrint.ts).
 */
export async function imprimirPedidoEnNavegador(
  pedido: PedidoNegocio,
  negocio: MiNegocio | undefined,
  filtro: { tipoTicket?: TipoTicket | null; impresoraId?: number | null } = {},
  motivo: Motivo = "ACEPTACION",
) {
  const tickets = await ticketsDemo(pedido, filtro);
  const html = tickets.flatMap((t) => {
    const lineas = lineasTicket(t.tipo, motivo, t.anchoPapel, datosDePedido(pedido, t.lineas, t.tipo, negocioTicket(negocio)));
    return Array.from({ length: Math.max(1, t.copias) }, () => htmlTicket(lineas, t.anchoPapel));
  });
  imprimirHtml(html.join(""), Math.max(58, ...tickets.map((t) => t.anchoPapel)));
}

/** Demostración: el ticket de prueba de una impresora, el mismo que manda el backend a DeliFast Print. */
export function imprimirPruebaEnNavegador(impresora: { nombre: string; anchoPapel: number; tipoTicket: TipoTicket }, negocio?: MiNegocio) {
  const lineas = lineasTicket(impresora.tipoTicket, "PRUEBA", impresora.anchoPapel, datosDePrueba(impresora.tipoTicket, negocioTicket(negocio)));
  imprimirHtml(htmlTicket(lineas, impresora.anchoPapel), impresora.anchoPapel);
}

/** Un ticket: cada línea con sus columnas de caracteres, como en el papel. */
function htmlTicket(lineas: LineaTicket[], anchoPapel: number): string {
  const columnas = columnasPara(anchoPapel);
  const filas = lineas.map((l) => `<div class="l ${l.estilo.toLowerCase()}"><span>${escapar(l.texto) || "&nbsp;"}</span></div>`).join("");
  return `<section class="ticket" style="--columnas:${columnas};--papel:${anchoPapel - 6}mm">${filas}</section>`;
}

const escapar = (texto: string) =>
  texto.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Imprime HTML en un iframe oculto con el diálogo del navegador (papel térmico de 80 o 58 mm). */
function imprimirHtml(cuerpo: string, anchoPapel = 80) {
  if (!cuerpo) return;
  const marco = document.createElement("iframe");
  marco.setAttribute("aria-hidden", "true");
  marco.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.append(marco);
  const doc = marco.contentDocument!;
  doc.open();
  doc.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Ticket</title><style>
    @page { size: ${anchoPapel}mm auto; margin: 3mm; }
    body { margin: 0; color: #000; }
    .ticket { break-after: page; width: var(--papel); font-family: "Courier New", Courier, monospace;
      /* Courier mide 0,6 em de ancho: así caben justas las 48 (80 mm) o 32 (58 mm) columnas. */
      font-size: calc(var(--papel) / var(--columnas) / 0.6); line-height: 1.25; }
    .ticket:last-child { break-after: auto; }
    .ticket + .ticket { margin-top: 6mm; }
    .l { white-space: pre; overflow: hidden; }
    .negrita, .alto, .grande { font-weight: bold; }
    .alto { height: 2.5em; } .alto span { display: inline-block; transform: scaleY(2); transform-origin: top left; }
    .grande { font-size: 2em; }
  </style></head><body>${cuerpo}</body></html>`);
  doc.close();
  const quitar = () => setTimeout(() => marco.remove(), 500);
  marco.contentWindow!.addEventListener("afterprint", quitar, { once: true });
  marco.contentWindow!.focus();
  marco.contentWindow!.print();
  // Algunos navegadores no lanzan afterprint en iframes: lo quitamos igualmente al rato.
  setTimeout(() => marco.isConnected && marco.remove(), 60_000);
}
