import type { CambioEstado, CategoriaCarta, EmpleadoNegocio, GrupoDeProducto, GrupoOpcionesNegocio, IncidenciaNegocio, EstadoPedido, FranjaHorario, IngredienteNegocio, LineaPedido, MetodoPago, MiNegocio, Modificacion, PedidoNegocio, Perfil, ProductoCarta, RepartidorNegocio, TipoIngrediente } from "../tipos";
import { PRIMER_ID_PEPE, codigoPedido, localidades, negocios, numeroPepe } from "./datos";

export { codigoPedido };

/**
 * Datos de ejemplo del panel del negocio: Hamburguesería Pepe (Osuna), con los pedidos del
 * prototipo de Figma (N01). Las horas son relativas a cuando se carga la página.
 */

const pepe = negocios.find((n) => n.nombre === "Hamburguesería Pepe")!;

/** Pedido de Pepe como lo devuelve la API: id global, número en el negocio y código. */
const refPepe = (id: number) => ({ id, numero: numeroPepe(id), codigo: codigoPedido(pepe.id, numeroPepe(id)) });

export const perfilNegocio: Perfil = {
  id: pepe.dueno!.id,
  nombre: "Pepe García",
  email: pepe.dueno!.email,
  telefono: "655 112 233",
  rol: "NEGOCIO",
  negocioId: pepe.id,
  esDueno: true,
};

export const repartidores: RepartidorNegocio[] = [
  { id: "00000000-0000-4000-8000-000000000201", nombre: "Marta Díaz", email: "marta@hamburgueseriapepe.es", telefono: "655 333 444", activo: true, disponible: true, pedidosEnReparto: 0, repartosHoy: 4 },
  { id: "00000000-0000-4000-8000-000000000202", nombre: "Juan Torres", email: "juan@hamburgueseriapepe.es", telefono: "655 111 222", activo: true, disponible: true, pedidosEnReparto: 0, repartosHoy: 5 },
  { id: "00000000-0000-4000-8000-000000000203", nombre: "Sergio Ortega", email: "sergio@hamburgueseriapepe.es", telefono: "655 555 666", activo: false, disponible: false, pedidosEnReparto: 0, repartosHoy: 0 },
];

/** Personas del negocio de N04: el dueño y dos empleados. */
export const empleados: EmpleadoNegocio[] = [
  { id: pepe.dueno!.id, nombre: "Pepe García", email: pepe.dueno!.email, telefono: "655 112 233", esDueno: true, activo: true },
  { id: "00000000-0000-4000-8000-000000000211", nombre: "Ana Moreno", email: "ana@hamburgueseriapepe.es", telefono: "622 418 903", esDueno: false, activo: true },
  { id: "00000000-0000-4000-8000-000000000212", nombre: "Luis Castro", email: "luis@hamburgueseriapepe.es", telefono: null, esDueno: false, activo: true },
];

export const perfilRepartidor: Perfil = {
  id: repartidores[1]!.id,
  nombre: repartidores[1]!.nombre,
  email: repartidores[1]!.email,
  telefono: repartidores[1]!.telefono,
  rol: "REPARTIDOR",
  negocioId: pepe.id,
  esDueno: false,
};

/** Horario de N07: lunes cerrado; partido el resto, hasta medianoche viernes y sábado. */
const horarios: FranjaHorario[] = [2, 3, 4, 5, 6, 7].flatMap((dia) => [
  { dia, apertura: "12:30", cierre: dia >= 6 ? "16:30" : "16:00" },
  { dia, apertura: "20:00", cierre: dia === 5 || dia === 6 ? "00:00" : "23:30" },
]);

export const miNegocio: MiNegocio = {
  id: pepe.id,
  nombre: pepe.nombre,
  descripcion: "Hamburguesas caseras con pan de obrador.",
  localidad: localidades.find((l) => l.nombre === "Osuna")!,
  direccion: "C/ Sevilla 24",
  telefono: "955 820 123",
  logoUrl: null,
  gastosEnvio: 1.5,
  pedidoMinimo: 10,
  horarios,
  abierto: true,
  abiertoManual: true,
  pedidosHoy: 8, // los de antes, ya entregados; abajo se suman los del tablero
};

