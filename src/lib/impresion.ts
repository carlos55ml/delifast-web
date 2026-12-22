import { api, datos } from "@/lib/api/client";
import type { EstadoTrabajo, Impresora, MiNegocio, PedidoNegocio, SistemaOperativo, TipoTicket, TrabajoPedido } from "@/lib/api/tipos";
import { euros, fechaHoraCorta, hora, refPedido, TEXTO_METODO_PAGO } from "@/lib/formato";

/**
 * Impresión de tickets (N14, N14b, N15-N18). En producción imprime el programa DeliFast Print
 * del local: la web solo pide los trabajos a la API y muestra su estado. En modo demostración
 * (config.demo) no hay programa: la web abre el diálogo de impresión del navegador con el ticket
 * en HTML de 80 mm (`imprimirEnNavegador`).
 */

export const TEXTO_TIPO_TICKET: Record<TipoTicket, string> = {
  COMPLETO: "Ticket completo",
  COCINA: "Ticket de cocina",
};

/** Nombre corto del tipo ("Completo y Cocina"). */
export const TIPO_CORTO: Record<TipoTicket, string> = { COMPLETO: "Completo", COCINA: "Cocina" };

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

type Ticket = { tipo: TipoTicket; pedido: PedidoNegocio; lineas: PedidoNegocio["lineas"]; copias: number };

/**
 * Tickets que sacaría DeliFast Print para este pedido con las impresoras de la demostración:
 * uno por impresora activa (COCINA solo con las líneas de sus categorías; si no queda ninguna, no
 * sale). Sin impresoras activas, el ticket completo.
 */
async function ticketsDemo(pedido: PedidoNegocio, filtro: { tipoTicket?: TipoTicket | null; impresoraId?: number | null }): Promise<Ticket[]> {
  const [agentes, carta] = await Promise.all([datos(api.GET("/negocio/impresion/agentes")), datos(api.GET("/negocio/carta"))]);
  const categoriaDe = new Map(carta.flatMap((c) => c.productos.map((p) => [p.nombre, c.id] as const)));
  const impresoras = agentes
    .flatMap((a) => a.impresoras)
    .filter((i): i is Impresora & { tipoTicket: TipoTicket } => i.activa && i.configurada && !!i.tipoTicket && (!filtro.impresoraId || i.id === filtro.impresoraId) && (!!filtro.impresoraId || !filtro.tipoTicket || i.tipoTicket === filtro.tipoTicket));
  if (!impresoras.length) return filtro.tipoTicket === "COCINA" ? [] : [{ tipo: "COMPLETO", pedido, lineas: pedido.lineas, copias: 1 }];
  return impresoras
    .map((i) => ({
      tipo: i.tipoTicket,
      pedido,
      copias: i.copias,
      // COCINA: solo sus categorías (lista vacía = todas).
      lineas: i.tipoTicket === "COCINA" && i.categoriaIds.length
        ? pedido.lineas.filter((l) => i.categoriaIds.includes(categoriaDe.get(l.nombreProducto) ?? -1))
        : pedido.lineas,
    }))
    .filter((t) => t.lineas.length > 0);
}

/** Demostración: abre el diálogo de impresión del navegador con los tickets del pedido. */
export async function imprimirPedidoEnNavegador(pedido: PedidoNegocio, negocio: MiNegocio | undefined, filtro: { tipoTicket?: TipoTicket | null; impresoraId?: number | null } = {}) {
  const tickets = await ticketsDemo(pedido, filtro);
  imprimirHtml(tickets.flatMap((t) => Array.from({ length: t.copias }, () => htmlTicket(t, negocio))).join(""));
}

/** Demostración: ticket de prueba de una impresora. */
export function imprimirPruebaEnNavegador(impresora: { nombre: string; anchoPapel: number; tipoTicket: TipoTicket }) {
  imprimirHtml(`<section class="ticket">
    <p class="centro grande">DeliFast Print</p>
    <p class="centro">Ticket de prueba</p>
    <hr>
    <p>Impresora: ${escapar(impresora.nombre)}</p>
    <p>Tipo: ${TEXTO_TIPO_TICKET[impresora.tipoTicket]}</p>
    <p>Papel: ${impresora.anchoPapel} mm</p>
    <p>Acentos y símbolos: áéíóú ñ Ñ €</p>
    <hr>
    <p class="centro">${fechaHoraCorta(new Date().toISOString())}</p>
  </section>`, impresora.anchoPapel);
}

