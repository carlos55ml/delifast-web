import { rolDemoNavegador } from "@/lib/auth/demo";
import { TEXTO_TIPO_INCIDENCIA } from "@/lib/formato";
import { nombreExportacion } from "@/lib/nombreExportacion";
import type {
  AltaMiembro, AltaNegocio, DatosGrupoOpciones, DatosIngrediente, DatosMiembro, DatosMiNegocio, DatosNegocio, DatosProducto, LineaPedido, Modificacion, EstadoIncidencia, EstadoPedido, FranjaHorario, NegocioAdmin,
  MetodoPago, NuevoPedidoNegocio, PedidoNegocio, PerfilRepartidor, Problema, ProductoCarta, RepartoRepartidor, ResumenAdmin, TipoIncidencia,
} from "../tipos";
import { incidencias, localidades, negocios, repartidoresEnRuta } from "./datos";
import { estadisticasSimuladas } from "./estadisticas";
import { responderSoporte } from "./soporte";
import { actualizarImpresion, descartarTrabajos, encolarTrabajos, responderImpresion } from "./impresion";
import { aDetalle, aFila, csv, filtrar, resumir, todosLosPedidos } from "./historico";
import { carta, conIngredientes, crearPedido, empleados, grupoApi, grupos, gruposDeProducto, ingredienteApi, ingredientes, ingredientesDeProducto, siguienteIdGrupo, siguienteIdIngrediente, incidenciasNegocio, miNegocio, pedidos, perfilNegocio, perfilRepartidor, programarIncidenciaSimulada, repartidores } from "./datosNegocio";

/**
 * Simulador de la API (estilo MSW): responde en el navegador a las rutas del contrato
 * docs/api/openapi.yaml con los mismos cuerpos y códigos que dará el backend.
 */

const LATENCIA_MS = 250;
const esperar = () => new Promise((r) => setTimeout(r, LATENCIA_MS));

