import { textoCambios } from "@/lib/formato";
import type { CambioEstado, EstadoPedido, LineaPedido, MetodoPago, PedidoHistorico, PedidoHistoricoDetalle, PedidoNegocio, ResumenHistorico } from "../tipos";
import { incidencias, negocios, numeroPepe } from "./datos";
import { GASTOS_ENVIO, codigoPedido, incidenciasNegocio, lineas, miNegocio, pedidos, repartidores } from "./datosNegocio";

/**
 * Histórico de ejemplo (N11, A05): los pedidos de hoy del tablero más pedidos de los últimos
 * 45 días, generados con una semilla fija para que salgan siempre iguales. Hamburguesería Pepe
 * usa su carta; el resto de negocios, una carta genérica.
 */

/** Generador pseudoaleatorio con semilla (mulberry32). */
function aleatorio(semilla: number) {
  let a = semilla;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const azar = aleatorio(17);
const elegir = <T,>(lista: readonly T[]): T => lista[Math.floor(azar() * lista.length)]!;
const entero = (min: number, max: number) => min + Math.floor(azar() * (max - min + 1));
const redondear = (n: number) => Math.round(n * 100) / 100;

const NOMBRES = ["Laura", "Sergio", "Ana", "Jorge", "Lucía", "Elena", "Pablo", "Raúl", "Irene", "Carmen", "David", "Marta", "Álvaro", "Rocío", "Manuel", "Paula", "Javier", "Cristina", "Antonio", "Nuria"];
const APELLIDOS = ["Gómez", "Martín", "Ruiz", "Pérez", "Navarro", "Vega", "Moreno", "Castro", "Gil", "López", "Sánchez", "Romero", "Torres", "Domínguez", "Rubio"];
const CALLES = ["C/ Carrera", "C/ Sevilla", "C/ San Pedro", "C/ Gordillo", "Av. de la Constitución", "C/ Granada", "C/ Asistente", "Plaza Mayor", "C/ Alpechín", "C/ Écija"];
const EMPLEADOS = ["Pepe García", "Ana Moreno", "Luis Castro"];
const MOTIVOS = ["Nos hemos quedado sin pan de hamburguesa.", "No llegamos a esa dirección a esta hora.", "Cocina saturada, no podemos atenderlo a tiempo."];

const PRODUCTOS_PEPE: [number, string][][] = [
  [[1, "Menú DeliFast"], [1, "Refresco de cola"]],
  [[2, "Hamburguesa clásica"], [1, "Patatas fritas"], [2, "Refresco de cola"]],
  [[1, "Hamburguesa doble"], [1, "Aros de cebolla"]],
  [[1, "Serranito"], [1, "Cerveza"]],
  [[2, "Menú DeliFast"], [1, "Tarta de queso"]],
  [[1, "Hamburguesa de pollo"], [1, "Nuggets (6 uds.)"], [1, "Agua mineral"]],
  [[3, "Hamburguesa clásica"], [3, "Patatas fritas"]],
  [[1, "Bocadillo de calamares"], [1, "Patatas fritas"], [1, "Refresco de naranja"]],
];
const GENERICOS: [string, number][] = [["Menú del día", 9.5], ["Ración especial", 7.8], ["Plato combinado", 8.9], ["Bebida", 1.8], ["Postre casero", 3.5]];

const telefono = () => `6${entero(0, 9)}${entero(0, 9)} ${entero(100, 999)} ${entero(100, 999)}`;
const cliente = () => `${elegir(NOMBRES)} ${elegir(APELLIDOS)}`;

/** Fecha de hace `dias` días a una hora de comida o de cena (hora del navegador). */
function momento(dias: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  const cena = azar() < 0.55;
  d.setHours(cena ? entero(20, 22) : entero(13, 15), entero(0, 59), 0, 0);
  return d;
}

const tras = (base: Date, min: number) => new Date(base.getTime() + min * 60_000).toISOString();

type Pasado = { pedido: PedidoNegocio; negocioId: number };

function pasado(d: {
  id: number;
  /** Número consecutivo del pedido dentro de su negocio (contrato v0.12.0). */
  numero: number;
  negocioId: number;
  fecha: Date;
  lineas: LineaPedido[];
  gastosEnvio: number;
  localidad: string;
  repartidores: string[];
  cliente?: string;
  telefono?: string;
  /** Pedidos con incidencia (N05): entregados y hechos desde la app. */
  conIncidencia?: boolean;
}): Pasado {
  const r = azar();
  const estado: EstadoPedido = d.conIncidencia ? "ENTREGADO" : r < 0.04 ? "CANCELADO" : r < 0.08 ? "RECHAZADO" : "ENTREGADO";
  const porTelefono = !d.conIncidencia && estado === "ENTREGADO" && azar() < 0.16;
  const nombre = d.cliente ?? cliente();
  const empleado = elegir(EMPLEADOS);
  const pago: MetodoPago = azar() < 0.6 ? "TARJETA" : "EFECTIVO";
  const repartidor = elegir(d.repartidores);
  const historial: CambioEstado[] = [];
  const paso = (nuevo: EstadoPedido, min: number, autor: string) =>
    historial.push({ estadoAnterior: historial.at(-1)?.estadoNuevo ?? null, estadoNuevo: nuevo, fecha: tras(d.fecha, min), autor });

  if (porTelefono) paso("EN_PREPARACION", 0, empleado);
  else paso("RECIBIDO", 0, nombre);
  if (estado === "CANCELADO") paso("CANCELADO", 3, nombre);
  if (estado === "RECHAZADO") paso("RECHAZADO", 2, empleado);
  if (estado === "ENTREGADO") {
    if (!porTelefono) paso("EN_PREPARACION", 2, empleado);
    paso("LISTO", 16, empleado);
    paso("EN_REPARTO", 19, empleado);
    paso("ENTREGADO", 19 + entero(8, 20), repartidor);
  }
  const subtotal = redondear(d.lineas.reduce((s, l) => s + l.importe, 0));
  const reparto = historial.find((c) => c.estadoNuevo === "EN_REPARTO");
  return {
    negocioId: d.negocioId,
    pedido: {
      id: d.id,
      codigo: codigoPedido(d.negocioId, d.numero),
      numero: d.numero,
      estado,
      origen: porTelefono ? "NEGOCIO" : "APP",
      fechaCreacion: d.fecha.toISOString(),
      cliente: { nombre },
      creadoPor: porTelefono ? empleado : null,
      direccionEntrega: `${elegir(CALLES)} ${entero(1, 40)} · ${d.localidad}`,
      telefonoContacto: d.telefono ?? telefono(),
      metodoPago: pago,
      nota: azar() < 0.15 ? "Sin cebolla, por favor." : null,
      lineas: d.lineas,
      subtotal,
      gastosEnvio: d.gastosEnvio,
      total: redondear(subtotal + d.gastosEnvio),
      tiempoEstimadoMin: porTelefono || estado !== "ENTREGADO" ? null : elegir([15, 25, 35]),
      motivoRechazo: estado === "RECHAZADO" ? elegir(MOTIVOS) : null,
      reparto: reparto
        ? { id: d.id + 50_000, repartidor: { id: `rep-${repartidor}`, nombre: repartidor }, fechaAsignacion: reparto.fecha, fechaEntrega: historial.at(-1)!.fecha }
        : null,
      historial,
    },
  };
}

const pepe = negocios.find((n) => n.id === miNegocio.id)!;

/** Pedidos de las incidencias de N05, con su cliente y su repartidor, para que el detalle cuadre. */
const conIncidencia = new Map(incidenciasNegocio.map((i) => [i.pedido.id, i]));

const pasadosPepe: Pasado[] = Array.from({ length: 150 }, (_, i) => {
  const id = 1037 - i;
  const incidencia = conIncidencia.get(id);
  const conocido = incidencia?.pedido.cliente;
  return pasado({
    id,
    numero: numeroPepe(id),
    negocioId: pepe.id,
    fecha: momento(Math.floor(i / 3.4) + 1), // hoy solo están los del tablero
    lineas: lineas(...elegir(PRODUCTOS_PEPE)),
    gastosEnvio: GASTOS_ENVIO,
    localidad: pepe.localidad.nombre,
    repartidores: incidencia?.origen === "REPARTIDOR" && incidencia.autor ? [incidencia.autor.nombre] : repartidores.filter((r) => r.activo).map((r) => r.nombre),
    cliente: conocido?.nombre,
    telefono: conocido?.telefono,
    conIncidencia: !!incidencia,
  });
});

/**
 * Pedidos del resto de negocios. Como en producción, el id es global (por orden de llegada entre
 * todos los negocios) y el número es consecutivo dentro de cada negocio, desde el 1.
 */
const pedidosOtros = negocios
  .filter((n) => n.activo && n.id !== pepe.id)
  .flatMap((n) => Array.from({ length: entero(20, 40) }, () => ({ n, fecha: momento(entero(1, 44)) })))
  .sort((a, b) => a.fecha.getTime() - b.fecha.getTime());
const ultimoNumero = new Map<number, number>();
const pasadosOtros: Pasado[] = pedidosOtros.map(({ n, fecha }, i) => {
  const numero = (ultimoNumero.get(n.id) ?? 0) + 1;
  ultimoNumero.set(n.id, numero);
  const elegidos = [elegir(GENERICOS), elegir(GENERICOS)];
  return pasado({
    id: 2000 + i,
    numero,
    negocioId: n.id,
    fecha,
    lineas: elegidos.map(([nombre, precio]) => {
      const cantidad = entero(1, 2);
      return { nombreProducto: nombre, precioUnitario: precio, cantidad, importe: redondear(precio * cantidad) };
    }),
    gastosEnvio: 1.5,
    localidad: n.localidad.nombre,
    repartidores: ["Repartidor 1", "Repartidor 2"].map((r) => `${r} · ${n.nombre.split(" ")[0]}`),
  });
});

/** Todos los pedidos del histórico con su negocio: los del tablero (en vivo) y los pasados. */
export function todosLosPedidos(): Pasado[] {
  return [...pedidos.map((pedido) => ({ pedido, negocioId: pepe.id })), ...pasadosPepe, ...pasadosOtros];
}

export function aFila({ pedido: p, negocioId }: Pasado): PedidoHistorico {
  const n = negocios.find((x) => x.id === negocioId)!;
  return {
    id: p.id,
    codigo: p.codigo,
    numero: p.numero,
    fechaCreacion: p.fechaCreacion,
    estado: p.estado,
    origen: p.origen,
    negocio: { id: n.id, nombre: n.nombre, localidad: n.localidad.nombre },
    cliente: p.cliente.nombre,
    telefonoContacto: p.telefonoContacto,
    metodoPago: p.metodoPago,
    unidades: p.lineas.reduce((s, l) => s + l.cantidad, 0),
    total: p.total,
    repartidor: p.reparto?.repartidor.nombre ?? null,
    fechaEntrega: p.reparto?.fechaEntrega ?? null,
  };
}

export function aDetalle({ pedido, negocioId }: Pasado): PedidoHistoricoDetalle {
  const n = negocios.find((x) => x.id === negocioId)!;
  const deEsteNegocio = negocioId === pepe.id
    ? incidenciasNegocio
      .filter((i) => i.pedido.id === pedido.id)
      .map((i) => ({ id: i.id, tipo: i.tipo, estado: i.estado, origen: i.origen, descripcion: i.descripcion, respuesta: i.respuesta, autor: i.autor?.nombre ?? null, fechaCreacion: i.fechaCreacion, fechaResolucion: i.fechaResolucion }))
    : incidencias
      .filter((i) => i.pedido.id === pedido.id && i.negocio.id === negocioId)
      .map((i) => ({ id: i.id, tipo: i.tipo, estado: i.estado, origen: i.origen, descripcion: i.descripcion, respuesta: i.respuesta, autor: null, fechaCreacion: i.fechaCreacion, fechaResolucion: i.fechaResolucion }));
  return {
    negocio: { id: n.id, nombre: n.nombre, localidad: n.localidad.nombre, telefono: n.telefono },
    pedido,
    incidencias: deEsteNegocio.sort((a, b) => a.fechaCreacion.localeCompare(b.fechaCreacion)),
  };
}

const ZONA = "Europe/Madrid";
const dia = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date(iso));

