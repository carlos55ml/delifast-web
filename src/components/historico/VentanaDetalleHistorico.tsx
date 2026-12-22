"use client";

import type { ReactNode } from "react";
import { Boton } from "@/components/ui/Boton";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { EtiquetaEstado } from "@/components/ui/EtiquetaEstado";
import { EtiquetaOrigen } from "@/components/ui/EtiquetaOrigen";
import { Icono } from "@/components/ui/Icono";
import { Modal } from "@/components/ui/Modal";
import { EstadoTabla } from "@/components/ui/Tarjeta";
import { api, datos } from "@/lib/api/client";
import type { EstadoPedido, PedidoHistoricoDetalle, PedidoNegocio } from "@/lib/api/tipos";
import {
  TEXTO_ESTADO_INCIDENCIA, TEXTO_ESTADO_PEDIDO, TEXTO_METODO_PAGO, TEXTO_ORIGEN_INCIDENCIA, TEXTO_TIPO_INCIDENCIA,
  refPedido, euros, fechaHoraCorta, hora, textoCambios,
} from "@/lib/formato";
import { useConsulta } from "@/lib/useConsulta";
import { SeccionTickets } from "../negocio/pedidos/SeccionTickets";
import { type Ambito, diaIso } from "./filtros";

/**
 * N12 / A06 Detalle de un pedido del histórico, de solo lectura, en una ventana centrada:
 * a la izquierda cliente, productos, totales y pago; a la derecha el seguimiento (cambios de
 * estado con hora y autor) y las incidencias. En el negocio, si el pedido se aceptó, también la
 * sección Tickets para ver si salieron y reimprimirlos (como en N14). En la administración el subtítulo dice de qué
 * negocio es.
 */
export function VentanaDetalleHistorico({ ambito, id, onCerrar }: { ambito: Ambito; id?: number; onCerrar: () => void }) {
  return id === undefined ? null : <Contenido key={id} ambito={ambito} id={id} onCerrar={onCerrar} />;
}

const colorPaso: Record<EstadoPedido, string> = {
  RECIBIDO: "bg-neutro-texto-secundario",
  EN_PREPARACION: "bg-estado-aviso",
  LISTO: "bg-estado-listo",
  EN_REPARTO: "bg-marca-naranja",
  ENTREGADO: "bg-estado-exito",
  RECHAZADO: "bg-estado-error",
  CANCELADO: "bg-estado-error",
};