const json = (cuerpo: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json", ...headers } });

const problema = (status: number, detail: string, extra: Partial<Problema> = {}) =>
  new Response(JSON.stringify({ status, title: tituloPorEstado[status] ?? "Error", detail, ...extra } satisfies Problema), {
    status,
    headers: { "Content-Type": "application/problem+json" },
  });

const tituloPorEstado: Record<number, string> = {
  400: "Bad Request", 404: "Not Found", 409: "Conflict", 422: "Unprocessable Entity",
};

const ACTIVOS: EstadoPedido[] = ["RECIBIDO", "EN_PREPARACION", "LISTO", "EN_REPARTO"];

/** Persona del negocio que hace los cambios en la sesión de demostración. */
const autorNegocio = () => perfilNegocio.nombre;

function cambiarEstado(pedido: PedidoNegocio, nuevo: EstadoPedido) {
  pedido.historial.push({ estadoAnterior: pedido.estado, estadoNuevo: nuevo, fecha: new Date().toISOString(), autor: autorNegocio() });
  pedido.estado = nuevo;
}

const estadoCambiado = (pedido: PedidoNegocio) =>
  problema(409, `El pedido ${pedido.codigo} ya está en estado ${pedido.estado}. Recarga el tablero.`);

const TIPOS_IMAGEN = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGEN = 2 * 1024 * 1024;

/** Lee un cuerpo multipart: la parte `datos` (JSON) y el fichero de la parte indicada. */
async function leerFormulario<T>(request: Request, parteArchivo: string): Promise<{ datos: T; archivo?: File; errores: string[] }> {
  const fd = await request.formData();
  const parte = fd.get("datos");
  const datos = JSON.parse(typeof parte === "string" ? parte : await (parte as Blob).text()) as T;
  const archivo = fd.get(parteArchivo);
  const errores: string[] = [];
  if (archivo instanceof File) {
    if (!TIPOS_IMAGEN.includes(archivo.type)) errores.push(`${parteArchivo}: debe ser una imagen JPEG, PNG o WebP`);
    else if (archivo.size > MAX_IMAGEN) errores.push(`${parteArchivo}: no puede pasar de 2 MB`);
  }
  return { datos, archivo: archivo instanceof File ? archivo : undefined, errores };
}

/** En el simulador la "subida a Storage" es una URL local del navegador. */
const urlLocal = (archivo: File) => URL.createObjectURL(archivo);

function validarProducto(d: Partial<DatosProducto>): string[] {
  const errores: string[] = [];
  if (!d.nombre?.trim()) errores.push("nombre: no puede estar vacío");
  if (typeof d.precio !== "number" || !(d.precio >= 0) || d.precio > 999.99) errores.push("precio: debe estar entre 0 y 999,99");
  if (!carta.some((c) => c.id === d.categoriaId)) errores.push("categoriaId: la categoría no existe");
  // Ingredientes (v0.19.0): del catálogo, sin repetir, y un extra con precio.
  const vistos = new Set<number>();
  for (const e of d.ingredientes ?? []) {
    const i = ingredientes.find((x) => x.id === e.ingredienteId && x.activo);
    if (!i || vistos.has(e.ingredienteId)) errores.push("ingredientes: hay un ingrediente repetido o que no es del negocio");
    else if (e.tipo === "EXTRA" && i.precioExtra == null) errores.push(`ingredientes: ${i.nombre} no tiene precio y no puede ser extra`);
    vistos.add(e.ingredienteId);
  }
  // Grupos de opciones (v0.20.0): del negocio, sin repetir, como mucho 10.
  if ((d.grupos ?? []).length > 10) errores.push("grupos: como mucho 10");
  if (new Set(d.grupos ?? []).size !== (d.grupos ?? []).length || (d.grupos ?? []).some((g) => !grupos.some((x) => x.id === g && x.activo)))
    errores.push("grupos: hay un grupo repetido o que no es del negocio");
  return errores;
}

const gruposOrdenados = () => grupos.filter((g) => g.activo).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

/** Como GrupoOpcionesService: mínimo ≤ máximo ≤ opciones, gratis ≤ máximo, opciones del catálogo sin repetir. */
function validarGrupo(d: Partial<DatosGrupoOpciones>, editando?: number): Response | undefined {
  const errores: string[] = [];
  const opciones = d.opciones ?? [];
  if (!d.nombre?.trim()) errores.push("nombre: no puede estar vacío");
  else if (d.nombre.trim().length > 60) errores.push("nombre: máximo 60 caracteres");
  if (!opciones.length) errores.push("opciones: añade al menos una opción");
  const ids = opciones.map((o) => o.ingredienteId);
  if (new Set(ids).size !== ids.length || ids.some((i) => !ingredientes.some((x) => x.id === i && x.activo)))
    errores.push("opciones: hay una opción repetida o que no es del catálogo");
  if (opciones.some((o) => o.suplemento != null && !(o.suplemento >= 0 && o.suplemento <= 99.99))) errores.push("opciones: el suplemento debe estar entre 0 y 99,99");
  const { minimo = -1, maximo = 0, gratis = -1 } = d;
  if (!(minimo >= 0) || minimo > maximo) errores.push("minimo: debe estar entre 0 y el máximo");
  if (!(maximo >= 1) || maximo > opciones.length) errores.push("maximo: debe estar entre 1 y el número de opciones");
  if (!(gratis >= 0) || gratis > maximo) errores.push("gratis: debe estar entre 0 y el máximo");
  if (errores.length) return problema(400, "Datos de entrada no válidos", { errores });
  if (grupos.some((g) => g.activo && g.id !== editando && g.nombre.toLowerCase() === d.nombre!.trim().toLowerCase()))
    return problema(409, `Ya tienes un grupo llamado ${d.nombre!.trim()}`);
}

const datosDeGrupo = (d: DatosGrupoOpciones) => ({
  nombre: d.nombre.trim(), minimo: d.minimo, maximo: d.maximo, gratis: d.gratis,
  opciones: d.opciones.map((o) => ({ ingredienteId: o.ingredienteId, suplemento: Math.round((o.suplemento ?? 0) * 100) / 100 })),
});

const ingredientesOrdenados = () => ingredientes.filter((i) => i.activo).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

function validarIngrediente(d: Partial<DatosIngrediente>, editando?: number): Response | undefined {
  const errores: string[] = [];
  if (!d.nombre?.trim()) errores.push("nombre: no puede estar vacío");
  else if (d.nombre.trim().length > 60) errores.push("nombre: máximo 60 caracteres");
  if (d.precioExtra != null && !(d.precioExtra >= 0 && d.precioExtra <= 99.99)) errores.push("precioExtra: debe estar entre 0 y 99,99");
  if (errores.length) return problema(400, "Datos de entrada no válidos", { errores });
  if (ingredientes.some((i) => i.activo && i.id !== editando && i.nombre.toLowerCase() === d.nombre!.trim().toLowerCase()))
    return problema(409, `Ya tienes un ingrediente llamado ${d.nombre!.trim()}`);
}

/** Línea del pedido con sus cambios, validada como en el backend (CestaPedido). */
function lineaConCambios(producto: ProductoCarta, l: {
  cantidad: number; sin?: number[] | null; extras?: number[] | null; opciones?: { grupoId: number; ingredienteIds: number[] }[] | null;
}): LineaPedido | string {
  const p = conIngredientes(producto);
  // Opciones (v0.20.0), validadas como CestaPedido.opciones: las "gratis" más caras no pagan.
  const opciones: Modificacion[] = [];
  for (const o of l.opciones ?? []) if (!(p.grupos ?? []).some((g) => g.id === o.grupoId)) return `${p.nombre} no tiene el grupo de opciones ${o.grupoId}`;
  for (const g of p.grupos ?? []) {
    const ids = [...new Set((l.opciones ?? []).filter((o) => o.grupoId === g.id).flatMap((o) => o.ingredienteIds))];
    if (ids.length < g.minimo) return g.minimo === 1 ? `Elige ${g.nombre.toLowerCase()} para ${p.nombre}` : `Elige al menos ${g.minimo} en ${g.nombre.toLowerCase()} para ${p.nombre}`;
    if (ids.length > g.maximo) return `En ${g.nombre.toLowerCase()} se pueden elegir como mucho ${g.maximo}`;
    const elegidas = [];
    for (const id of ids) {
      const op = g.opciones.find((x) => x.ingredienteId === id);
      if (!op) return `${g.nombre} no tiene la opción ${id}`;
      if (!op.disponible) return `${op.nombre} está agotado`;
      elegidas.push(op);
    }
    const gratis = new Set([...elegidas].sort((a, b) => b.suplemento - a.suplemento).slice(0, g.gratis).map((x) => x.ingredienteId));
    for (const op of g.opciones.filter((x) => ids.includes(x.ingredienteId)))
      opciones.push({ tipo: "OPCION", grupo: g.nombre, ingredienteId: op.ingredienteId, nombre: op.nombre, precio: gratis.has(op.ingredienteId) ? 0 : op.suplemento });
  }
  const de = (tipo: "BASE" | "EXTRA") => (p.ingredientes ?? []).filter((i) => i.tipo === tipo);
  for (const id of l.sin ?? []) if (!de("BASE").some((i) => i.ingredienteId === id)) return `${p.nombre} no lleva el ingrediente ${id}: no se puede quitar`;
  for (const id of l.extras ?? []) {
    const extra = de("EXTRA").find((i) => i.ingredienteId === id);
    if (!extra) return `${p.nombre} no ofrece el extra ${id}`;
    if (!extra.disponible) return `El extra ${extra.nombre} está agotado`;
  }
  const modificaciones: Modificacion[] = [
    ...opciones,
    ...de("BASE").filter((i) => l.sin?.includes(i.ingredienteId)).map((i) => ({ tipo: "SIN" as const, ingredienteId: i.ingredienteId, nombre: i.nombre, precio: 0 })),
    ...de("EXTRA").filter((i) => l.extras?.includes(i.ingredienteId)).map((i) => ({ tipo: "EXTRA" as const, ingredienteId: i.ingredienteId, nombre: i.nombre, precio: i.precioExtra ?? 0 })),
  ];
  const precioUnitario = Math.round((p.precio + modificaciones.reduce((s, m) => s + m.precio, 0)) * 100) / 100;
  return { nombreProducto: p.nombre, precioUnitario, cantidad: l.cantidad, importe: Math.round(precioUnitario * l.cantidad * 100) / 100, modificaciones };
}

const todosLosProductos = () => carta.flatMap((c) => c.productos);

/** Como el backend: el producto conserva su sitio; si es nuevo o cambia de categoría, va al final. */
function guardarProducto(producto: ProductoCarta) {
  const destino = carta.find((c) => c.id === producto.categoriaId)!;
  const i = destino.productos.findIndex((p) => p.id === producto.id);
  if (i >= 0) destino.productos[i] = producto;
  else {
    carta.forEach((c) => (c.productos = c.productos.filter((p) => p.id !== producto.id)));
    destino.productos.push(producto);
  }
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));

