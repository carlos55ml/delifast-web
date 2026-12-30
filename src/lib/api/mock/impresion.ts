import type {
  AgenteImpresion, DatosImpresora, Impresora, MotivoTrabajo, PedidoNegocio, ResumenImpresion, SolicitudReimpresion, TipoTicket, TrabajoPedido,
} from "../tipos";
import { carta, miNegocio, pedidos, perfilNegocio } from "./datosNegocio";
import { todosLosPedidos } from "./historico";

/**
 * Impresión de tickets en el simulador (contrato v0.13.0, /negocio/impresion/**). Hace de
 * backend y de DeliFast Print a la vez: un trabajo PENDIENTE pasa a IMPRESO al momento si su
 * ordenador está conectado. Empieza como N17 de Figma: "PC Mostrador" con la Impresora principal
 * (ticket completo) y una Xprinter XP-80 de red sin configurar.
 */

const ahora = () => new Date().toISOString();
const haceMin = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
/** Lo que tarda el "programa" en imprimir un trabajo. */
const IMPRESION_MS = 1500;

let siguienteAgente = 1;
let siguienteImpresora = 11;
let siguienteTrabajo = 501;

function impresora(d: Partial<Impresora> & Pick<Impresora, "agenteId" | "nombre" | "conexion" | "clave">): Impresora {
  return {
    id: siguienteImpresora++, nombreSistema: null, host: null, puerto: null, detectada: true, configurada: false, tipoTicket: null,
    categoriaIds: [], anchoPapel: 80, copias: 1, activa: false, ultimoError: null, ...d,
  };
}

const mostrador: AgenteImpresion = {
  id: siguienteAgente++, nombre: "PC Mostrador", nombreEquipo: "PC-MOSTRADOR", sistemaOperativo: "WINDOWS", version: "1.0.0", actualizado: true,
  conectado: true, ultimaConexion: ahora(), vinculadoEn: haceMin(60 * 24 * 3), impresoras: [],
};
mostrador.impresoras.push(
  impresora({
    agenteId: mostrador.id, nombre: "Impresora principal", conexion: "SISTEMA", clave: "SISTEMA:EPSON TM-T20III", nombreSistema: "EPSON TM-T20III",
    configurada: true, tipoTicket: "COMPLETO", activa: true,
  }),
  impresora({ agenteId: mostrador.id, nombre: "Xprinter XP-80", conexion: "RED", clave: "RED:192.168.1.50:9100", host: "192.168.1.50", puerto: 9100 }),
);

export const agentes: AgenteImpresion[] = [mostrador];
const trabajos: (TrabajoPedido & { creado: number })[] = [];

const todasLasImpresoras = () => agentes.flatMap((a) => a.impresoras);
const imprimen = () => todasLasImpresoras().filter((i) => i.activa && i.configurada && i.tipoTicket);
const ACEPTADOS = new Set(["EN_PREPARACION", "LISTO", "EN_REPARTO", "ENTREGADO"]);

function nuevoTrabajo(imp: Impresora, tipo: TipoTicket, motivo: MotivoTrabajo, pedidoId: number | null, creadoEn = ahora()) {
  const t = {
    id: siguienteTrabajo++, pedidoId, impresoraId: imp.id, impresoraNombre: imp.nombre, tipoTicket: tipo, motivo, estado: "PENDIENTE" as const,
    error: null, creadoEn, impresoEn: null, creadoPor: motivo === "REIMPRESION" || motivo === "PRUEBA" ? perfilNegocio.nombre : null, creado: Date.now(),
  };
  trabajos.push(t);
  return t;
}

/** Parcial (COCINA): ¿alguna línea del pedido es de sus categorías? (lista vacía = todas). */
function tieneAlgoQueImprimir(imp: Impresora, pedido: PedidoNegocio) {
  if (imp.tipoTicket !== "COCINA" || imp.categoriaIds.length === 0) return true;
  const categoriaDe = new Map(carta.flatMap((c) => c.productos.map((p) => [p.nombre, c.id] as const)));
  return pedido.lineas.some((l) => imp.categoriaIds.includes(categoriaDe.get(l.nombreProducto) ?? -1));
}

/** Al aceptar, al crear por teléfono o al reimprimir: un trabajo por impresora que tenga algo que imprimir. */
export function encolarTrabajos(pedido: PedidoNegocio, motivo: MotivoTrabajo, filtro: SolicitudReimpresion = {}) {
  const creados = imprimen()
    .filter((i) => (filtro.impresoraId ? i.id === filtro.impresoraId : !filtro.tipoTicket || i.tipoTicket === filtro.tipoTicket))
    .filter((i) => tieneAlgoQueImprimir(i, pedido))
    .map((i) => nuevoTrabajo(i, i.tipoTicket!, motivo, pedido.id));
  pedido.impresion = resumen(pedido);
  return creados;
}

/** Al anular un pedido: sus tickets aún en cola no se imprimen (como el backend, v0.16.0). */
export function descartarTrabajos(pedido: PedidoNegocio) {
  for (const t of trabajos) if (t.pedidoId === pedido.id && t.estado === "PENDIENTE") Object.assign(t, { estado: "ERROR", error: "Descartado: pedido anulado" });
  pedido.impresion = resumen(pedido);
}