let siguienteProducto = 1;
const categoria = (id: number, nombre: string, productos: [nombre: string, descripcion: string, precio: number, disponible?: boolean][]): CategoriaCarta => ({
  id,
  nombre,
  orden: id,
  productos: productos.map(([nombre, descripcion, precio, disponible = true]) => ({
    id: siguienteProducto++, categoriaId: id, nombre, descripcion, precio, fotoUrl: null, disponible,
  })),
});

/** Carta de N03: 5 categorías y 20 productos. */
export const carta: CategoriaCarta[] = [
  categoria(1, "Hamburguesas", [
    ["Hamburguesa clásica", "Ternera, queso, lechuga y tomate", 6.5],
    ["Hamburguesa doble", "Doble de ternera, doble de queso y bacon", 8.9],
    ["Hamburguesa de pollo", "Pollo crujiente, lechuga y mayonesa", 6.9],
    ["Hamburguesa vegetal", "Burger de garbanzos y verduras asadas", 7.2, false],
    ["Menú DeliFast", "Hamburguesa clásica, patatas y bebida", 8.5],
    ["Hamburguesa infantil", "Ternera y queso, tamaño pequeño", 4.9],
  ]),
  categoria(2, "Bocadillos", [
    ["Bocadillo de lomo", "Lomo a la plancha con pimientos", 5.5],
    ["Bocadillo de calamares", "Calamares fritos con alioli", 6],
    ["Serranito", "Lomo, jamón serrano y pimiento frito", 6.2],
    ["Bocadillo vegetal", "Lechuga, tomate, huevo y mayonesa", 4.5],
  ]),
  categoria(3, "Patatas y entrantes", [
    ["Patatas fritas", "Ración de patatas caseras", 2.8],
    ["Aros de cebolla", "8 unidades con salsa barbacoa", 3.5],
    ["Nuggets (6 uds.)", "Pollo empanado con salsa a elegir", 4.2],
  ]),
  categoria(4, "Bebidas", [
    ["Refresco de cola", "Lata de 33 cl", 1.7],
    ["Refresco de naranja", "Lata de 33 cl", 1.7],
    ["Agua mineral", "Botella de 50 cl", 1.2],
    ["Cerveza", "Botellín de 33 cl", 1.9],
    ["Zumo de naranja", "Natural, 25 cl", 2.5],
  ]),
  categoria(5, "Postres", [
    ["Tarta de queso", "Casera, con mermelada de frutos rojos", 3.8],
    ["Brownie", "Con nueces y bola de helado", 4],
  ]),
];

/** Catálogo de ingredientes (v0.19.0). `productosBase`/`productosExtra` se calculan al responder. */
export type IngredienteSimulado = Omit<IngredienteNegocio, "productosBase" | "productosExtra"> & { activo: boolean };
let siguienteIngrediente = 1;
const ing = (nombre: string, precioExtra: number | null = null, disponible = true): IngredienteSimulado =>
  ({ id: siguienteIngrediente++, nombre, precioExtra, disponible, activo: true });
export const ingredientes: IngredienteSimulado[] = [
  ing("Lechuga"), ing("Tomate"), ing("Cebolla"), ing("Queso", 0.7), ing("Mayonesa"), ing("Huevo"),
  ing("Bacon", 1), ing("Huevo frito", 0.8), ing("Jalapeños", 0.6, false), ing("Pimientos"),
  ing("Barbacoa"), ing("Ketchup"), ing("Mostaza miel"),
];
export const siguienteIdIngrediente = () => siguienteIngrediente++;