function validarHorarios(franjas: FranjaHorario[]): string[] {
  const errores: string[] = [];
  franjas.forEach((f, i) => {
    if (!(f.dia >= 1 && f.dia <= 7)) errores.push(`[${i}].dia: debe estar entre 1 y 7`);
    if (!HORA.test(f.apertura) || !HORA.test(f.cierre)) errores.push(`[${i}]: las horas van como HH:mm`);
    else if (f.apertura === f.cierre) errores.push(`[${i}]: la apertura y el cierre no pueden coincidir`);
  });
  for (let dia = 1; dia <= 7; dia++) {
    const delDia = franjas
      .filter((f) => f.dia === dia && HORA.test(f.apertura) && HORA.test(f.cierre))
      .map((f) => [minutos(f.apertura), minutos(f.cierre) <= minutos(f.apertura) ? minutos(f.cierre) + 1440 : minutos(f.cierre)] as const)
      .sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < delDia.length; i++) if (delDia[i]![0] < delDia[i - 1]![1]) errores.push(`dia ${dia}: hay franjas que se solapan`);
  }
  return errores;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function validarMiembro(d: Partial<AltaMiembro>, alta: boolean): string[] {
  const errores: string[] = [];
  if (!d.nombre?.trim()) errores.push("nombre: no puede estar vacío");
  if (d.telefono && d.telefono.replace(/\D/g, "").length < 9) errores.push("telefono: debe tener al menos 9 cifras");
  if (alta && !EMAIL.test(d.email ?? "")) errores.push("email: no es un email válido");
  return errores;
}

const emailEnUso = (email: string) =>
  [...empleados, ...repartidores].some((m) => m.email === email) || negocios.some((n) => n.dueno?.email === email);

/** El repartidor de la sesión de demostración y sus repartos, sacados de los pedidos del negocio. */
const yoRepartidor = () => repartidores.find((r) => r.id === perfilRepartidor.id)!;

function comoReparto(p: PedidoNegocio): RepartoRepartidor {
  return {
    id: p.reparto!.id,
    estado: p.estado as RepartoRepartidor["estado"],
    fechaAsignacion: p.reparto!.fechaAsignacion,
    fechaEntrega: p.reparto!.fechaEntrega ?? null,
    metodoCobro: p.estado === "ENTREGADO" ? (cobros.get(p.id) ?? p.metodoPago) : null,
    pedido: {
      id: p.id, codigo: p.codigo, numero: p.numero, origen: p.origen, cliente: p.cliente, direccionEntrega: p.direccionEntrega,
      // Un punto de Osuna distinto para cada pedido, para ver el mapa en la demo.
      latitud: 37.2376 + ((p.id % 7) - 3) * 0.0012, longitud: -5.1033 + ((p.id % 5) - 2) * 0.0015,
      telefonoContacto: p.telefonoContacto, metodoPago: p.metodoPago, nota: p.nota ?? null, lineas: p.lineas,
      subtotal: p.subtotal, gastosEnvio: p.gastosEnvio, total: p.total,
    },
  };
}
const cobros = new Map<number, MetodoPago>();
const misPedidos = () => pedidos.filter((p) => p.reparto?.repartidor.id === perfilRepartidor.id && (p.estado === "EN_REPARTO" || p.estado === "ENTREGADO"));

function perfilDeRepartidor(): PerfilRepartidor {
  const yo = yoRepartidor();
  return {
    id: yo.id, nombre: yo.nombre, email: yo.email, telefono: yo.telefono ?? null,
    negocio: { id: miNegocio.id, nombre: miNegocio.nombre, localidad: miNegocio.localidad.nombre },
    disponible: yo.disponible, repartosHoy: yo.repartosHoy, enCurso: misPedidos().filter((p) => p.estado === "EN_REPARTO").length,
  };
}

const esHoy = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
const sinResolver = (estado: EstadoIncidencia) => estado !== "RESUELTA";
const porFechaDesc = <T extends { fechaCreacion: string }>(a: T, b: T) => b.fechaCreacion.localeCompare(a.fechaCreacion);

function validarDatos(d: Partial<DatosNegocio>): string[] {
  const errores: string[] = [];
  if (!d.nombre?.trim()) errores.push("nombre: no puede estar vacío");
  if (!d.localidad?.trim()) errores.push("localidad: no puede estar vacía");
  if (!d.provincia?.trim()) errores.push("provincia: no puede estar vacía");
  if (!d.direccion?.trim()) errores.push("direccion: no puede estar vacía");
  if (!d.telefono || d.telefono.replace(/\D/g, "").length < 9) errores.push("telefono: debe tener al menos 9 cifras");
  return errores;
}

/** Como el backend (v0.11.0): busca la localidad por nombre y provincia y, si no está, la crea. */
function localidadDe(d: DatosNegocio) {
  const limpio = (s: string) => s.trim().replace(/\s+/g, " ");
  const nombre = limpio(d.localidad);
  const provincia = limpio(d.provincia);
  const igual = (a: string, b: string) => a.localeCompare(b, "es", { sensitivity: "accent" }) === 0;
  let encontrada = localidades.find((l) => igual(l.nombre, nombre) && igual(l.provincia, provincia));
  if (!encontrada) {
    encontrada = { id: Math.max(0, ...localidades.map((l) => l.id)) + 1, nombre, provincia };
    localidades.push(encontrada);
  }
  return encontrada;
}

function resumen(): ResumenAdmin {
  const activos = negocios.filter((n) => n.activo);
  const abiertas = incidencias.filter((i) => sinResolver(i.estado));
  return {
    negociosActivos: activos.length,
    negociosTotales: negocios.length,
    pedidosHoy: activos.reduce((s, n) => s + n.pedidosHoy, 0),
    localidadesConPedidosHoy: new Set(activos.filter((n) => n.pedidosHoy > 0).map((n) => n.localidad.id)).size,
    incidenciasAbiertas: abiertas.length,
    incidenciasHoy: abiertas.filter((i) => esHoy(i.fechaCreacion)).length,
    repartidoresEnRuta,
    pedidosHoyPorNegocio: activos
      .map((n) => ({ negocioId: n.id, nombre: n.nombre, localidad: n.localidad.nombre, pedidos: n.pedidosHoy, abierto: n.abierto }))
      .sort((a, b) => b.pedidos - a.pedidos),
    incidenciasRecientes: [...abiertas].sort(porFechaDesc).slice(0, 5),
  };
}