/** El "programa" imprime lo pendiente de los ordenadores conectados. */
function avanzar() {
  for (const t of trabajos) {
    if (t.estado !== "PENDIENTE" || Date.now() - t.creado < IMPRESION_MS) continue;
    const imp = todasLasImpresoras().find((i) => i.id === t.impresoraId);
    const agente = agentes.find((a) => a.id === imp?.agenteId);
    if (!imp || !agente?.conectado) continue;
    t.estado = "IMPRESO";
    t.impresoEn = ahora();
    imp.ultimoError = null;
  }
  for (const a of agentes) if (a.conectado) a.ultimaConexion = new Date(Date.now() - 5000).toISOString();
}

const deUnPedido = (pedidoId: number) => trabajos.filter((t) => t.pedidoId === pedidoId && t.motivo !== "PRUEBA");

function resumen(pedido: PedidoNegocio): ResumenImpresion | null {
  const ultimos = [...new Map(deUnPedido(pedido.id).map((t) => [t.impresoraId, t])).values()];
  if (!ultimos.length) return ACEPTADOS.has(pedido.estado) ? "SIN_IMPRESORAS" : null;
  if (ultimos.some((t) => t.estado === "ERROR")) return "ERROR";
  if (ultimos.some((t) => t.estado === "PENDIENTE" || t.estado === "ENVIADO")) return "PENDIENTE";
  return "IMPRESO";
}

/** Pone al día `impresion` de los pedidos antes de cada respuesta del simulador. */
export function actualizarImpresion() {
  avanzar();
  for (const p of pedidos) p.impresion = resumen(p);
}

/** El trabajo como lo da la API (sin la marca interna `creado`). */
function sinCampos(t: TrabajoPedido & { creado?: number }): TrabajoPedido {
  const copia = { ...t };
  delete copia.creado;
  return copia;
}

// Pedidos ya aceptados del tablero: sus tickets salieron al aceptarlos (José Martín, sin papel, para N14b).
for (const p of pedidos.filter((p) => ACEPTADOS.has(p.estado))) {
  const aceptado = p.historial.find((c) => c.estadoNuevo === "EN_PREPARACION")?.fecha ?? p.fechaCreacion;
  for (const t of encolarTrabajos(p, p.origen === "NEGOCIO" ? "CREACION" : "ACEPTACION")) {
    t.creadoEn = aceptado;
    if (p.cliente.nombre === "José Martín") Object.assign(t, { estado: "ERROR", error: "Sin papel" });
    else Object.assign(t, { estado: "IMPRESO", impresoEn: aceptado });
  }
}
actualizarImpresion();

// ---------------------------------------------------------------------------------------------

type Respuesta = (cuerpo: unknown, status?: number) => Response;
type RespuestaProblema = (status: number, detail: string, extra?: { errores?: string[] }) => Response;

const CODIGO = /^[A-Z2-9]{4}-?[A-Z2-9]{4}$/;
const codigoNormal = (c: string) => decodeURIComponent(c).toUpperCase().replace("-", "").replace(/^(.{4})/, "$1-");
const pendientes = new Map<string, { nombreEquipo: string; expiraEn: string }>();