/** Ingredientes de cada producto, en su orden: id del producto → [id ingrediente, tipo]. */
export const ingredientesDeProducto = new Map<number, { ingredienteId: number; tipo: TipoIngrediente }[]>();
function ponerIngredientes(producto: string, baseNombres: string[], extrasNombres: string[]) {
  const p = carta.flatMap((c) => c.productos).find((x) => x.nombre === producto)!;
  const id = (n: string) => ingredientes.find((i) => i.nombre === n)!.id;
  ingredientesDeProducto.set(p.id, [
    ...baseNombres.map((n) => ({ ingredienteId: id(n), tipo: "BASE" as const })),
    ...extrasNombres.map((n) => ({ ingredienteId: id(n), tipo: "EXTRA" as const })),
  ]);
}
ponerIngredientes("Hamburguesa clásica", ["Lechuga", "Tomate", "Cebolla", "Queso"], ["Bacon", "Huevo frito"]);
ponerIngredientes("Hamburguesa doble", ["Queso", "Bacon", "Cebolla"], ["Huevo frito", "Jalapeños"]);
ponerIngredientes("Hamburguesa de pollo", ["Lechuga", "Mayonesa"], ["Bacon", "Queso"]);
ponerIngredientes("Menú DeliFast", ["Lechuga", "Tomate", "Cebolla", "Queso"], ["Bacon"]);
ponerIngredientes("Bocadillo de lomo", ["Pimientos"], ["Queso", "Bacon"]);
ponerIngredientes("Bocadillo vegetal", ["Lechuga", "Tomate", "Huevo", "Mayonesa"], []);

/** Grupos de opciones (v0.20.0): opciones = ingredientes del catálogo con su suplemento. */
export type GrupoSimulado = Omit<GrupoOpcionesNegocio, "opciones" | "productos"> & {
  opciones: { ingredienteId: number; suplemento: number }[];
  activo: boolean;
};
let siguienteGrupo = 1;
export const siguienteIdGrupo = () => siguienteGrupo++;
const grupo = (nombre: string, minimo: number, maximo: number, gratis: number, opciones: [string, number][]): GrupoSimulado => ({
  id: siguienteGrupo++, nombre, minimo, maximo, gratis, activo: true,
  opciones: opciones.map(([n, suplemento]) => ({ ingredienteId: ingredientes.find((i) => i.nombre === n)!.id, suplemento })),
});
export const grupos: GrupoSimulado[] = [
  grupo("Salsa", 1, 1, 0, [["Mayonesa", 0], ["Barbacoa", 0], ["Ketchup", 0], ["Mostaza miel", 0.3]]),
  grupo("Toppings", 0, 2, 1, [["Bacon", 1], ["Huevo frito", 0.8], ["Jalapeños", 0.6], ["Queso", 0.7]]),
];
/** Grupos de cada producto, en su orden: id del producto → ids de grupo. */
export const gruposDeProducto = new Map<number, number[]>();
function ponerGrupos(producto: string, nombres: string[]) {
  const p = carta.flatMap((c) => c.productos).find((x) => x.nombre === producto)!;
  gruposDeProducto.set(p.id, nombres.map((n) => grupos.find((g) => g.nombre === n)!.id));
}
ponerGrupos("Nuggets (6 uds.)", ["Salsa"]);
ponerGrupos("Hamburguesa de pollo", ["Salsa"]);
ponerGrupos("Hamburguesa clásica", ["Toppings"]);

/** El grupo como lo ve quien pide: opciones con su nombre y disponibilidad. */
export function grupoDeProducto(g: GrupoSimulado): GrupoDeProducto {
  const opciones = g.opciones
    .map((o) => ({ o, i: ingredientes.find((x) => x.id === o.ingredienteId && x.activo) }))
    .filter((x) => x.i)
    .map(({ o, i }) => ({ ingredienteId: i!.id, nombre: i!.nombre, suplemento: o.suplemento, disponible: i!.disponible }));
  return { id: g.id, nombre: g.nombre, minimo: g.minimo, maximo: g.maximo, gratis: g.gratis, opciones };
}

