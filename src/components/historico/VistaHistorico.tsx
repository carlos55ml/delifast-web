"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CampanaIncidencias } from "@/components/negocio/CabeceraNegocio";
import { useNegocio } from "@/components/negocio/NegocioContexto";
import { Cabecera, useFechaDeHoy } from "@/components/panel/Cabecera";
import { Boton } from "@/components/ui/Boton";
import { EtiquetaEstado } from "@/components/ui/EtiquetaEstado";
import { EtiquetaOrigen } from "@/components/ui/EtiquetaOrigen";
import { Selector } from "@/components/ui/Selector";
import { TarjetaKpi } from "@/components/ui/TarjetaKpi";
import { EstadoTabla } from "@/components/ui/Tarjeta";
import { api, datos } from "@/lib/api/client";
import type { OrdenHistorico, PaginaPedidos, PedidoHistorico } from "@/lib/api/tipos";
import { TEXTO_ESTADO_PEDIDO, TEXTO_METODO_PAGO, refPedido, euros, fechaHoraCorta, hora, plural } from "@/lib/formato";
import { useConsulta } from "@/lib/useConsulta";
import { type Ambito, type Filtros, SOLO_ACEPTADOS, diaCorto, filtrosIniciales, parametros } from "./filtros";
import { ModalExportar } from "./ModalExportar";
import { VentanaDetalleHistorico } from "./VentanaDetalleHistorico";

const TAMANO_PAGINA = 20;

const ESTADOS = Object.entries(TEXTO_ESTADO_PEDIDO) as [keyof typeof TEXTO_ESTADO_PEDIDO, string][];

/**
 * Histórico de pedidos con filtros, cifras del periodo, tabla paginada, detalle y exportación.
 * N11 (negocio, `GET /negocio/historico`) y A05 (administración, `GET /admin/pedidos`): el admin
 * añade la columna y el filtro Negocio y el filtro Localidad, y no muestra la columna Repartidor.
 */