/** Responde las rutas de impresión, o undefined si la ruta no es de impresión. */
export async function responderImpresion(request: Request, ruta: string, url: URL, json: Respuesta, problema: RespuestaProblema): Promise<Response | undefined> {
  const partes = url.pathname.split("/");
  const id = Number(partes[4]);

  switch (ruta) {
    case "GET /negocio/impresion/agentes":
      avanzar();
      return json(agentes);

    case "GET /negocio/impresion/descarga":
      return json({
        version: "1.0.0",
        publicadoEn: haceMin(60 * 24 * 5),
        instaladores: {
          WINDOWS: "https://github.com/carlos55ml/delifast-print/releases/download/v1.0.0/DeliFastPrint-1.0.0.msi",
          LINUX: "https://github.com/carlos55ml/delifast-print/releases/download/v1.0.0/delifast-print_1.0.0_amd64.deb",
        },
      });

    case "GET /negocio/impresion/vinculaciones/{codigo}": {
      // En la demostración no hay programa: cualquier código con buen formato es un ordenador nuevo.
      const codigo = codigoNormal(partes[4] ?? "");
      if (!CODIGO.test(codigo)) return problema(404, "Ese código no existe o ha caducado. Pide uno nuevo en DeliFast Print.");
      const p = pendientes.get(codigo) ?? { nombreEquipo: "PC-COCINA", expiraEn: new Date(Date.now() + 10 * 60_000).toISOString() };
      pendientes.set(codigo, p);
      return json({ codigo, nombreEquipo: p.nombreEquipo, sistemaOperativo: "WINDOWS", expiraEn: p.expiraEn });
    }

    case "POST /negocio/impresion/vinculaciones/{codigo}/confirmar": {
      const codigo = codigoNormal(partes[4] ?? "");
      const { nombre } = (await request.json()) as { nombre?: string };
      if (!nombre?.trim()) return problema(400, "Datos de entrada no válidos", { errores: ["nombre: no puede estar vacío"] });
      if (!CODIGO.test(codigo)) return problema(404, "Ese código no existe o ha caducado. Pide uno nuevo en DeliFast Print.");
      pendientes.delete(codigo);
      const agente: AgenteImpresion = {
        id: siguienteAgente++, nombre: nombre.trim(), nombreEquipo: "PC-COCINA", sistemaOperativo: "WINDOWS", version: "1.0.0", actualizado: true,
        conectado: true, ultimaConexion: ahora(), vinculadoEn: ahora(), impresoras: [],
      };
      agentes.push(agente);
      // El programa informa enseguida de la impresora que ve en ese ordenador.
      setTimeout(() => agente.impresoras.push(impresora({
        agenteId: agente.id, nombre: "Star TSP143", conexion: "SISTEMA", clave: "SISTEMA:Star TSP143", nombreSistema: "Star TSP143",
      })), 2000);
      return json(agente);
    }

    case "PATCH /negocio/impresion/agentes/{id}": {
      const agente = agentes.find((a) => a.id === id);
      if (!agente) return problema(404, `No existe el ordenador ${id}`);
      const { nombre } = (await request.json()) as { nombre?: string };
      if (!nombre?.trim()) return problema(400, "Datos de entrada no válidos", { errores: ["nombre: no puede estar vacío"] });
      agente.nombre = nombre.trim();
      return json(agente);
    }

    case "DELETE /negocio/impresion/agentes/{id}": {
      const i = agentes.findIndex((a) => a.id === id);
      if (i < 0) return problema(404, `No existe el ordenador ${id}`);
      const ids = new Set(agentes[i]!.impresoras.map((imp) => imp.id));
      for (const t of trabajos) if (ids.has(t.impresoraId) && (t.estado === "PENDIENTE" || t.estado === "ENVIADO")) Object.assign(t, { estado: "ERROR", error: "Ordenador desvinculado" });
      agentes.splice(i, 1);
      return new Response(null, { status: 204 });
    }

    case "PATCH /negocio/impresion/impresoras/{id}": {
      const imp = todasLasImpresoras().find((i) => i.id === id);
      if (!imp) return problema(404, `No existe la impresora ${id}`);
      const d = (await request.json()) as DatosImpresora;
      const errores: string[] = [];
      if (d.nombre !== undefined && !d.nombre.trim()) errores.push("nombre: no puede estar vacío");
      if (d.copias !== undefined && (!Number.isInteger(d.copias) || d.copias < 1 || d.copias > 3)) errores.push("copias: debe estar entre 1 y 3");
      if (d.anchoPapel !== undefined && d.anchoPapel !== 58 && d.anchoPapel !== 80) errores.push("anchoPapel: debe ser 58 u 80");
      if (errores.length) return problema(400, "Datos de entrada no válidos", { errores });
      if (d.categoriaIds?.some((c) => !carta.some((cat) => cat.id === c))) return problema(422, "Alguna categoría no es de tu negocio.");
      Object.assign(imp, { ...d, nombre: d.nombre?.trim() ?? imp.nombre });
      imp.configurada = imp.tipoTicket !== null;
      return json(imp);
    }

    case "POST /negocio/impresion/impresoras/{id}/prueba": {
      const imp = todasLasImpresoras().find((i) => i.id === id);
      if (!imp) return problema(404, `No existe la impresora ${id}`);
      const texto = await request.text();
      const d = (texto ? JSON.parse(texto) : {}) as { tipoTicket?: TipoTicket };
      return json(sinCampos(nuevoTrabajo(imp, d.tipoTicket ?? imp.tipoTicket ?? "COMPLETO", "PRUEBA", null)), 202);
    }

    case "GET /negocio/impresion/trabajos/{id}": {
      avanzar();
      const t = trabajos.find((t) => t.id === id);
      return t ? json(sinCampos(t)) : problema(404, `No existe el trabajo ${id}`);
    }

    case "GET /negocio/pedidos/{id}/impresion":
    case "POST /negocio/pedidos/{id}/imprimir": {
      // También los del histórico (pedidos pasados del negocio).
      const pedido = todosLosPedidos().find((x) => x.negocioId === miNegocio.id && x.pedido.id === Number(partes[3]))?.pedido;
      if (!pedido) return problema(404, `No existe el pedido ${partes[3]}`);
      if (ruta.startsWith("GET")) {
        avanzar();
        return json({ resumen: resumen(pedido) ?? "SIN_IMPRESORAS", trabajos: deUnPedido(pedido.id).map(sinCampos) });
      }
      if (!ACEPTADOS.has(pedido.estado)) return problema(422, "Solo se pueden imprimir los pedidos aceptados.");
      const texto = await request.text();
      const creados = encolarTrabajos(pedido, "REIMPRESION", texto ? (JSON.parse(texto) as SolicitudReimpresion) : {});
      if (!creados.length) return problema(409, "No hay ninguna impresora configurada que pueda imprimir este ticket.");
      return json({ trabajos: creados.map(sinCampos) }, 202);
    }

    default:
      return undefined;
  }
}