function Contenido({ ambito, id, onCerrar }: { ambito: Ambito; id: number; onCerrar: () => void }) {
  const ruta = { params: { path: { id } } };
  const { datos: detalle, error, recargar } = useConsulta<PedidoHistoricoDetalle>(
    () => (ambito === "admin" ? datos(api.GET("/admin/pedidos/{id}", ruta)) : datos(api.GET("/negocio/historico/{id}", ruta))),
    [ambito, id],
  );

  if (!detalle) {
    return (
      <Modal titulo="Pedido" abierto onCerrar={onCerrar} tamano="medio">
        {error ? <EstadoTabla error onReintentar={recargar}>{error.message}</EstadoTabla> : <EstadoTabla>Cargando el pedido…</EstadoTabla>}
      </Modal>
    );
  }

  const { pedido, negocio, incidencias } = detalle;
  const delNegocio = pedido.origen === "NEGOCIO";
  const cuando = fechaHoraCorta(pedido.fechaCreacion, { conAnio: true });
  const subtitulo = [
    ambito === "admin" && `${negocio.nombre} (${negocio.localidad})`,
    delNegocio ? `Creado${pedido.creadoPor ? ` por ${pedido.creadoPor}` : ""} por teléfono` : "Desde la app",
    cuando,
  ].filter(Boolean).join(" · ");
  // Si el pedido duró más de un día, las horas del seguimiento llevan también la fecha.
  const diaDe = (iso: string) => diaIso(new Date(iso));
  const mismoDia = pedido.historial.every((c) => diaDe(c.fecha) === diaDe(pedido.fechaCreacion));

  return (
    <Modal
      titulo={`Pedido ${refPedido(pedido, ambito === "admin")}`}
      junto={<span className="flex items-center gap-2">{delNegocio && <EtiquetaOrigen />}<EtiquetaEstado estado={pedido.estado} /></span>}
      subtitulo={subtitulo}
      abierto
      onCerrar={onCerrar}
      tamano="medio"
    >
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,320px)] md:gap-7">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-col gap-2.5 rounded-xl bg-neutro-fondo px-4 py-3.5">
            <p className="texto-destacado">{pedido.cliente.nombre}</p>
            <p className="flex items-center gap-2.5 texto-normal">
              <Icono nombre="telefono" />
              {pedido.telefonoContacto}
            </p>
            <p className="flex items-center gap-2.5 texto-normal">
              <Icono nombre="ubicacion" />
              {pedido.direccionEntrega}
            </p>
            {pedido.reparto && (
              <p className="flex items-center gap-2.5 texto-normal">
                <Icono nombre="moto" />
                <span>Repartidor: <span className="font-semibold">{pedido.reparto.repartidor.nombre}</span></span>
              </p>
            )}
          </div>

          <h3 className="mt-1 texto-subtitulo">Productos</h3>
          {pedido.lineas.map((l, i) => (
            <div key={i} className="flex flex-col gap-0.5">
              <Fila izquierda={`${l.cantidad}× ${l.nombreProducto}`} derecha={euros(l.importe)} />
              {l.modificaciones?.length ? <p className="texto-pequeno text-neutro-texto-secundario">{textoCambios(l.modificaciones)}</p> : null}
            </div>
          ))}
          {pedido.nota && (
            <p className="flex items-center gap-2.5 rounded-[0.625rem] bg-estado-nota-fondo px-3 py-2.5 texto-normal">
              <Icono nombre="nota" />
              Nota: {pedido.nota}
            </p>
          )}

          <div className="h-px w-full bg-neutro-borde" />
          <Fila izquierda="Subtotal" derecha={euros(pedido.subtotal)} />
          <Fila izquierda="Gastos de envío" derecha={euros(pedido.gastosEnvio)} />
          <Fila izquierda="Total" derecha={euros(pedido.total)} destacada />
          <Fila izquierda="Pago" derecha={`${TEXTO_METODO_PAGO[pedido.metodoPago]}, al repartidor`} pequena />
          {pedido.motivoRechazo && <Fila izquierda="Motivo del rechazo" derecha={pedido.motivoRechazo} pequena />}
        </div>

        <div className="flex min-w-0 flex-col gap-5 border-t border-neutro-borde pt-5 md:border-t-0 md:border-l md:pt-0 md:pl-7">
          <section aria-labelledby="seguimiento-titulo" className="flex flex-col gap-2.5">
            <h3 id="seguimiento-titulo" className="texto-subtitulo">Seguimiento</h3>
            <ol className="flex flex-col gap-2.5">
              {pedido.historial.map((c, i) => (
                <li key={i} className="flex items-center gap-2.5">
                  <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${colorPaso[c.estadoNuevo]}`} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="texto-destacado">{TEXTO_ESTADO_PEDIDO[c.estadoNuevo]}</span>
                    {c.autor && <span className="truncate texto-pequeno text-neutro-texto-secundario">{c.autor}</span>}
                  </span>
                  <time dateTime={c.fecha} className="shrink-0 texto-pequeno tabular-nums">{mismoDia ? hora(c.fecha) : fechaHoraCorta(c.fecha)}</time>
                </li>
              ))}
            </ol>
          </section>

          {/* Solo el negocio imprime, y solo pedidos aceptados (los demás no tienen ticket). */}
          {ambito === "negocio" && IMPRIMIBLES.has(pedido.estado) && <SeccionTickets pedido={pedido} />}

          <section aria-labelledby="incidencias-titulo" className="flex flex-col gap-2.5">
            <h3 id="incidencias-titulo" className="texto-subtitulo">Incidencias</h3>
            {incidencias.length === 0 && <p className="texto-pequeno text-neutro-texto-secundario">Ninguna</p>}
            {incidencias.map((inc) => (
              <article key={inc.id} className="flex flex-col gap-1.5 rounded-xl bg-neutro-fondo px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="texto-destacado">{TEXTO_TIPO_INCIDENCIA[inc.tipo]}</p>
                  <Etiqueta texto={TEXTO_ESTADO_INCIDENCIA[inc.estado]} tono={inc.estado === "RESUELTA" ? "exito" : "aviso"} />
                </div>
                <p className="texto-pequeno text-neutro-texto-secundario">
                  {TEXTO_ORIGEN_INCIDENCIA[inc.origen]}{inc.autor ? ` · ${inc.autor}` : ""} · {fechaHoraCorta(inc.fechaCreacion)}
                </p>
                <p className="texto-pequeno">{inc.descripcion}</p>
                {inc.respuesta && <p className="texto-pequeno text-neutro-texto-secundario">Respuesta: {inc.respuesta}</p>}
              </article>
            ))}
          </section>
        </div>
      </div>

      <div className="flex justify-end border-t border-neutro-borde pt-4">
        <Boton tipo="secundario" onClick={onCerrar} className="min-w-[10rem]">Cerrar</Boton>
      </div>
    </Modal>
  );
}

const IMPRIMIBLES = new Set<PedidoNegocio["estado"]>(["EN_PREPARACION", "LISTO", "EN_REPARTO", "ENTREGADO"]);

function Fila({ izquierda, derecha, destacada, pequena }: { izquierda: ReactNode; derecha: ReactNode; destacada?: boolean; pequena?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-4 ${destacada ? "texto-destacado" : pequena ? "texto-pequeno" : "texto-normal"}`}>
      <span>{izquierda}</span>
      <span className="text-right">{derecha}</span>
    </div>
  );
}