/** Aplica los filtros y el orden de la query, como el backend. */
export function filtrar(lista: Pasado[], q: URLSearchParams): Pasado[] {
  const texto = q.get("texto")?.trim().toLowerCase();
  const estados = q.getAll("estado");
  const soloAceptados = q.get("soloAceptados") === "true";
  const { desde, hasta, origen, metodoPago, repartidorId, negocioId, localidadId } = Object.fromEntries(q);
  const repartidor = repartidorId ? repartidores.find((r) => r.id === repartidorId)?.nombre : undefined;
  const filtrados = lista.filter(({ pedido: p, negocioId: nId }) => {
    const n = negocios.find((x) => x.id === nId)!;
    if (desde && dia(p.fechaCreacion) < desde) return false;
    if (hasta && dia(p.fechaCreacion) > hasta) return false;
    if (estados.length && !estados.includes(p.estado)) return false;
    if (soloAceptados && (p.estado === "CANCELADO" || p.estado === "RECHAZADO")) return false;
    if (origen && p.origen !== origen) return false;
    if (metodoPago && p.metodoPago !== metodoPago) return false;
    if (repartidorId && p.reparto?.repartidor.nombre !== repartidor) return false;
    if (negocioId && nId !== Number(negocioId)) return false;
    if (localidadId && n.localidad.id !== Number(localidadId)) return false;
    // Como el backend: "42" o "#42" buscan también el pedido nº 42 de cada negocio.
    const numero = /^#?\s*\d+$/.test(texto ?? "") ? Number(texto!.replace(/\D/g, "")) : null;
    if (texto && p.numero !== numero && ![p.codigo, p.cliente.nombre, p.telefonoContacto].some((c) => c.toLowerCase().includes(texto))) return false;
    return true;
  });
  const orden = q.get("orden") ?? "FECHA_DESC";
  const porFecha = (a: Pasado, b: Pasado) => b.pedido.fechaCreacion.localeCompare(a.pedido.fechaCreacion);
  return filtrados.sort((a, b) => {
    if (orden === "FECHA_ASC") return -porFecha(a, b);
    if (orden === "TOTAL_DESC") return b.pedido.total - a.pedido.total || porFecha(a, b);
    if (orden === "TOTAL_ASC") return a.pedido.total - b.pedido.total || porFecha(a, b);
    return porFecha(a, b);
  });
}