export function VistaHistorico({ ambito, negocioInicial = "" }: {
  ambito: Ambito;
  /** Admin: negocio ya filtrado al llegar (clic en un negocio del Resumen, `?negocio=`). */
  negocioInicial?: string;
}) {
  const hoy = useFechaDeHoy();
  const [filtros, setFiltros] = useState<Filtros>();
  const [pagina, setPagina] = useState(0);
  const [orden, setOrden] = useState<OrdenHistorico>("FECHA_DESC");
  const [detalleId, setDetalleId] = useState<number>();
  const [exportando, setExportando] = useState(false);
  const [masFiltros, setMasFiltros] = useState(false);
  const admin = ambito === "admin";

  // Las fechas por defecto dependen de hoy, que solo se conoce en el navegador.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- inicialización tras conocer la fecha
  useEffect(() => { if (hoy && !filtros) setFiltros({ ...filtrosIniciales(hoy), negocioId: negocioInicial }); }, [hoy, filtros, negocioInicial]);

  // El texto se busca con algo de retraso para no lanzar una consulta por tecla.
  const textoEscrito = filtros?.texto ?? "";
  const [texto, setTexto] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTexto(textoEscrito), 300);
    return () => clearTimeout(t);
  }, [textoEscrito]);

  const filtrosConsulta = filtros && { ...filtros, texto };
  const { datos: resultado, error, cargando, recargar } = useConsulta<PaginaPedidos | undefined>(async () => {
    if (!filtrosConsulta) return undefined;
    const query = { ...parametros(filtrosConsulta, ambito, orden), pagina, tamano: TAMANO_PAGINA };
    return admin
      ? datos(api.GET("/admin/pedidos", { params: { query } }))
      : datos(api.GET("/negocio/historico", { params: { query } }));
  }, [filtrosConsulta, ambito, orden, pagina]);

  // "Actualizar" vuelve a pedir la página actual con los mismos filtros, orden y página: la lista y
  // las cifras de arriba salen de la misma respuesta, así que se actualizan juntas.
  const [actualizadoA, setActualizadoA] = useState<string>();
  // eslint-disable-next-line react-hooks/set-state-in-effect -- hora de la última respuesta, solo en el navegador
  useEffect(() => { if (resultado) setActualizadoA(new Date().toISOString()); }, [resultado]);

  const { datos: repartidores } = useConsulta(async () => (admin ? [] : datos(api.GET("/negocio/repartidores"))), [admin]);
  const { datos: negocios } = useConsulta(async () => (admin ? datos(api.GET("/admin/negocios")) : []), [admin]);
  // En el panel del negocio, su nombre para el fichero exportado (en la administración no hay contexto).
  const { negocio: negocioPanel } = useNegocio();
  const { datos: localidades } = useConsulta(async () => (admin ? datos(api.GET("/localidades")) : []), [admin]);

  const cambiar = (cambio: Partial<Filtros>) => {
    setFiltros((f) => f && { ...f, ...cambio });
    setPagina(0);
  };
  const limpiar = () => {
    if (hoy) setFiltros(filtrosIniciales(hoy));
    setPagina(0);
    setOrden("FECHA_DESC");
  };
  const ordenarPor = (campo: "FECHA" | "TOTAL") => {
    setOrden((o) => (o === `${campo}_DESC` ? `${campo}_ASC` : `${campo}_DESC`));
    setPagina(0);
  };

  // Al cambiar de página, de filtros o de orden, la lista vuelve arriba.
  const lista = useRef<HTMLDivElement>(null);
  useEffect(() => { lista.current?.scrollTo({ top: 0 }); }, [pagina, filtros, orden]);

  // Filtros con valor que en el móvil quedan dentro de "Más filtros".
  const numFiltrosOcultos = filtros
    ? (admin ? [filtros.negocioId, filtros.localidadId] : [filtros.metodoPago, filtros.repartidorId]).concat(filtros.estado, filtros.origen).filter(Boolean).length
    : 0;

  const resumen = resultado?.resumen;
  const pedidos = resultado?.contenido;
  const total = resultado?.totalElementos ?? 0;

  return (
    <>
      <Cabecera
        titulo="Histórico de pedidos"
        subtitulo={admin ? "Todos los negocios de DeliFast" : "Todos los pedidos del negocio, con filtros y exportación"}
        campana={admin ? undefined : <CampanaIncidencias />}
      />
      {/* Solo se desplaza la lista de pedidos: filtros, cifras y acciones quedan fijos arriba. */}
      {/* En el móvil se desplaza la página entera: no hay alto para dejar fijos filtros y cifras. */}
      <main className="flex flex-1 flex-col gap-4 px-4 py-5 md:min-h-0 md:gap-5 md:px-8 md:py-6">
        {/* Filtros */}
        <section aria-label="Filtros del histórico" className="flex shrink-0 flex-wrap items-end gap-3 rounded-2xl bg-white px-5 py-4 shadow-tarjeta">
          <Campo etiqueta="Buscar" ancho="w-full shrink-0 sm:w-[15.625rem]">
            {/* eslint-disable-next-line @next/next/no-img-element -- icono SVG de Figma */}
            <img src="/iconos/buscar.svg" alt="" width={18} height={18} aria-hidden className="size-[1.125rem]" />
            <input
              type="search"
              value={filtros?.texto ?? ""}
              onChange={(e) => cambiar({ texto: e.target.value })}
              maxLength={100}
              placeholder="Nº, cliente o teléfono"
              className="min-w-0 flex-1 bg-transparent texto-pequeno outline-none placeholder:text-neutro-texto-secundario"
            />
          </Campo>
          <Campo etiqueta="Fechas" ancho="w-full shrink-0 sm:w-[19.375rem]">
            <input
              type="date"
              aria-label="Desde"
              value={filtros?.desde ?? ""}
              max={filtros?.hasta || undefined}
              onChange={(e) => cambiar({ desde: e.target.value })}
              className="min-w-0 flex-1 bg-transparent texto-pequeno outline-none"
            />
            <span aria-hidden className="texto-pequeno text-neutro-texto-secundario">–</span>
            <input
              type="date"
              aria-label="Hasta"
              value={filtros?.hasta ?? ""}
              min={filtros?.desde || undefined}
              onChange={(e) => cambiar({ hasta: e.target.value })}
              className="min-w-0 flex-1 bg-transparent texto-pequeno outline-none"
            />
          </Campo>
          <button
            type="button"
            onClick={() => setMasFiltros((v) => !v)}
            aria-expanded={masFiltros}
            className="flex h-11 w-full cursor-pointer items-center justify-center rounded-[0.625rem] border border-neutro-borde texto-destacado hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo sm:hidden"
          >
            {masFiltros ? "Menos filtros" : `Más filtros${numFiltrosOcultos ? ` (${numFiltrosOcultos})` : ""}`}
          </button>
          {/* En el móvil los desplegables se muestran con "Más filtros"; desde 640 px, siempre. */}
          <div className={`${masFiltros ? "grid w-full grid-cols-2 gap-3" : "hidden"} sm:contents`}>
          {admin && (
            <Desplegable etiqueta="Negocio" valor={filtros?.negocioId ?? ""} onCambiar={(negocioId) => cambiar({ negocioId })}
              opciones={[["", "Todos"], ...(negocios ?? []).map((n) => [String(n.id), n.nombre] as [string, string])]} />
          )}
          <Desplegable etiqueta="Estado" valor={filtros?.estado ?? ""} onCambiar={(estado) => cambiar({ estado: estado as Filtros["estado"] })}
            opciones={[["", "Todos"], [SOLO_ACEPTADOS, "Solo aceptados"], ...ESTADOS]} />
          <Desplegable etiqueta="Origen" valor={filtros?.origen ?? ""} onCambiar={(origen) => cambiar({ origen: origen as Filtros["origen"] })}
            opciones={[["", "Todos"], ["APP", "App"], ["NEGOCIO", "Teléfono"]]} />
          {admin ? (
            <Desplegable etiqueta="Localidad" valor={filtros?.localidadId ?? ""} onCambiar={(localidadId) => cambiar({ localidadId })}
              opciones={[["", "Todas"], ...(localidades ?? []).map((l) => [String(l.id), l.nombre] as [string, string])]} />
          ) : (
            <>
              <Desplegable etiqueta="Pago" valor={filtros?.metodoPago ?? ""} onCambiar={(metodoPago) => cambiar({ metodoPago: metodoPago as Filtros["metodoPago"] })}
                opciones={[["", "Todos"], ["EFECTIVO", "Efectivo"], ["TARJETA", "Tarjeta"]]} />
              <Desplegable etiqueta="Repartidor" valor={filtros?.repartidorId ?? ""} onCambiar={(repartidorId) => cambiar({ repartidorId })}
                opciones={[["", "Todos"], ...(repartidores ?? []).map((r) => [r.id, r.nombre] as [string, string])]} />
            </>
          )}
          </div>
        </section>

        {/* Cifras del periodo filtrado (todas las páginas) */}
        <div className="grid shrink-0 grid-cols-2 gap-3 md:flex md:gap-4">
          <TarjetaKpi etiqueta="Pedidos" valor={resumen ? resumen.pedidos.toLocaleString("es-ES") : "—"} tono="neutro"
            detalle={resumen ? `${resumen.pedidosApp.toLocaleString("es-ES")} desde la app · ${resumen.pedidosNegocio.toLocaleString("es-ES")} por teléfono` : "…"} />
          <TarjetaKpi etiqueta="Facturado" valor={resumen ? euros(resumen.facturado) : "—"} tono="neutro"
            titulo="Total de los pedidos entregados, y lo cobrado en efectivo y con tarjeta"
            detalle={resumen ? `Efectivo ${euros(resumen.facturadoEfectivo)} · Tarjeta ${euros(resumen.facturadoTarjeta)}` : "Solo pedidos entregados"} />
          <TarjetaKpi etiqueta="Ticket medio" valor={resumen?.ticketMedio != null ? euros(resumen.ticketMedio) : "—"} tono="neutro"
            detalle={resumen ? `Entre ${plural(resumen.entregados, "pedido entregado", "pedidos entregados")}` : "…"} />
          <TarjetaKpi etiqueta="Cancelados y rechazados" valor={resumen ? resumen.canceladosRechazados.toLocaleString("es-ES") : "—"}
            tono={resumen && resumen.canceladosRechazados > 0 ? "error" : "neutro"}
            detalle={resumen && resumen.pedidos > 0 ? `${porcentaje(resumen.canceladosRechazados, resumen.pedidos)} del periodo` : "Del periodo"} />
        </div>

        {/* Resultados y acciones */}
        <div className="flex shrink-0 flex-wrap items-center gap-3 md:flex-nowrap">
          <p role="status" className="w-full texto-pequeno md:w-auto md:flex-1 text-neutro-texto-secundario">
            {resultado
              ? `${plural(total, "pedido encontrado", "pedidos encontrados")} · ${TEXTO_ORDEN[orden]}${filtros?.desde || filtros?.hasta ? ` · ${rango(filtros)}` : ""}${actualizadoA ? ` · Actualizado a las ${hora(actualizadoA)}` : ""}`
              : "Cargando…"}
          </p>
          <Boton tipo="fantasma" onClick={recargar} disabled={!filtros || cargando} aria-label="Actualizar la lista y las cifras" title="Actualizar la lista y las cifras sin cambiar los filtros" className="gap-2 max-md:flex-1">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden className={`size-[1.125rem] ${cargando && resultado ? "animate-spin" : ""}`}>
              <path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4.5h-4.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {cargando && resultado ? "Actualizando…" : "Actualizar"}
          </Boton>
          <Boton tipo="fantasma" onClick={limpiar} className="max-md:flex-1">Limpiar filtros</Boton>
          <Boton tipo="secundario" disabled={!resultado || total === 0} onClick={() => setExportando(true)} className="gap-2 max-md:flex-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- icono SVG de Figma */}
            <img src="/iconos/descargar.svg" alt="" width={18} height={18} aria-hidden className="size-[1.125rem]" />
            <span className="md:hidden">Exportar</span>
            <span className="hidden md:inline">Exportar CSV / Excel</span>
          </Boton>
        </div>

        {/* Tabla */}
        <section aria-label="Pedidos" className="flex shrink-0 flex-col overflow-hidden rounded-2xl md:min-h-[16.25rem] md:flex-1 md:shrink bg-white shadow-tarjeta">
          {/* relative: los textos sr-only (position: absolute) de las filas se quedan dentro de la lista y no alargan la página. */}
          <div ref={lista} className="relative min-h-0 flex-1 overflow-auto md:overscroll-contain">
            {/* Móvil: una ficha por pedido en lugar de la tabla. */}
            <ul className={`flex flex-col md:hidden ${cargando && pedidos ? "opacity-60 transition-opacity" : ""}`}>
              {pedidos?.map((p) => (
                <li key={p.id} className="border-b border-neutro-borde last:border-b-0">
                  <button type="button" onClick={() => setDetalleId(p.id)}
                    className="flex w-full cursor-pointer flex-col gap-1.5 px-4 py-3 text-left hover:bg-marca-rojo-claro/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-marca-rojo">
                    <span className="flex items-center gap-2">
                      <span className="texto-destacado tabular-nums" title={p.codigo}>{refPedido(p, admin)}</span>
                      <time dateTime={p.fechaCreacion} className="flex-1 texto-pequeno text-neutro-texto-secundario tabular-nums">{fechaHoraCorta(p.fechaCreacion)}</time>
                      <span className="texto-destacado tabular-nums">{euros(p.total)}</span>
                    </span>
                    <span className="truncate texto-pequeno">
                      {admin ? `${p.negocio.nombre} · ${p.negocio.localidad}` : p.cliente}
                    </span>
                    <span className="flex flex-wrap items-center gap-2 texto-pequeno text-neutro-texto-secundario">
                      <EtiquetaEstado estado={p.estado} />
                      {p.origen === "NEGOCIO" ? <EtiquetaOrigen /> : <span>App</span>}
                      <span>· {TEXTO_METODO_PAGO[p.metodoPago]}</span>
                      {admin && <span className="min-w-0 truncate">· {p.cliente}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <table className="hidden w-full min-w-[60rem] border-collapse text-left md:table">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-neutro-borde bg-white texto-etiqueta text-neutro-texto-secundario shadow-[0_1px_0_var(--color-neutro-borde)]">
                  <th className={`${admin ? "w-[9.5rem]" : "w-[5.75rem]"} py-3 pr-4 pl-5 font-medium`}>{admin ? "Código" : "Nº"}</th>
                  <th className="w-[9.375rem] py-3 pr-4 font-medium" aria-sort={ariaSort(orden, "FECHA")}>
                    <BotonOrden activo={orden.startsWith("FECHA")} descendente={orden === "FECHA_DESC"} onClick={() => ordenarPor("FECHA")}>Fecha y hora</BotonOrden>
                  </th>
                  {admin && <th className="w-[12.5rem] py-3 pr-4 font-medium">Negocio</th>}
                  <th className="py-3 pr-4 font-medium">Cliente</th>
                  <th className="w-[6.875rem] py-3 pr-4 font-medium">Origen</th>
                  <th className="w-[6rem] py-3 pr-4 text-right font-medium" aria-sort={ariaSort(orden, "TOTAL")}>
                    <BotonOrden activo={orden.startsWith("TOTAL")} descendente={orden === "TOTAL_DESC"} onClick={() => ordenarPor("TOTAL")}>Total</BotonOrden>
                  </th>
                  <th className="w-[6.25rem] py-3 pr-4 pl-4 font-medium">Pago</th>
                  {!admin && <th className="w-[8.75rem] py-3 pr-4 font-medium">Repartidor</th>}
                  <th className="w-[7.75rem] py-3 pr-4 font-medium">Estado</th>
                  <th className="w-[2.75rem] py-3 pr-5"><span className="sr-only">Ver detalle</span></th>
                </tr>
              </thead>
              <tbody className={cargando && pedidos ? "opacity-60 transition-opacity" : undefined}>
                {pedidos?.map((p) => (
                  <FilaPedido key={p.id} pedido={p} admin={admin} onAbrir={() => setDetalleId(p.id)} />
                ))}
              </tbody>
            </table>
            <div className="px-5">
              {cargando && !pedidos && <EstadoTabla>Cargando el histórico…</EstadoTabla>}
              {error && <EstadoTabla error onReintentar={recargar}>{error.message}</EstadoTabla>}
              {pedidos?.length === 0 && <EstadoTabla>No hay pedidos con estos filtros.</EstadoTabla>}
            </div>
          </div>
          {resultado && resultado.totalPaginas > 1 && (
            <Paginacion pagina={resultado.pagina} totalPaginas={resultado.totalPaginas} tamano={resultado.tamano} total={total} onIr={setPagina} />
          )}
        </section>
      </main>

      <VentanaDetalleHistorico ambito={ambito} id={detalleId} onCerrar={() => setDetalleId(undefined)} />
      {filtrosConsulta && (
        <ModalExportar
          abierto={exportando}
          onCerrar={() => setExportando(false)}
          ambito={ambito}
          filtros={filtrosConsulta}
          orden={orden}
          total={total}
          resumenFiltros={describirFiltros(filtrosConsulta, { negocios, localidades, repartidores })}
          nombreNegocio={admin
            ? negocios?.find((n) => String(n.id) === filtrosConsulta.negocioId)?.nombre
            : negocioPanel?.nombre}
        />
      )}
    </>
  );
}

const TEXTO_ORDEN: Record<OrdenHistorico, string> = {
  FECHA_DESC: "del más reciente al más antiguo",
  FECHA_ASC: "del más antiguo al más reciente",
  TOTAL_DESC: "de mayor a menor importe",
  TOTAL_ASC: "de menor a mayor importe",
};

const porcentaje = (parte: number, total: number) =>
  `${new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 }).format((parte / total) * 100)} %`;

function rango(f?: Filtros) {
  if (!f) return "";
  if (f.desde && f.hasta) return `${diaCorto(f.desde)} – ${diaCorto(f.hasta)}`;
  return f.desde ? `desde el ${diaCorto(f.desde)}` : `hasta el ${diaCorto(f.hasta)}`;
}

/** Texto de los filtros aplicados para el modal de exportar ("01/12/2026 – 17/12/2026 · Todos los estados · …"). */
function describirFiltros(f: Filtros, listas: {
  negocios?: { id: number; nombre: string }[];
  localidades?: { id: number; nombre: string }[];
  repartidores?: { id: string; nombre: string }[];
}): string {
  const partes = [
    f.desde || f.hasta ? rango(f) : "Todas las fechas",
    f.texto.trim() && `Búsqueda “${f.texto.trim()}”`,
    f.negocioId && `Negocio: ${listas.negocios?.find((n) => String(n.id) === f.negocioId)?.nombre ?? f.negocioId}`,
    f.localidadId && `Localidad: ${listas.localidades?.find((l) => String(l.id) === f.localidadId)?.nombre ?? f.localidadId}`,
    f.estado === SOLO_ACEPTADOS ? "Solo aceptados (sin cancelados ni rechazados)" : f.estado ? `Estado: ${TEXTO_ESTADO_PEDIDO[f.estado]}` : "Todos los estados",
    f.origen ? `Origen: ${f.origen === "APP" ? "App" : "Teléfono"}` : "App y teléfono",
    f.metodoPago && `Pago: ${TEXTO_METODO_PAGO[f.metodoPago]}`,
    f.repartidorId && `Repartidor: ${listas.repartidores?.find((r) => r.id === f.repartidorId)?.nombre ?? "—"}`,
  ];
  return partes.filter(Boolean).join(" · ");
}

const ariaSort = (orden: OrdenHistorico, campo: "FECHA" | "TOTAL") =>
  orden.startsWith(campo) ? (orden.endsWith("DESC") ? "descending" : "ascending") : undefined;

function BotonOrden({ activo, descendente, onClick, children }: { activo: boolean; descendente: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`inline-flex cursor-pointer items-center gap-1 rounded hover:text-neutro-texto focus-visible:outline-2 focus-visible:outline-marca-rojo ${activo ? "text-neutro-texto" : ""}`}>
      {children}
      <span aria-hidden className={activo ? "" : "opacity-40"}>{activo && !descendente ? "↑" : "↓"}</span>
    </button>
  );
}

function FilaPedido({ pedido: p, admin, onAbrir }: { pedido: PedidoHistorico; admin: boolean; onAbrir: () => void }) {
  return (
    <tr onClick={onAbrir} className="cursor-pointer texto-pequeno odd:bg-white even:bg-neutro-gris/70 hover:bg-marca-rojo-claro/60">
      <td className="py-4 pr-4 pl-5 whitespace-nowrap">
        <button type="button" onClick={(e) => { e.stopPropagation(); onAbrir(); }} title={p.codigo}
          className="cursor-pointer rounded texto-destacado tabular-nums hover:underline focus-visible:outline-2 focus-visible:outline-marca-rojo">
          {refPedido(p, admin)}
          <span className="sr-only">: ver detalle</span>
        </button>
      </td>
      <td className="py-4 pr-4 whitespace-nowrap text-neutro-texto-secundario tabular-nums">
        <time dateTime={p.fechaCreacion}>{fechaHoraCorta(p.fechaCreacion)}</time>
      </td>
      {admin && (
        <td className="max-w-[12.5rem] py-4 pr-4">
          <span className="block truncate">{p.negocio.nombre}</span>
          <span className="block truncate texto-etiqueta text-neutro-texto-secundario">{p.negocio.localidad}</span>
        </td>
      )}
      <td className="max-w-[15rem] truncate py-4 pr-4">{p.cliente}</td>
      <td className="py-4 pr-4">{p.origen === "NEGOCIO" ? <EtiquetaOrigen /> : <span className="text-neutro-texto-secundario">App</span>}</td>
      <td className="py-4 pr-4 text-right whitespace-nowrap tabular-nums">{euros(p.total)}</td>
      <td className="py-4 pr-4 pl-4 text-neutro-texto-secundario">{TEXTO_METODO_PAGO[p.metodoPago]}</td>
      {!admin && <td className="max-w-[8.75rem] truncate py-4 pr-4">{p.repartidor ?? "—"}</td>}
      <td className="py-4 pr-4"><EtiquetaEstado estado={p.estado} /></td>
      <td className="py-4 pr-5">
        {/* eslint-disable-next-line @next/next/no-img-element -- icono SVG de Figma */}
        <img src="/iconos/chevron-derecha.svg" alt="" width={18} height={18} aria-hidden className="size-[1.125rem]" />
      </td>
    </tr>
  );
}

/** Caja de filtro de Figma ("Filtro web"): etiqueta encima y caja blanca con borde. */
function Campo({ etiqueta, ancho = "min-w-[6.875rem] flex-1", children }: { etiqueta: string; ancho?: string; children: ReactNode }) {
  return (
    <label className={`flex flex-col gap-1.5 ${ancho}`}>
      <span className="texto-etiqueta text-neutro-texto-secundario">{etiqueta}</span>
      <span className="flex h-11 items-center gap-2 rounded-[0.625rem] border border-neutro-borde bg-white px-3 focus-within:border-marca-rojo">
        {children}
      </span>
    </label>
  );
}

function Desplegable({ etiqueta, valor, opciones, onCambiar }: {
  etiqueta: string;
  valor: string;
  opciones: [valor: string, texto: string][];
  onCambiar: (valor: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-w-[7.5rem] flex-1 flex-col gap-1.5">
      <span id={id} className="texto-etiqueta text-neutro-texto-secundario">{etiqueta}</span>
      <Selector
        valor={valor}
        onCambiar={onCambiar}
        opciones={opciones.map(([v, t]) => ({ valor: v, texto: t }))}
        etiquetadoPor={id}
        estiloLista="texto-pequeno"
        className="h-11 rounded-[0.625rem] border border-neutro-borde bg-white px-3 texto-pequeno hover:border-neutro-texto-secundario/50 focus-visible:border-marca-rojo aria-expanded:border-marca-rojo"
      />
    </div>
  );
}

/** Pie de la tabla: "Mostrando 1–20 de 168" y los botones de página (1 2 3 … 24). */
function Paginacion({ pagina, totalPaginas, tamano, total, onIr }: {
  pagina: number;
  totalPaginas: number;
  tamano: number;
  total: number;
  onIr: (pagina: number) => void;
}) {
  const visibles = paginasVisibles(pagina, totalPaginas);
  const boton = "flex h-10 min-w-10 items-center justify-center rounded-lg px-2 texto-pequeno tabular-nums focus-visible:outline-2 focus-visible:outline-marca-rojo";
  return (
    <nav aria-label="Páginas del histórico" className="flex flex-wrap items-center gap-1.5 border-t border-neutro-borde px-4 py-3 md:px-5">
      <p className="w-full texto-pequeno md:w-auto md:flex-1 text-neutro-texto-secundario">
        Mostrando {pagina * tamano + 1}–{Math.min((pagina + 1) * tamano, total)} de {total.toLocaleString("es-ES")}
      </p>
      <button type="button" disabled={pagina === 0} onClick={() => onIr(pagina - 1)} aria-label="Página anterior"
        className={`${boton} cursor-pointer border border-neutro-borde bg-white disabled:cursor-not-allowed disabled:opacity-40`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- icono SVG de Figma */}
        <img src="/iconos/chevron-izquierda.svg" alt="" width={16} height={16} className="size-4" />
      </button>
      {visibles.map((p, i) =>
        p === null ? (
          <span key={`hueco-${i}`} aria-hidden className={`${boton} border border-neutro-borde bg-white`}>…</span>
        ) : (
          <button key={p} type="button" onClick={() => onIr(p)} aria-current={p === pagina ? "page" : undefined}
            className={`${boton} cursor-pointer ${p === pagina ? "bg-marca-rojo-claro texto-destacado text-marca-rojo" : "border border-neutro-borde bg-white hover:bg-neutro-fondo"}`}>
            {p + 1}
          </button>
        ),
      )}
      <button type="button" disabled={pagina >= totalPaginas - 1} onClick={() => onIr(pagina + 1)} aria-label="Página siguiente"
        className={`${boton} cursor-pointer border border-neutro-borde bg-white disabled:cursor-not-allowed disabled:opacity-40`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- icono SVG de Figma */}
        <img src="/iconos/chevron-derecha.svg" alt="" width={16} height={16} className="size-4" />
      </button>
    </nav>
  );
}

/** Páginas a mostrar (base 0) con huecos (null): la primera, la última y las de alrededor de la actual. */
export function paginasVisibles(actual: number, total: number): (number | null)[] {
  const paginas = new Set([0, total - 1, actual - 1, actual, actual + 1].filter((p) => p >= 0 && p < total));
  if (actual <= 2) [1, 2].forEach((p) => p < total && paginas.add(p));
  if (actual >= total - 3) [total - 2, total - 3].forEach((p) => p >= 0 && paginas.add(p));
  const ordenadas = [...paginas].sort((a, b) => a - b);
  const resultado: (number | null)[] = [];
  ordenadas.forEach((p, i) => {
    if (i > 0 && p - ordenadas[i - 1]! > 1) resultado.push(null);
    resultado.push(p);
  });
  return resultado;
}