/** El grupo para N03d, con cuántos productos (no borrados) lo usan. */
export function grupoApi(g: GrupoSimulado): GrupoOpcionesNegocio {
  const productos = carta.flatMap((c) => c.productos).filter((p) => gruposDeProducto.get(p.id)?.includes(g.id)).length;
  return { ...grupoDeProducto(g), productos };
}

/** El producto como lo devuelve la API: con sus ingredientes (base y después extras) y sus grupos. */
export function conIngredientes(p: ProductoCarta): ProductoCarta {
  const lista = (ingredientesDeProducto.get(p.id) ?? [])
    .map((e) => ({ e, i: ingredientes.find((x) => x.id === e.ingredienteId && x.activo) }))
    .filter((x) => x.i)
    .map(({ e, i }) => ({ ingredienteId: i!.id, nombre: i!.nombre, tipo: e.tipo, precioExtra: i!.precioExtra, disponible: i!.disponible }));
  const susGrupos = (gruposDeProducto.get(p.id) ?? [])
    .map((id) => grupos.find((g) => g.id === id && g.activo))
    .filter((g): g is GrupoSimulado => !!g)
    .map(grupoDeProducto);
  return { ...p, ingredientes: [...lista.filter((x) => x.tipo === "BASE"), ...lista.filter((x) => x.tipo === "EXTRA")], grupos: susGrupos };
}

/** El ingrediente con cuántos productos (no borrados) lo usan. */
export function ingredienteApi(i: IngredienteSimulado): IngredienteNegocio {
  const usos = (tipo: TipoIngrediente) =>
    carta.flatMap((c) => c.productos).filter((p) => ingredientesDeProducto.get(p.id)?.some((e) => e.ingredienteId === i.id && e.tipo === tipo)).length;
  return { id: i.id, nombre: i.nombre, precioExtra: i.precioExtra, disponible: i.disponible, productosBase: usos("BASE"), productosExtra: usos("EXTRA") };
}

const CARTA: Record<string, number> = Object.fromEntries(carta.flatMap((c) => c.productos.map((p) => [p.nombre, p.precio])));

export const GASTOS_ENVIO = 1.5;
const redondear = (n: number) => Math.round(n * 100) / 100;

export function lineas(...productos: [cantidad: number, nombre: string][]): LineaPedido[] {
  return productos.map(([cantidad, nombre]) => ({
    nombreProducto: nombre,
    precioUnitario: CARTA[nombre]!,
    cantidad,
    importe: redondear(CARTA[nombre]! * cantidad),
  }));
}

/** Copia en la línea los cambios elegidos (como el backend): "sin" a 0 € y extras sumados al precio. */
export function conCambios(linea: LineaPedido, sin: string[], extras: string[]): LineaPedido {
  const precio = (n: string) => ingredientes.find((i) => i.nombre === n)!.precioExtra ?? 0;
  const modificaciones: Modificacion[] = [
    ...sin.map((n) => ({ tipo: "SIN" as const, ingredienteId: ingredientes.find((i) => i.nombre === n)!.id, nombre: n, precio: 0 })),
    ...extras.map((n) => ({ tipo: "EXTRA" as const, ingredienteId: ingredientes.find((i) => i.nombre === n)!.id, nombre: n, precio: precio(n) })),
  ];
  const precioUnitario = redondear(linea.precioUnitario + extras.reduce((s, n) => s + precio(n), 0));
  return { ...linea, precioUnitario, importe: redondear(precioUnitario * linea.cantidad), modificaciones };
}

/** Añade al principio de la línea una opción elegida (v0.20.0), como "Salsa: Barbacoa". */
export function conOpcion(linea: LineaPedido, nombreGrupo: string, opcion: string): LineaPedido {
  const g = grupos.find((x) => x.nombre === nombreGrupo)!;
  const i = ingredientes.find((x) => x.nombre === opcion)!;
  const precio = g.opciones.find((o) => o.ingredienteId === i.id)?.suplemento ?? 0;
  const precioUnitario = redondear(linea.precioUnitario + precio);
  const modificaciones: Modificacion[] = [{ tipo: "OPCION", grupo: g.nombre, ingredienteId: i.id, nombre: i.nombre, precio }, ...(linea.modificaciones ?? [])];
  return { ...linea, precioUnitario, importe: redondear(precioUnitario * linea.cantidad), modificaciones };
}