export function resumir(lista: Pasado[]): ResumenHistorico {
  const entregados = lista.filter((x) => x.pedido.estado === "ENTREGADO");
  const suma = (l: Pasado[]) => redondear(l.reduce((s, x) => s + x.pedido.total, 0));
  const facturado = suma(entregados);
  return {
    pedidos: lista.length,
    pedidosApp: lista.filter((x) => x.pedido.origen === "APP").length,
    pedidosNegocio: lista.filter((x) => x.pedido.origen === "NEGOCIO").length,
    entregados: entregados.length,
    facturado,
    facturadoEfectivo: suma(entregados.filter((x) => x.pedido.metodoPago === "EFECTIVO")),
    facturadoTarjeta: suma(entregados.filter((x) => x.pedido.metodoPago === "TARJETA")),
    ticketMedio: entregados.length ? redondear(facturado / entregados.length) : null,
    canceladosRechazados: lista.filter((x) => x.pedido.estado === "CANCELADO" || x.pedido.estado === "RECHAZADO").length,
  };
}

const TEXTO_ESTADO: Record<EstadoPedido, string> = {
  RECIBIDO: "Recibido", EN_PREPARACION: "En preparación", LISTO: "Listo", EN_REPARTO: "En reparto", ENTREGADO: "Entregado", RECHAZADO: "Rechazado", CANCELADO: "Cancelado",
};