export async function responderSimulado(request: Request, schemaPath: string): Promise<Response> {
  await esperar();
  const url = new URL(request.url);
  const idTexto = url.pathname.split("/")[3] ?? "";
  const id = Number(idTexto);
  const ruta = `${request.method} ${schemaPath}`;
  const negocio = negocios.find((n) => n.id === id);
  const idPedido = Number(url.pathname.split("/")[url.pathname.startsWith("/negocio/") ? 3 : 2]);
  const pedido = pedidos.find((p) => p.id === idPedido);
  actualizarImpresion();

  switch (ruta) {
    case "GET /me": {
      const rol = rolDemoNavegador();
      // En la demostración no hay administrador: sin rol elegido, el negocio de ejemplo.
      return json(rol === "REPARTIDOR" ? perfilRepartidor : perfilNegocio);
    }

    // Demostración de /eliminar-cuenta: la cuenta de cliente de ejemplo "se elimina" sin más.
    case "DELETE /me":
      return new Response(null, { status: 204 });

    case "GET /negocio":
      return json(miNegocio);

    case "PUT /negocio": {
      const { datos, archivo, errores } = await leerFormulario<DatosMiNegocio>(request, "logo");
      if (!datos.nombre?.trim()) errores.push("nombre: no puede estar vacío");
      if (!datos.direccion?.trim()) errores.push("direccion: no puede estar vacía");
      if (!datos.telefono || datos.telefono.replace(/\D/g, "").length < 9) errores.push("telefono: debe tener al menos 9 cifras");
      if (!(datos.gastosEnvio >= 0 && datos.gastosEnvio <= 50)) errores.push("gastosEnvio: debe estar entre 0 y 50");
      if (!(datos.pedidoMinimo >= 0 && datos.pedidoMinimo <= 200)) errores.push("pedidoMinimo: debe estar entre 0 y 200");
      if (errores.length) return problema(400, "Datos de entrada no válidos", { errores });
      Object.assign(miNegocio, {
        nombre: datos.nombre.trim(),
        descripcion: datos.descripcion?.trim() || null,
        telefono: datos.telefono.trim(),
        direccion: datos.direccion.trim(),
        gastosEnvio: datos.gastosEnvio,
        pedidoMinimo: datos.pedidoMinimo,
      });
      if (archivo) miNegocio.logoUrl = urlLocal(archivo);
      return json(miNegocio);
    }

    case "PUT /negocio/horarios": {
      const franjas = (await request.json()) as FranjaHorario[];
      const errores = validarHorarios(franjas);
      if (errores.length) return problema(400, "Datos de entrada no válidos", { errores });
      miNegocio.horarios = [...franjas].sort((a, b) => a.dia - b.dia || a.apertura.localeCompare(b.apertura));
      return json(miNegocio);
    }

    case "GET /negocio/carta":
      return json([...carta].sort((a, b) => a.orden - b.orden).map((c) => ({ ...c, productos: c.productos.map(conIngredientes) })));

    case "GET /negocio/grupos-opciones":
      return json(gruposOrdenados().map(grupoApi));

    case "POST /negocio/grupos-opciones": {
      const d = (await request.json()) as DatosGrupoOpciones;
      const error = validarGrupo(d);
      if (error) return error;
      const nuevo = { id: siguienteIdGrupo(), ...datosDeGrupo(d), activo: true };
      grupos.push(nuevo);
      return json(grupoApi(nuevo), 201, { Location: `/negocio/grupos-opciones/${nuevo.id}` });
    }

    case "PUT /negocio/grupos-opciones/{id}": {
      const g = grupos.find((x) => x.id === id && x.activo);
      if (!g) return problema(404, `No existe el grupo de opciones ${id}`);
      const d = (await request.json()) as DatosGrupoOpciones;
      const error = validarGrupo(d, id);
      if (error) return error;
      Object.assign(g, datosDeGrupo(d));
      return json(grupoApi(g));
    }

    case "DELETE /negocio/grupos-opciones/{id}": {
      const g = grupos.find((x) => x.id === id && x.activo);
      if (!g) return problema(404, `No existe el grupo de opciones ${id}`);
      g.activo = false;
      for (const [p, lista] of gruposDeProducto) gruposDeProducto.set(p, lista.filter((x) => x !== id));
      return new Response(null, { status: 204 });
    }

    case "GET /negocio/ingredientes":
      return json(ingredientesOrdenados().map(ingredienteApi));

    case "POST /negocio/ingredientes": {
      const d = (await request.json()) as DatosIngrediente;
      const error = validarIngrediente(d);
      if (error) return error;
      const nuevo = { id: siguienteIdIngrediente(), nombre: d.nombre.trim(), precioExtra: d.precioExtra ?? null, disponible: d.disponible ?? true, activo: true };
      ingredientes.push(nuevo);
      return json(ingredienteApi(nuevo), 201, { Location: `/negocio/ingredientes/${nuevo.id}` });
    }

    case "PUT /negocio/ingredientes/{id}": {
      const i = ingredientes.find((x) => x.id === id && x.activo);
      if (!i) return problema(404, `No existe el ingrediente ${id}`);
      const d = (await request.json()) as DatosIngrediente;
      const error = validarIngrediente(d, id);
      if (error) return error;
      const comoExtra = ingredienteApi(i).productosExtra;
      if (d.precioExtra == null && comoExtra > 0)
        return problema(409, `${i.nombre} es extra en ${comoExtra} productos: quítalo de ellos antes de quitarle el precio`);
      Object.assign(i, { nombre: d.nombre.trim(), precioExtra: d.precioExtra ?? null, disponible: d.disponible ?? i.disponible });
      return json(ingredienteApi(i));
    }

    case "PATCH /negocio/ingredientes/{id}/disponible": {
      const i = ingredientes.find((x) => x.id === id && x.activo);
      if (!i) return problema(404, `No existe el ingrediente ${id}`);
      i.disponible = ((await request.json()) as { disponible: boolean }).disponible;
      return json(ingredienteApi(i));
    }

    case "DELETE /negocio/ingredientes/{id}": {
      const i = ingredientes.find((x) => x.id === id && x.activo);
      if (!i) return problema(404, `No existe el ingrediente ${id}`);
      i.activo = false;
      for (const [p, lista] of ingredientesDeProducto) ingredientesDeProducto.set(p, lista.filter((e) => e.ingredienteId !== id));
      for (const g of grupos) g.opciones = g.opciones.filter((o) => o.ingredienteId !== id);
      return new Response(null, { status: 204 });
    }

    case "POST /negocio/categorias":
    case "PUT /negocio/categorias/{id}": {
      const { nombre } = (await request.json()) as { nombre: string };
      if (!nombre?.trim()) return problema(400, "Datos de entrada no válidos", { errores: ["nombre: no puede estar vacío"] });
      const editando = request.method === "PUT" ? carta.find((c) => c.id === id) : undefined;
      if (request.method === "PUT" && !editando) return problema(404, `No existe la categoría ${id}`);
      if (carta.some((c) => c !== editando && c.nombre.toLowerCase() === nombre.trim().toLowerCase()))
        return problema(409, `Ya tienes una categoría llamada ${nombre.trim()}`);
      if (editando) {
        editando.nombre = nombre.trim();
        return json(editando);
      }
      const nueva = { id: Math.max(0, ...carta.map((c) => c.id)) + 1, nombre: nombre.trim(), orden: Math.max(0, ...carta.map((c) => c.orden)) + 1, productos: [] };
      carta.push(nueva);
      return json(nueva, 201);
    }

    case "DELETE /negocio/categorias/{id}": {
      const cat = carta.find((c) => c.id === id);
      if (!cat) return problema(404, `No existe la categoría ${id}`);
      if (cat.productos.length) return problema(409, `${cat.nombre} aún tiene productos. Bórralos o muévelos a otra categoría antes.`);
      carta.splice(carta.indexOf(cat), 1);
      return new Response(null, { status: 204 });
    }

    case "POST /negocio/productos":
    case "PUT /negocio/productos/{id}": {
      const anterior = request.method === "PUT" ? todosLosProductos().find((p) => p.id === id) : undefined;
      if (request.method === "PUT" && !anterior) return problema(404, `No existe el producto ${id}`);
      const { datos, archivo, errores } = await leerFormulario<DatosProducto>(request, "foto");
      errores.push(...validarProducto(datos));
      if (errores.length) return problema(400, "Datos de entrada no válidos", { errores });
      const producto: ProductoCarta = {
        id: anterior?.id ?? Math.max(0, ...todosLosProductos().map((p) => p.id)) + 1,
        categoriaId: datos.categoriaId,
        nombre: datos.nombre.trim(),
        descripcion: datos.descripcion?.trim() || null,
        precio: Math.round(datos.precio * 100) / 100,
        disponible: datos.disponible,
        fotoUrl: archivo ? urlLocal(archivo) : datos.quitarFoto ? null : (anterior?.fotoUrl ?? null),
      };
      guardarProducto(producto);
      if (datos.ingredientes) ingredientesDeProducto.set(producto.id, datos.ingredientes.map(({ ingredienteId, tipo }) => ({ ingredienteId, tipo })));
      if (datos.grupos) gruposDeProducto.set(producto.id, [...datos.grupos]);
      return json(conIngredientes(producto), anterior ? 200 : 201);
    }

    case "DELETE /negocio/productos/{id}": {
      const cat = carta.find((c) => c.productos.some((p) => p.id === id));
      if (!cat) return problema(404, `No existe el producto ${id}`);
      cat.productos = cat.productos.filter((p) => p.id !== id);
      return new Response(null, { status: 204 });
    }

    case "PATCH /negocio/productos/{id}/disponible": {
      const producto = todosLosProductos().find((p) => p.id === id);
      if (!producto) return problema(404, `No existe el producto ${id}`);
      producto.disponible = ((await request.json()) as { disponible: boolean }).disponible;
      return json(conIngredientes(producto));
    }

    case "PATCH /negocio/abierto": {
      const { abierto } = (await request.json()) as { abierto: boolean };
      miNegocio.abiertoManual = abierto;
      miNegocio.abierto = abierto; // el ejemplo siempre está en horario
      return json(miNegocio);
    }

    case "GET /negocio/pedidos": {
      const estados = url.searchParams.getAll("estado");
      const filtro = estados.length ? estados : ACTIVOS;
      return json(pedidos.filter((p) => filtro.includes(p.estado)).sort((a, b) => a.fechaCreacion.localeCompare(b.fechaCreacion)));
    }

    case "POST /negocio/pedidos": {
      const d = (await request.json()) as NuevoPedidoNegocio;
      const errores: string[] = [];
      if (!d.nombreCliente?.trim()) errores.push("nombreCliente: no puede estar vacío");
      if (!/^[0-9+ ]{9,20}$/.test(d.telefono ?? "")) errores.push("telefono: no es un teléfono válido");
      if (!d.calle?.trim()) errores.push("calle: no puede estar vacía");
      if (d.codigoPostal != null && !/^\d{5}$/.test(d.codigoPostal)) errores.push("codigoPostal: debe tener 5 dígitos");
      if (!d.lineas?.length) errores.push("lineas: no puede estar vacío");
      if (errores.length) return problema(400, "Datos de entrada no válidos", { errores });
      if (!miNegocio.abierto) return problema(422, `${miNegocio.nombre} está cerrado ahora mismo`);
      const productos = carta.flatMap((c) => c.productos);
      const lineas: LineaPedido[] = [];
      for (const l of d.lineas) {
        const producto = productos.find((p) => p.id === l.productoId);
        if (!producto) return problema(422, `El producto ${l.productoId} no está en la carta de ${miNegocio.nombre}`);
        if (!producto.disponible) return problema(422, `${producto.nombre} está agotado`);
        const linea = lineaConCambios(producto, l);
        if (typeof linea === "string") return problema(422, linea);
        // Como el backend: la misma línea (producto y cambios) repetida se suma.
        const igual = lineas.find((x) => x.nombreProducto === linea.nombreProducto && JSON.stringify(x.modificaciones) === JSON.stringify(linea.modificaciones));
        if (igual) {
          igual.cantidad += linea.cantidad;
          igual.importe = Math.round(igual.precioUnitario * igual.cantidad * 100) / 100;
        } else lineas.push(linea);
      }
      const subtotal = lineas.reduce((s, l) => s + l.importe, 0);
      if (subtotal < miNegocio.pedidoMinimo) return problema(422, `El pedido mínimo de ${miNegocio.nombre} es de ${miNegocio.pedidoMinimo} €`);
      const nuevo = crearPedido({
        cliente: d.nombreCliente.trim(), estado: "EN_PREPARACION", haceMin: 0, pago: d.metodoPago, lineas,
        direccion: `${d.calle.trim()}, ${d.codigoPostal ? `${d.codigoPostal} ` : ""}${miNegocio.localidad.nombre}`, telefono: d.telefono.trim(),
        nota: d.nota?.trim() || undefined, creadoPor: autorNegocio(),
      });
      pedidos.push(nuevo);
      encolarTrabajos(nuevo, "CREACION");
      miNegocio.pedidosHoy++;
      return json(nuevo, 201, { Location: `/negocio/pedidos/${nuevo.id}` });
    }

    case "GET /negocio/pedidos/{id}":
      return pedido ? json(pedido) : problema(404, `No existe el pedido ${idPedido}`);

    case "POST /pedidos/{id}/aceptar": {
      if (!pedido) return problema(404, `No existe el pedido ${idPedido}`);
      const { tiempoEstimadoMin } = (await request.json()) as { tiempoEstimadoMin: number };
      if (!Number.isInteger(tiempoEstimadoMin) || tiempoEstimadoMin < 5 || tiempoEstimadoMin > 120)
        return problema(400, "Datos de entrada no válidos", { errores: ["tiempoEstimadoMin: debe estar entre 5 y 120"] });
      if (pedido.estado !== "RECIBIDO") return estadoCambiado(pedido);
      pedido.tiempoEstimadoMin = tiempoEstimadoMin;
      cambiarEstado(pedido, "EN_PREPARACION");
      encolarTrabajos(pedido, "ACEPTACION");
      return json(pedido);
    }

    case "POST /pedidos/{id}/rechazar": {
      if (!pedido) return problema(404, `No existe el pedido ${idPedido}`);
      const { motivo } = (await request.json()) as { motivo: string };
      if (!motivo?.trim()) return problema(400, "Datos de entrada no válidos", { errores: ["motivo: no puede estar vacío"] });
      if (pedido.estado !== "RECIBIDO") return estadoCambiado(pedido);
      pedido.motivoRechazo = motivo.trim();
      cambiarEstado(pedido, "RECHAZADO");
      return json(pedido);
    }

    case "POST /pedidos/{id}/listo": {
      if (!pedido) return problema(404, `No existe el pedido ${idPedido}`);
      if (pedido.estado !== "EN_PREPARACION") return estadoCambiado(pedido);
      cambiarEstado(pedido, "LISTO");
      return json(pedido);
    }

    case "POST /pedidos/{id}/anular": {
      if (!pedido) return problema(404, `No existe el pedido ${idPedido}`);
      if (pedido.estado !== "EN_PREPARACION" && pedido.estado !== "LISTO" && pedido.estado !== "EN_REPARTO")
        return problema(409, `El pedido ${pedido.codigo} no se puede anular: está ${pedido.estado}.`);
      if (pedido.estado === "EN_REPARTO" && pedido.reparto) {
        const repartidor = repartidores.find((r) => r.id === pedido.reparto!.repartidor.id);
        if (repartidor) repartidor.pedidosEnReparto = Math.max(0, repartidor.pedidosEnReparto - 1);
      }
      cambiarEstado(pedido, "CANCELADO");
      descartarTrabajos(pedido);
      return json(pedido);
    }

    case "POST /pedidos/{id}/asignar": {
      if (!pedido) return problema(404, `No existe el pedido ${idPedido}`);
      const { repartidorId } = (await request.json()) as { repartidorId: string };
      if (pedido.estado !== "LISTO") return estadoCambiado(pedido);
      const repartidor = repartidores.find((r) => r.id === repartidorId);
      if (!repartidor || !repartidor.activo || !repartidor.disponible)
        return problema(422, "El repartidor no está activo y disponible en tu negocio.");
      cambiarEstado(pedido, "EN_REPARTO");
      pedido.reparto = { id: pedido.id + 5000, repartidor: { id: repartidor.id, nombre: repartidor.nombre }, fechaAsignacion: new Date().toISOString(), fechaEntrega: null };
      repartidor.pedidosEnReparto++;
      return json(pedido);
    }

    case "GET /negocio/estadisticas": {
      const periodo = url.searchParams.get("periodo");
      if (periodo !== "DIA" && periodo !== "SEMANA" && periodo !== "MES")
        return problema(400, "Datos de entrada no válidos", { errores: ["periodo: debe ser DIA, SEMANA o MES"] });
      return json(estadisticasSimuladas(periodo, url.searchParams.get("fecha")));
    }

    case "GET /repartidor/perfil":
      return json(perfilDeRepartidor());

    case "PATCH /repartidor/disponible": {
      yoRepartidor().disponible = ((await request.json()) as { disponible: boolean }).disponible;
      return json(perfilDeRepartidor());
    }

    case "GET /repartidor/repartos": {
      const estado = url.searchParams.get("estado");
      return json(
        misPedidos()
          .filter((p) => (estado ? p.estado === estado : true) && (p.estado !== "ENTREGADO" || esHoy(p.reparto!.fechaEntrega ?? "")))
          .sort((a, b) => a.fechaCreacion.localeCompare(b.fechaCreacion)) // orden de llegada, como el backend
          .map(comoReparto),
      );
    }

    case "GET /repartidor/repartos/{id}":
    case "POST /repartos/{id}/entregar":
    case "POST /repartos/{id}/incidencias": {
      const idReparto = Number(url.pathname.split("/")[schemaPath.startsWith("/repartidor/") ? 3 : 2]);
      const p = misPedidos().find((x) => x.reparto!.id === idReparto);
      if (!p) return problema(404, `No existe el reparto ${idReparto}`);
      if (request.method === "GET") return json(comoReparto(p));
      if (schemaPath.endsWith("/entregar")) {
        const { metodoCobro } = (await request.json()) as { metodoCobro: MetodoPago };
        if (metodoCobro !== "EFECTIVO" && metodoCobro !== "TARJETA") return problema(400, "Datos de entrada no válidos", { errores: ["metodoCobro: debe ser EFECTIVO o TARJETA"] });
        if (p.estado !== "EN_REPARTO") return estadoCambiado(p);
        p.historial.push({ estadoAnterior: "EN_REPARTO", estadoNuevo: "ENTREGADO", fecha: new Date().toISOString(), autor: perfilRepartidor.nombre });
        p.estado = "ENTREGADO";
        p.reparto!.fechaEntrega = new Date().toISOString();
        cobros.set(p.id, metodoCobro);
        p.metodoPago = metodoCobro; // v0.17.0: prima el cobro del repartidor sobre el método elegido al pedir
        yoRepartidor().pedidosEnReparto = Math.max(0, yoRepartidor().pedidosEnReparto - 1);
        return json(comoReparto(p));
      }
      const { tipo, descripcion } = (await request.json()) as { tipo: TipoIncidencia; descripcion?: string | null };
      if (!tipo) return problema(400, "Datos de entrada no válidos", { errores: ["tipo: es obligatorio"] });
      const incidencia = {
        id: Math.max(0, ...incidenciasNegocio.map((i) => i.id)) + 1,
        tipo, estado: "ABIERTA" as const, origen: "REPARTIDOR" as const,
        descripcion: descripcion?.trim() || TEXTO_TIPO_INCIDENCIA[tipo], respuesta: null,
        fechaCreacion: new Date().toISOString(), fechaResolucion: null, autor: { nombre: perfilRepartidor.nombre },
        pedido: { id: p.id, codigo: p.codigo, numero: p.numero, total: p.total, metodoPago: p.metodoPago, cliente: { nombre: p.cliente.nombre, telefono: p.telefonoContacto } },
      };
      incidenciasNegocio.push(incidencia);
      return json(incidencia, 201);
    }

    case "GET /negocio/incidencias": {
      programarIncidenciaSimulada();
      const estados = url.searchParams.getAll("estado");
      return json(incidenciasNegocio.filter((i) => estados.length === 0 || estados.includes(i.estado)).sort(porFechaDesc));
    }

    case "POST /incidencias/{id}/responder":
    case "POST /incidencias/{id}/resolver": {
      const idIncidencia = Number(url.pathname.split("/")[2]);
      const incidencia = incidenciasNegocio.find((i) => i.id === idIncidencia);
      if (!incidencia) return problema(404, `No existe la incidencia ${idIncidencia}`);
      if (incidencia.estado === "RESUELTA") return problema(409, "La incidencia ya está resuelta.");
      const texto = await request.text();
      const respuesta = (texto ? (JSON.parse(texto) as { respuesta?: string }) : {}).respuesta?.trim();
      const resolver = schemaPath.endsWith("/resolver");
      if (!resolver && !respuesta) return problema(400, "Datos de entrada no válidos", { errores: ["respuesta: no puede estar vacía"] });
      if (respuesta) incidencia.respuesta = respuesta;
      incidencia.estado = resolver ? "RESUELTA" : "RESPONDIDA";
      if (resolver) incidencia.fechaResolucion = new Date().toISOString();
      return json(incidencia);
    }

    case "GET /negocio/empleados":
      return json([...empleados].sort((a, b) => Number(b.esDueno) - Number(a.esDueno) || a.nombre.localeCompare(b.nombre, "es")));

    case "POST /negocio/empleados":
    case "POST /negocio/repartidores": {
      if (!perfilNegocio.esDueno) return problema(403, "Solo el dueño del negocio puede crear cuentas.");
      const alta = (await request.json()) as AltaMiembro;
      const errores = validarMiembro(alta, true);
      if (errores.length) return problema(400, "Datos de entrada no válidos", { errores });
      const email = alta.email.trim().toLowerCase();
      if (emailEnUso(email)) return problema(409, `Ya existe una cuenta con el email ${email}`);
      const base = { id: crypto.randomUUID(), nombre: alta.nombre.trim(), email, telefono: alta.telefono?.trim() || null, activo: true };
      if (schemaPath === "/negocio/empleados") {
        const nuevo = { ...base, esDueno: false };
        empleados.push(nuevo);
        return json(nuevo, 201);
      }
      const nuevo = { ...base, disponible: false, pedidosEnReparto: 0, repartosHoy: 0 };
      repartidores.push(nuevo);
      return json(nuevo, 201);
    }

    case "PUT /negocio/empleados/{id}":
    case "PUT /negocio/repartidores/{id}": {
      const lista: { id: string; nombre: string; telefono?: string | null }[] = schemaPath.startsWith("/negocio/empleados") ? empleados : repartidores;
      const miembro = lista.find((m) => m.id === idTexto);
      if (!miembro) return problema(404, `No existe la cuenta ${idTexto}`);
      const d = (await request.json()) as DatosMiembro;
      const errores = validarMiembro(d, false);
      if (errores.length) return problema(400, "Datos de entrada no válidos", { errores });
      Object.assign(miembro, { nombre: d.nombre.trim(), telefono: d.telefono?.trim() || null });
      return json(miembro);
    }

    case "PATCH /negocio/empleados/{id}/activo":
    case "PATCH /negocio/repartidores/{id}/activo": {
      const esEmpleado = schemaPath.startsWith("/negocio/empleados");
      const miembro = (esEmpleado ? empleados : repartidores).find((m) => m.id === idTexto);
      if (!miembro) return problema(404, `No existe la cuenta ${idTexto}`);
      if (esEmpleado && "esDueno" in miembro && miembro.esDueno) return problema(422, "El dueño del negocio siempre está activo.");
      miembro.activo = ((await request.json()) as { activo: boolean }).activo;
      if (!miembro.activo && "disponible" in miembro) miembro.disponible = false;
      return json(miembro);
    }

    case "DELETE /negocio/empleados/{id}":
    case "DELETE /negocio/repartidores/{id}": {
      if (!perfilNegocio.esDueno) return problema(403, "Solo el dueño del negocio puede eliminar cuentas");
      const esEmpleado = schemaPath.startsWith("/negocio/empleados");
      const lista: { id: string }[] = esEmpleado ? empleados : repartidores;
      const i = lista.findIndex((m) => m.id === idTexto);
      if (i < 0) return problema(404, esEmpleado ? "No existe esa persona en el negocio" : "No existe ese repartidor en el negocio");
      const miembro = lista[i]!;
      if ("esDueno" in miembro && miembro.esDueno) return problema(422, "No se puede eliminar al dueño del negocio");
      if ("pedidosEnReparto" in miembro && Number(miembro.pedidosEnReparto) > 0) {
        return problema(409, "Hay un reparto en curso. La cuenta podrá eliminarse cuando se entregue");
      }
      lista.splice(i, 1);
      return new Response(null, { status: 204 });
    }

    case "GET /negocio/repartidores": {
      const disponible = url.searchParams.get("disponible") === "true";
      const lista = disponible ? repartidores.filter((r) => r.activo && r.disponible) : repartidores;
      return json([...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")));
    }

    case "GET /localidades":
      return json(localidades);

    case "GET /admin/resumen":
      return json(resumen());

    case "GET /admin/negocios": {
      const activo = url.searchParams.get("activo");
      const lista = activo === null ? negocios : negocios.filter((n) => String(n.activo) === activo);
      return json([...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")));
    }

    case "POST /admin/negocios": {
      const alta = (await request.json()) as AltaNegocio;
      const errores = validarDatos(alta);
      if (!alta.dueno?.nombre?.trim()) errores.push("dueno.nombre: no puede estar vacío");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(alta.dueno?.email ?? "")) errores.push("dueno.email: no es un email válido");
      if (errores.length) return problema(400, "Datos de entrada no válidos", { errores });
      const email = alta.dueno.email.trim().toLowerCase();
      if (negocios.some((n) => n.dueno?.email === email)) return problema(409, `Ya existe una cuenta con el email ${email}`);
      const nuevo: NegocioAdmin = {
        id: Math.max(...negocios.map((n) => n.id)) + 1,
        nombre: alta.nombre.trim(),
        localidad: localidadDe(alta),
        direccion: alta.direccion.trim(),
        telefono: alta.telefono.trim(),
        dueno: { id: crypto.randomUUID(), nombre: alta.dueno.nombre.trim(), email },
        pedidosHoy: 0,
        abierto: false,
        activo: true,
        fechaAlta: new Date().toISOString(),
      };
      negocios.push(nuevo);
      return json(nuevo, 201, { Location: `/admin/negocios/${nuevo.id}` });
    }

    case "PUT /admin/negocios/{id}": {
      if (!negocio) return problema(404, `No existe el negocio ${id}`);
      const datos = (await request.json()) as DatosNegocio;
      const errores = validarDatos(datos);
      if (errores.length) return problema(400, "Datos de entrada no válidos", { errores });
      Object.assign(negocio, {
        nombre: datos.nombre.trim(),
        localidad: localidadDe(datos),
        direccion: datos.direccion.trim(),
        telefono: datos.telefono.trim(),
      });
      return json(negocio);
    }

    case "PATCH /admin/negocios/{id}/activo": {
      if (!negocio) return problema(404, `No existe el negocio ${id}`);
      const { activo } = (await request.json()) as { activo: boolean };
      negocio.activo = activo;
      if (!activo) negocio.abierto = false;
      return json(negocio);
    }

    case "GET /admin/incidencias": {
      const estados = url.searchParams.getAll("estado");
      const negocioId = url.searchParams.get("negocioId");
      return json(
        incidencias
          .filter((i) => estados.length === 0 || estados.includes(i.estado))
          .filter((i) => negocioId === null || i.negocio.id === Number(negocioId))
          .sort(porFechaDesc),
      );
    }

    case "GET /negocio/historico":
    case "GET /admin/pedidos": {
      const admin = schemaPath === "/admin/pedidos";
      const lista = filtrar(todosLosPedidos().filter((x) => admin || x.negocioId === perfilNegocio.negocioId), url.searchParams);
      const pagina = Number(url.searchParams.get("pagina") ?? 0);
      const tamano = Number(url.searchParams.get("tamano") ?? 20);
      if (!Number.isInteger(pagina) || pagina < 0 || !Number.isInteger(tamano) || tamano < 1 || tamano > 100)
        return problema(400, "Datos de entrada no válidos", { errores: ["tamano: debe estar entre 1 y 100"] });
      return json({
        contenido: lista.slice(pagina * tamano, (pagina + 1) * tamano).map(aFila),
        pagina,
        tamano,
        totalElementos: lista.length,
        totalPaginas: Math.ceil(lista.length / tamano),
        resumen: resumir(lista),
      });
    }

    case "GET /negocio/historico/{id}":
    case "GET /admin/pedidos/{id}": {
      const admin = schemaPath.startsWith("/admin/");
      const idHistorico = Number(url.pathname.split("/").at(-1));
      const encontrado = todosLosPedidos().find((x) => x.pedido.id === idHistorico && (admin || x.negocioId === perfilNegocio.negocioId));
      return encontrado ? json(aDetalle(encontrado)) : problema(404, `No existe el pedido ${idHistorico}`);
    }

    case "GET /negocio/historico/exportar":
    case "GET /admin/pedidos/exportar": {
      const admin = schemaPath.startsWith("/admin/");
      const formato = url.searchParams.get("formato");
      if (formato !== "CSV" && formato !== "XLSX") return problema(400, "Datos de entrada no válidos", { errores: ["formato: debe ser CSV o XLSX"] });
      if (formato === "XLSX") return problema(501, "En el modo de demostración solo se exporta a CSV. El Excel (.xlsx) lo genera el backend.");
      const lista = filtrar(todosLosPedidos().filter((x) => admin || x.negocioId === perfilNegocio.negocioId), url.searchParams);
      if (lista.length > 10_000) return problema(422, "Hay más de 10 000 pedidos con estos filtros. Acota las fechas.");
      const porProducto = url.searchParams.get("modo") === "PRODUCTO";
      const negocioId = admin ? Number(url.searchParams.get("negocioId")) || undefined : perfilNegocio.negocioId;
      const nombre = nombreExportacion({
        negocio: negocioId === undefined ? undefined : negocios.find((n) => n.id === negocioId)?.nombre ?? `negocio-${negocioId}`,
        estados: url.searchParams.getAll("estado"),
        soloAceptados: url.searchParams.get("soloAceptados") === "true",
        origen: url.searchParams.get("origen") ?? undefined,
        desde: url.searchParams.get("desde") ?? undefined,
        hasta: url.searchParams.get("hasta") ?? undefined,
        porProducto,
        extension: "csv",
      });
      return new Response(csv(lista, { admin, porProducto }), {
        headers: { "Content-Type": "text/csv; charset=UTF-8", "Content-Disposition": `attachment; filename="${nombre}"` },
      });
    }

    default:
      return (await responderImpresion(request, ruta, url, json, problema))
        ?? (await responderSoporte(request, ruta, url, json, problema))
        ?? problema(404, `El simulador no implementa ${ruta}`);
  }
}