const haceMin = (min: number, base = Date.now()) => new Date(base - min * 60_000).toISOString();

/**
 * Historial coherente con el estado: RECIBIDO al crear y un cambio por cada paso. Los pedidos
 * por teléfono (`creadoPor`) empiezan ya en EN_PREPARACION, creados por esa persona del negocio.
 */
function historial(estado: EstadoPedido, creadoHaceMin: number, cliente: string, repartidor?: string, creadoPor?: string): CambioEstado[] {
  const pasos: [EstadoPedido, number, string][] = [creadoPor ? ["EN_PREPARACION", 0, creadoPor] : ["RECIBIDO", 0, cliente]];
  const orden: EstadoPedido[] = ["EN_PREPARACION", "LISTO", "EN_REPARTO"];
  const autores = ["Pepe García", "Ana Moreno", repartidor ? "Pepe García" : "Ana Moreno"];
  const hasta = orden.indexOf(estado);
  for (let i = creadoPor ? 1 : 0; i <= hasta; i++) pasos.push([orden[i]!, Math.round(((i + 1) * creadoHaceMin) / (hasta + 2)), autores[i]!]);
  return pasos.map(([nuevo, tras, autor], i) => ({
    estadoAnterior: i === 0 ? null : pasos[i - 1]![0],
    estadoNuevo: nuevo,
    fecha: haceMin(creadoHaceMin - tras),
    autor,
  }));
}

let siguienteId = PRIMER_ID_PEPE + 150; // tras los 150 pedidos del histórico

export function crearPedido(d: {
  cliente: string;
  estado: EstadoPedido;
  haceMin: number;
  pago: MetodoPago;
  lineas: LineaPedido[];
  direccion: string;
  telefono: string;
  nota?: string;
  tiempo?: number;
  repartidor?: RepartidorNegocio;
  /** Pedido por teléfono (origen NEGOCIO, RF-32): quién lo creó. */
  creadoPor?: string;
}): PedidoNegocio {
  const id = siguienteId++;
  const subtotal = redondear(d.lineas.reduce((s, l) => s + l.importe, 0));
  const hist = historial(d.estado, d.haceMin, d.cliente, d.repartidor?.nombre, d.creadoPor);
  return {
    ...refPepe(id),
    estado: d.estado,
    origen: d.creadoPor ? "NEGOCIO" : "APP",
    fechaCreacion: haceMin(d.haceMin),
    cliente: { nombre: d.cliente },
    creadoPor: d.creadoPor ?? null,
    direccionEntrega: d.direccion,
    telefonoContacto: d.telefono,
    metodoPago: d.pago,
    nota: d.nota ?? null,
    lineas: d.lineas,
    subtotal,
    gastosEnvio: GASTOS_ENVIO,
    total: redondear(subtotal + GASTOS_ENVIO),
    tiempoEstimadoMin: d.estado === "RECIBIDO" || d.creadoPor ? null : (d.tiempo ?? 25),
    motivoRechazo: null,
    reparto: d.repartidor
      ? { id: id + 5000, repartidor: { id: d.repartidor.id, nombre: d.repartidor.nombre }, fechaAsignacion: hist.at(-1)!.fecha, fechaEntrega: null }
      : null,
    historial: hist,
  };
}

/** Marca como ENTREGADO un pedido EN_REPARTO, hace `haceMinutos`. */
function entregado(p: PedidoNegocio, haceMinutos: number): PedidoNegocio {
  const fecha = haceMin(haceMinutos);
  p.historial.push({ estadoAnterior: "EN_REPARTO", estadoNuevo: "ENTREGADO", fecha, autor: p.reparto!.repartidor.nombre });
  p.estado = "ENTREGADO";
  p.reparto!.fechaEntrega = fecha;
  return p;
}