/** CSV como el del backend: UTF-8 con BOM, separador ";" y decimales con coma. */
export function csv(lista: Pasado[], { admin, porProducto }: { admin: boolean; porProducto: boolean }): string {
  const celda = (v: string | number | null | undefined) => {
    const t = v === null || v === undefined ? "" : typeof v === "number" ? v.toFixed(2).replace(".", ",") : v;
    return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const fechaHora = (iso: string) => {
    const f = new Date(iso);
    return [new Intl.DateTimeFormat("es-ES", { timeZone: ZONA, day: "2-digit", month: "2-digit", year: "numeric" }).format(f),
      new Intl.DateTimeFormat("es-ES", { timeZone: ZONA, hour: "2-digit", minute: "2-digit" }).format(f)];
  };
  const cabecera = [
    "Pedido", ...(admin ? ["Negocio", "Localidad"] : []), "Fecha", "Hora", "Cliente", "Teléfono", "Dirección", "Origen",
    ...(porProducto ? ["Producto", "Cambios", "Cantidad", "Precio unitario", "Importe"] : ["Unidades", "Subtotal", "Gastos de envío", "Total"]),
    "Pago", "Repartidor", "Estado",
  ];
  const filas = lista.flatMap((x) => {
    const p = x.pedido;
    const n = negocios.find((y) => y.id === x.negocioId)!;
    const [fecha, hora] = fechaHora(p.fechaCreacion);
    const comun = [p.codigo, ...(admin ? [n.nombre, n.localidad.nombre] : []), fecha, hora, p.cliente.nombre, p.telefonoContacto, p.direccionEntrega, p.origen === "NEGOCIO" ? "Teléfono" : "App"];
    const final = [p.metodoPago === "TARJETA" ? "Tarjeta" : "Efectivo", p.reparto?.repartidor.nombre ?? "", TEXTO_ESTADO[p.estado]];
    return porProducto
      ? p.lineas.map((l) => [...comun, l.nombreProducto, textoCambios(l.modificaciones, { conPrecio: false, separador: ", ", minusculas: true }), String(l.cantidad), l.precioUnitario, l.importe, ...final])
      : [[...comun, String(p.lineas.reduce((s, l) => s + l.cantidad, 0)), p.subtotal, p.gastosEnvio, p.total, ...final]];
  });
  return "\uFEFF" + [cabecera, ...filas].map((f) => f.map(celda).join(";")).join("\r\n") + "\r\n";
}
