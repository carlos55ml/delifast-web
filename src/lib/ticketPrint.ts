import type { PedidoNegocio, TipoTicket } from "@/lib/api/tipos";

/**
 * Copia en TypeScript de la maquetación de DeliFast Print (GeneradorTicket y Salida del agente,
 * versión 1.0.5): mismas columnas de caracteres (48 en 80 mm, 32 en 58 mm), mismos textos y
 * mismos estilos. La demostración la usa para que la vista previa del navegador salga igual que el
 * papel de la térmica. Si cambia el agente, hay que cambiar esto también.
 */

/** Estilos ESC/POS: ALTO = doble alto; GRANDE = doble alto y doble ancho (la mitad de columnas). */
export type Estilo = "NORMAL" | "NEGRITA" | "ALTO" | "GRANDE";
export type LineaTicket = { texto: string; estilo: Estilo };
export type Motivo = "CREACION" | "ACEPTACION" | "REIMPRESION" | "PRUEBA";

const SANGRIA = 2;
const ZONA = "Europe/Madrid";

export const columnasPara = (anchoPapel: number) => (anchoPapel <= 58 ? 32 : 48);

/** Maquetación en columnas de caracteres monoespaciados (Salida.java). */
class Salida {
  readonly lineas: LineaTicket[] = [];
  readonly columnas: number;
  constructor(columnas: number) {
    this.columnas = columnas;
  }

  private ancho(estilo: Estilo) {
    return estilo === "GRANDE" ? Math.floor(this.columnas / 2) : this.columnas;
  }
  private emitir(texto: string, estilo: Estilo) {
    this.lineas.push({ texto: texto.trimEnd(), estilo });
  }

  texto(texto: string, estilo: Estilo = "NORMAL") {
    for (const l of partir(limpiar(texto), this.ancho(estilo))) this.emitir(l, estilo);
    return this;
  }
  sangrado(texto: string, estilo: Estilo, sangria: number) {
    for (const l of partir(limpiar(texto), Math.max(1, this.ancho(estilo) - sangria))) this.emitir(" ".repeat(sangria) + l, estilo);
    return this;
  }
  centrado(texto: string, estilo: Estilo) {
    const ancho = this.ancho(estilo);
    for (const l of partir(limpiar(texto), ancho)) this.emitir(" ".repeat(Math.floor((ancho - l.length) / 2)) + l, estilo);
    return this;
  }
  columnasTexto(izquierda: string, derecha: string, estilo: Estilo, sangria = 0) {
    const ancho = this.ancho(estilo) - sangria;
    const hueco = " ".repeat(sangria);
    const der = limpiar(derecha);
    const lineas = partir(limpiar(izquierda), Math.max(1, ancho - der.length - 1));
    lineas.slice(0, -1).forEach((l) => this.emitir(hueco + l, estilo));
    const ultima = lineas[lineas.length - 1]!;
    this.emitir(hueco + ultima + " ".repeat(Math.max(1, ancho - ultima.length - der.length)) + der, estilo);
    return this;
  }
  separador() {
    this.emitir("-".repeat(this.columnas), "NORMAL");
    return this;
  }
  separadorDoble() {
    this.emitir("=".repeat(this.columnas), "NORMAL");
    return this;
  }
  espacio() {
    this.emitir("", "NORMAL");
    return this;
  }
}

/** Quita lo que las térmicas no tienen (comillas tipográficas, emojis…), como Salida.limpiar. */
function limpiar(texto: string | null | undefined): string {
  if (!texto) return "";
  const t = texto
    .replace(/[\n\r\t\u00A0]/g, " ")
    .replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/…/g, ".")
    .normalize("NFC");
  return [...t].filter((c) => c.codePointAt(0)! < 0x2000 || c === "€").join("").trim().replace(/ {2,}/g, " ");
}