const juan = repartidores[1]!;
juan.pedidosEnReparto = 2;
juan.repartosHoy++;

export const pedidos: PedidoNegocio[] = [
  crearPedido({ cliente: "Rafael Gómez", estado: "EN_REPARTO", haceMin: 33, pago: "TARJETA", lineas: lineas([1, "Hamburguesa de pollo"], [1, "Patatas fritas"]), direccion: "C/ Sevilla 41 · Osuna", telefono: "611 204 587", repartidor: juan }),
  crearPedido({ cliente: "José Martín", estado: "EN_PREPARACION", haceMin: 24, pago: "TARJETA", lineas: lineas([3, "Hamburguesa clásica"], [3, "Patatas fritas"]), direccion: "C/ Granada 3 · Osuna", telefono: "690 331 742", tiempo: 35 }),
  crearPedido({ cliente: "Carmen Ruiz", estado: "LISTO", haceMin: 20, pago: "EFECTIVO", lineas: lineas([2, "Bocadillo de lomo"], [1, "Patatas fritas"], [2, "Refresco de cola"]), direccion: "C/ Carrera 12, 2º B · Osuna", telefono: "677 845 120" }),
  crearPedido({ cliente: "María López", estado: "EN_PREPARACION", haceMin: 15, pago: "EFECTIVO", lineas: lineas([1, "Hamburguesa doble"], [1, "Aros de cebolla"]), direccion: "Plaza Mayor 2 · Osuna", telefono: "654 778 019" }),
  crearPedido({ cliente: "Lucía Ramírez", estado: "RECIBIDO", haceMin: 8, pago: "EFECTIVO", lineas: lineas([2, "Hamburguesa clásica"], [1, "Patatas fritas"], [2, "Refresco de cola"]), direccion: "C/ Asistente 17 · Osuna", telefono: "698 120 455" }),
  crearPedido({ cliente: "Antonio Pérez", estado: "RECIBIDO", haceMin: 3, pago: "TARJETA", lineas: [conCambios(lineas([1, "Menú DeliFast"])[0]!, ["Cebolla"], ["Bacon"]), conOpcion(lineas([1, "Nuggets (6 uds.)"])[0]!, "Salsa", "Barbacoa"), ...lineas([1, "Refresco de cola"])], direccion: "Av. de la Constitución 8, 1º A · Osuna", telefono: "612 345 678", nota: "Llamar al timbre, por favor." }),
  // Ya entregado hoy por Juan (sale en "Entregados" de su vista). Va al final para no mover los números de N01.
  // Pedido por teléfono (RF-32) ya en reparto con Juan: etiqueta "Teléfono" en N01, R01 y R07.
  crearPedido({ cliente: "Pablo Ruiz", estado: "EN_REPARTO", haceMin: 28, pago: "TARJETA", lineas: lineas([1, "Hamburguesa clásica"], [1, "Patatas fritas"]), direccion: "C/ Gordillo 5 · Osuna", telefono: "688 201 334", repartidor: juan, creadoPor: "Pepe García" }),
  entregado(crearPedido({ cliente: "Inés Campos", estado: "EN_REPARTO", haceMin: 80, pago: "EFECTIVO", lineas: lineas([1, "Serranito"], [1, "Cerveza"]), direccion: "C/ San Agustín 6 · Osuna", telefono: "633 120 974", repartidor: juan }), 52),
];