function htmlTicket({ tipo, pedido, lineas }: Ticket, negocio: MiNegocio | undefined): string {
  const ref = refPedido(pedido);
  const cocina = tipo === "COCINA";
  const filas = lineas
    .map((l) => (cocina
      ? `<tr><td class="cant grande">${l.cantidad}×</td><td class="grande">${escapar(l.nombreProducto)}</td></tr>`
      : `<tr><td class="cant">${l.cantidad}×</td><td>${escapar(l.nombreProducto)}</td><td class="dcha">${euros(l.importe)}</td></tr>`)
      // Cambios de la línea en grande debajo: "CARNE: POLLO" (v0.20.0), "SIN cebolla", "+ Bacon".
      + (l.modificaciones ?? []).filter((m) => ["OPCION", "SIN", "EXTRA"].includes(m.tipo)).map((m) => {
        const texto = m.tipo === "OPCION" ? `${(m.grupo ?? "").toUpperCase()}: ${m.nombre.toUpperCase()}`
          : m.tipo === "SIN" ? `SIN ${m.nombre.toLowerCase()}` : `+ ${m.nombre}`;
        const precio = !cocina && m.tipo !== "SIN" && m.precio ? euros(m.precio) : "";
        return `<tr><td></td><td class="grande">${escapar(texto)}</td>${cocina ? "" : `<td class="dcha">${precio}</td>`}</tr>`;
      }).join(""))
    .join("");
  const nota = pedido.nota ? `<p class="nota">NOTA: ${escapar(pedido.nota)}</p>` : "";
  if (cocina) {
    return `<section class="ticket">
      <p class="centro">COCINA</p>
      <p class="centro enorme">${escapar(ref)}</p>
      <p class="centro">${hora(pedido.fechaCreacion)} · ${escapar(pedido.cliente.nombre)}${pedido.origen === "NEGOCIO" ? " · Teléfono" : ""}</p>
      <hr><table>${filas}</table>${nota}
    </section>`;
  }
  return `<section class="ticket">
    ${negocio ? `<p class="centro grande">${escapar(negocio.nombre)}</p><p class="centro">${escapar(negocio.direccion)} · ${escapar(negocio.telefono)}</p>` : ""}
    <hr>
    <p class="grande">Pedido ${escapar(ref)}</p>
    <p>${fechaHoraCorta(pedido.fechaCreacion)}${pedido.origen === "NEGOCIO" ? " · Teléfono" : " · App"}</p>
    <hr>
    <p><b>${escapar(pedido.cliente.nombre)}</b></p>
    <p>${escapar(pedido.telefonoContacto)}</p>
    <p>${escapar(pedido.direccionEntrega)}</p>
    <hr><table>${filas}</table>${nota}
    <hr>
    <table>
      <tr><td>Subtotal</td><td class="dcha">${euros(pedido.subtotal)}</td></tr>
      <tr><td>Envío</td><td class="dcha">${euros(pedido.gastosEnvio)}</td></tr>
      <tr class="grande"><td>TOTAL</td><td class="dcha">${euros(pedido.total)}</td></tr>
    </table>
    <p>Pago: ${TEXTO_METODO_PAGO[pedido.metodoPago]}, al repartidor</p>
    <hr><p class="centro">Gracias por tu pedido · DeliFast</p>
  </section>`;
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
    body { margin: 0; font: 12px/1.35 "Courier New", monospace; color: #000; width: ${anchoPapel - 6}mm; }
    .ticket { break-after: page; } .ticket:last-child { break-after: auto; }
    p { margin: 0 0 2px; } hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; } td { vertical-align: top; padding: 1px 0; }
    .cant { width: 3.2em; } .dcha { text-align: right; white-space: nowrap; } .centro { text-align: center; }
    .grande { font-size: 15px; font-weight: bold; } .enorme { font-size: 26px; font-weight: bold; }
    .nota { margin-top: 6px; font-weight: bold; }
  </style></head><body>${cuerpo}</body></html>`);
  doc.close();
  const quitar = () => setTimeout(() => marco.remove(), 500);
  marco.contentWindow!.addEventListener("afterprint", quitar, { once: true });
  marco.contentWindow!.focus();
  marco.contentWindow!.print();
  // Algunos navegadores no lanzan afterprint en iframes: lo quitamos igualmente al rato.
  setTimeout(() => marco.isConnected && marco.remove(), 60_000);
}