function partir(texto: string, ancho: number): string[] {
  if (!texto) return [""];
  const lineas: string[] = [];
  let actual = "";
  for (let palabra of texto.split(" ")) {
    while (palabra.length > ancho) {
      if (actual) {
        lineas.push(actual);
        actual = "";
      }
      lineas.push(palabra.slice(0, ancho));
      palabra = palabra.slice(ancho);
    }
    if (!actual) actual = palabra;
    else if (actual.length + 1 + palabra.length <= ancho) actual += " " + palabra;
    else {
      lineas.push(actual);
      actual = palabra;
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

/** "9,50 €", sin separador de miles, como DecimalFormat en el agente. */
const euros = (n: number | null | undefined) => (n == null ? "" : `${n.toFixed(2).replace(".", ",")} €`);

const partes = (iso: string) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("es-ES", { timeZone: ZONA, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  );
const fecha = (iso: string) => {
  const p = partes(iso);
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
};
const hora = (iso: string) => {
  const p = partes(iso);
  return `${p.hour}:${p.minute}`;
};

/** Lo que manda el backend al agente (Ticket de ColaImpresion), ya separado por tipo. */
export type DatosTicket = {
  negocio?: { nombre: string; direccion?: string | null; telefono?: string | null } | null;
  pedido: { numero: number; codigo: string; fecha: string; origen: "APP" | "NEGOCIO"; tiempoEstimadoMin?: number | null; entregaEstimada?: string | null };
  cliente?: { nombre: string; telefono?: string | null; direccion?: string | null } | null;
  lineas: {
    cantidad: number;
    producto: string;
    precioUnitario?: number | null;
    importe?: number | null;
    modificaciones?: { tipo: string; nombre: string; precio?: number | null; grupo?: string | null }[] | null;
  }[];
  nota?: string | null;
  subtotal?: number | null;
  gastosEnvio?: number | null;
  total?: number | null;
  metodoPago?: string | null;
};

const ORDEN: Record<string, number> = { OPCION: 0, SIN: 1, EXTRA: 2 };

/** "CARNE: POLLO", "SIN cebolla" o "+ Bacon". */
function modificacion(m: { tipo: string; nombre: string; grupo?: string | null }): string {
  if (m.tipo === "OPCION") return ((m.grupo?.trim() ? `${m.grupo.trim()}: ` : "") + m.nombre.trim()).toUpperCase();
  return (m.tipo === "SIN" ? "SIN " : "+ ") + m.nombre;
}

const origen = (o: string) => (o === "APP" ? "App" : o === "NEGOCIO" ? "Teléfono" : o);
const metodoPago = (m: string) => (m === "EFECTIVO" ? "Efectivo" : m === "TARJETA" ? "Tarjeta" : m);

function cabeceraMotivo(motivo: Motivo, s: Salida) {
  if (motivo === "PRUEBA") s.centrado("*** TICKET DE PRUEBA ***", "NEGRITA").espacio();
  else if (motivo === "REIMPRESION") s.centrado("*** REIMPRESIÓN ***", "NEGRITA").espacio();
}

/** Las líneas de un ticket tal como las imprime DeliFast Print (una copia, sin el corte). */
export function lineasTicket(tipo: TipoTicket, motivo: Motivo, anchoPapel: number, t: DatosTicket): LineaTicket[] {
  const s = new Salida(columnasPara(anchoPapel));
  const p = t.pedido;
  const entrega = p.entregaEstimada ? hora(p.entregaEstimada) : "";
  const textoEntrega = `Entrega aprox. ${entrega}${p.tiempoEstimadoMin != null ? ` (${p.tiempoEstimadoMin} min)` : ""}`;
  const mods = (l: DatosTicket["lineas"][number]) =>
    (l.modificaciones ?? []).filter((m) => m.tipo in ORDEN && m.nombre?.trim()).sort((a, b) => ORDEN[a.tipo]! - ORDEN[b.tipo]!);
  cabeceraMotivo(motivo, s);

  if (tipo === "COCINA") {
    s.columnasTexto(`#${p.numero}`, entrega || hora(p.fecha), "GRANDE");
    s.texto(`PARCIAL · ${origen(p.origen)}`, "NEGRITA");
    if (entrega) s.texto(textoEntrega, "NEGRITA");
    s.separadorDoble();
    for (const l of t.lineas) {
      s.texto(`${l.cantidad} x ${l.producto}`, "ALTO");
      for (const m of mods(l)) s.sangrado(modificacion(m), "ALTO", SANGRIA);
    }
    s.separadorDoble();
    if (t.nota?.trim()) s.texto("NOTA:", "ALTO").texto(t.nota, "ALTO").separador();
    return s.lineas;
  }

  if (t.negocio) {
    s.centrado(t.negocio.nombre, "GRANDE");
    if (t.negocio.direccion?.trim()) s.centrado(t.negocio.direccion, "NORMAL");
    if (t.negocio.telefono?.trim()) s.centrado(`Tel. ${t.negocio.telefono}`, "NORMAL");
  }
  s.separadorDoble();
  s.columnasTexto(`PEDIDO #${p.numero}`, entrega, "GRANDE");
  if (p.codigo) s.texto(p.codigo);
  s.columnasTexto(fecha(p.fecha), origen(p.origen), "NORMAL");
  if (entrega) s.texto(textoEntrega, "NEGRITA");
  else if (p.tiempoEstimadoMin != null) s.texto(`Tiempo estimado: ${p.tiempoEstimadoMin} min`);
  s.separador();

  const c = t.cliente;
  if (c && (c.nombre?.trim() || c.direccion?.trim())) {
    s.texto("CLIENTE", "NEGRITA");
    if (c.nombre?.trim()) s.texto(c.nombre);
    if (c.telefono?.trim()) s.texto(`Tel. ${c.telefono}`);
    if (c.direccion?.trim()) s.texto(c.direccion, "NEGRITA");
    s.separador();
  }

  for (const l of t.lineas) {
    s.columnasTexto(`${l.cantidad} x ${l.producto}`, euros(l.importe), "NEGRITA");
    if (l.cantidad > 1 && l.precioUnitario != null) s.sangrado(`${euros(l.precioUnitario)} / ud.`, "NORMAL", SANGRIA);
    for (const m of mods(l)) s.columnasTexto(modificacion(m), m.precio && m.tipo !== "SIN" ? `+${euros(m.precio)}` : "", "NEGRITA", SANGRIA);
  }
  s.separador();
  if (t.nota?.trim()) s.texto(`NOTA: ${t.nota}`, "NEGRITA").separador();
  if (t.gastosEnvio) {
    if (t.subtotal != null) s.columnasTexto("Subtotal", euros(t.subtotal), "NORMAL");
    s.columnasTexto("Gastos de envío", euros(t.gastosEnvio), "NORMAL");
  }
  if (t.total != null) s.columnasTexto("TOTAL", euros(t.total), "GRANDE");
  if (t.metodoPago) s.texto(`Pago: ${metodoPago(t.metodoPago)}`, "NEGRITA");
  s.espacio();
  s.centrado("Gracias por tu pedido", "NORMAL");
  s.centrado("delifast.es", "NORMAL");
  return s.lineas;
}

/**
 * Lo que el backend pone en el ticket de un pedido (ColaImpresion.ticket): el parcial (COCINA) sin cliente ni
 * importes; la entrega estimada cuenta desde que pasó a "Preparando".
 */
export function datosDePedido(pedido: PedidoNegocio, lineas: PedidoNegocio["lineas"], tipo: TipoTicket, negocio?: DatosTicket["negocio"]): DatosTicket {
  const completo = tipo === "COMPLETO";
  const desde = pedido.historial.find((c) => c.estadoNuevo === "EN_PREPARACION")?.fecha ?? pedido.fechaCreacion;
  const entregaEstimada = pedido.tiempoEstimadoMin != null
    ? new Date(new Date(desde).getTime() + pedido.tiempoEstimadoMin * 60_000).toISOString()
    : null;
  return {
    negocio,
    pedido: { numero: pedido.numero, codigo: pedido.codigo, fecha: pedido.fechaCreacion, origen: pedido.origen, tiempoEstimadoMin: pedido.tiempoEstimadoMin, entregaEstimada },
    cliente: completo ? { nombre: pedido.cliente.nombre, telefono: pedido.telefonoContacto, direccion: pedido.direccionEntrega } : null,
    lineas: lineas.map((l) => ({
      cantidad: l.cantidad,
      producto: l.nombreProducto,
      precioUnitario: completo ? l.precioUnitario : null,
      importe: completo ? l.importe : null,
      modificaciones: (l.modificaciones ?? []).map((m) => ({ ...m, precio: completo && m.tipo !== "SIN" && m.precio > 0 ? m.precio : null })),
    })),
    nota: pedido.nota,
    subtotal: completo ? pedido.subtotal : null,
    gastosEnvio: completo ? pedido.gastosEnvio : null,
    total: completo ? pedido.total : null,
    metodoPago: completo ? pedido.metodoPago : null,
  };
}

/** El ticket de prueba de ColaImpresion.ticketDePrueba (con "Salsa: Barbacoa / SIN Cebolla / + Bacon"). */
export function datosDePrueba(tipo: TipoTicket, negocio?: DatosTicket["negocio"]): DatosTicket {
  const completo = tipo === "COMPLETO";
  const ahora = new Date();
  const linea = (producto: string, precio: number, modificaciones: DatosTicket["lineas"][number]["modificaciones"] = []) =>
    ({ cantidad: 1, producto, precioUnitario: completo ? precio : null, importe: completo ? precio : null, modificaciones });
  return {
    negocio,
    pedido: { numero: 0, codigo: "PRUEBA", fecha: ahora.toISOString(), origen: "NEGOCIO", tiempoEstimadoMin: 20, entregaEstimada: new Date(ahora.getTime() + 20 * 60_000).toISOString() },
    cliente: completo ? { nombre: "Cliente de prueba", telefono: "600 000 000", direccion: "C/ Ejemplo 1" } : null,
    lineas: [
      linea("Hamburguesa clásica", 9.5, [
        { tipo: "OPCION", nombre: "Barbacoa", grupo: "Salsa" },
        { tipo: "SIN", nombre: "Cebolla" },
        { tipo: "EXTRA", nombre: "Bacon", precio: completo ? 1 : null },
      ]),
      linea("Hamburguesa clásica", 8.5),
      linea("Patatas fritas", 3),
      linea("Refresco", 2),
    ],
    nota: "Ticket de prueba de DeliFast Print",
    subtotal: completo ? 23 : null,
    gastosEnvio: completo ? 1.5 : null,
    total: completo ? 24.5 : null,
    metodoPago: completo ? "EFECTIVO" : null,
  };
}