/** Pedidos que el simulador "recibe" mientras la página está abierta (Realtime simulado). */
export const pedidosEntrantes: Parameters<typeof crearPedido>[0][] = [
  { cliente: "Elena Navarro", estado: "RECIBIDO", haceMin: 0, pago: "TARJETA", lineas: lineas([2, "Menú DeliFast"], [2, "Refresco de cola"]), direccion: "C/ San Pedro 9 · Osuna", telefono: "625 908 311", nota: "Llamar al timbre del 2º." },
  { cliente: "Francisco Ortiz", estado: "RECIBIDO", haceMin: 0, pago: "EFECTIVO", lineas: lineas([1, "Hamburguesa doble"], [1, "Patatas fritas"], [1, "Nuggets (6 uds.)"]), direccion: "C/ Alpechín 4 · Osuna", telefono: "689 457 002" },
  { cliente: "Rosa Jiménez", estado: "RECIBIDO", haceMin: 0, pago: "TARJETA", lineas: lineas([1, "Bocadillo de lomo"], [1, "Aros de cebolla"]), direccion: "C/ Sevilla 12 · Osuna", telefono: "601 222 739" },
];

miNegocio.pedidosHoy += pedidos.length - 1; // el entregado ya está entre los 8

/** Incidencias de N05 (pedidos ya entregados de hoy). */
export const incidenciasNegocio: IncidenciaNegocio[] = [
  {
    id: 4, tipo: "CLIENTE_AUSENTE", estado: "ABIERTA", origen: "REPARTIDOR",
    descripcion: "He llamado dos veces y no contesta. Espero 5 minutos en la puerta.", respuesta: null,
    fechaCreacion: haceMin(45), fechaResolucion: null, autor: { nombre: "Juan Torres" },
    pedido: { ...refPepe(1036), total: 12.4, metodoPago: "EFECTIVO", cliente: { nombre: "María López", telefono: "612 987 654" } },
  },
  {
    id: 3, tipo: "FALTA_PRODUCTO", estado: "ABIERTA", origen: "CLIENTE",
    descripcion: "Faltan las patatas del menú.", respuesta: null,
    fechaCreacion: haceMin(67), fechaResolucion: null, autor: { nombre: "Pablo Ruiz" },
    pedido: { ...refPepe(1031), total: 17.6, metodoPago: "TARJETA", cliente: { nombre: "Pablo Ruiz", telefono: "688 201 334" } },
  },
  {
    id: 2, tipo: "PRODUCTO_MAL_ESTADO", estado: "RESUELTA", origen: "CLIENTE",
    descripcion: "El pedido llegó frío.", respuesta: "Lo sentimos. Te devolvemos el importe de las hamburguesas.",
    fechaCreacion: haceMin(110), fechaResolucion: haceMin(80), autor: { nombre: "Elena Vega" },
    pedido: { ...refPepe(1027), total: 21.9, metodoPago: "TARJETA", cliente: { nombre: "Elena Vega", telefono: "699 410 822" } },
  },
];

/**
 * Incidencia que el repartidor "comunica" a los 40 s de abrir el panel (simulador): sirve para ver
 * el aviso sonoro, el punto rojo de la campana y el icono en la tarjeta del pedido en reparto.
 */
let incidenciaProgramada = false;
export function programarIncidenciaSimulada() {
  if (incidenciaProgramada) return;
  incidenciaProgramada = true;
  setTimeout(() => {
    const pedido = pedidos.find((p) => p.estado === "EN_REPARTO" && p.reparto);
    if (!pedido) return;
    incidenciasNegocio.push({
      id: Math.max(0, ...incidenciasNegocio.map((i) => i.id)) + 1,
      tipo: "DIRECCION_INCORRECTA", estado: "ABIERTA", origen: "REPARTIDOR",
      descripcion: "En el número 41 no hay portal; el cliente no coge el teléfono.", respuesta: null,
      fechaCreacion: new Date().toISOString(), fechaResolucion: null, autor: { nombre: pedido.reparto!.repartidor.nombre },
      pedido: { id: pedido.id, codigo: pedido.codigo, numero: pedido.numero, total: pedido.total, metodoPago: pedido.metodoPago, cliente: { nombre: pedido.cliente.nombre, telefono: pedido.telefonoContacto } },
    });
  }, 40_000);
}
