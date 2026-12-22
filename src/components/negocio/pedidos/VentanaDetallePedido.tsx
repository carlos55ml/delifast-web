"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Boton } from "@/components/ui/Boton";
import { Chip } from "@/components/ui/Chip";
import { EtiquetaEstado } from "@/components/ui/EtiquetaEstado";
import { EtiquetaOrigen } from "@/components/ui/EtiquetaOrigen";
import { Icono } from "@/components/ui/Icono";
import { Modal } from "@/components/ui/Modal";
import { api, datos } from "@/lib/api/client";
import { config } from "@/lib/config";
import { imprimirPedidoEnNavegador } from "@/lib/impresion";
import type { PedidoNegocio } from "@/lib/api/tipos";
import { TEXTO_ESTADO_PEDIDO, TEXTO_METODO_PAGO, TEXTO_TIPO_INCIDENCIA, refPedido, euros, hora, textoCambios } from "@/lib/formato";
import { useIncidencias } from "../IncidenciasContexto";
import { useNegocio } from "../NegocioContexto";
import { SeccionTickets, useImpresorasActivas } from "./SeccionTickets";

const TIEMPOS = [15, 25, 35, 45];
const ACEPTADOS = new Set<PedidoNegocio["estado"]>(["EN_PREPARACION", "LISTO", "EN_REPARTO", "ENTREGADO"]);
/** Aceptado y sin entregar: se puede anular (→ CANCELADO, contrato v0.16.0). */
const ANULABLES = new Set<PedidoNegocio["estado"]>(["EN_PREPARACION", "LISTO", "EN_REPARTO"]);

/**
 * N02 Detalle del pedido: datos del cliente, productos, totales y la acción de su estado.
 * RECIBIDO: elegir tiempo estimado y aceptar, o rechazar con motivo (RF-15). Después muestra el
 * historial de estados con sus horas (RF-16) y el siguiente paso. Si lo creó el negocio (N10,
 * RF-32) muestra la etiqueta "Teléfono", quién lo creó y que no se puede editar.
 * Aceptado y sin entregar se puede anular, con confirmación: pasa a CANCELADO sin motivo.
 * Se abre en una ventana centrada: a la izquierda cliente, productos y totales; a la derecha el
 * estado (tiempo estimado o rechazo, o el historial) y las acciones.
 * Aceptado, lleva la sección Tickets con su estado y "Reimprimir ticket" (N10, N14, N14b). Al
 * aceptar salen los tickets solos (por DeliFast Print; en la demostración, por el navegador).
 */
export function VentanaDetallePedido({ pedido, ocupado, onCerrar, onAccion, onAsignar }: {
  pedido?: PedidoNegocio;
  ocupado: boolean;
  onCerrar: () => void;
  onAccion: (id: number, accion: () => Promise<PedidoNegocio>) => Promise<boolean>;
  onAsignar: (id: number) => void;
}) {
  // key: al cambiar de pedido se reinician el tiempo elegido y el rechazo
  return pedido ? <Contenido key={pedido.id} pedido={pedido} ocupado={ocupado} onCerrar={onCerrar} onAccion={onAccion} onAsignar={onAsignar} /> : null;
}

function Contenido({ pedido, ocupado, onCerrar, onAccion, onAsignar }: Parameters<typeof VentanaDetallePedido>[0] & { pedido: PedidoNegocio }) {
  const [tiempo, setTiempo] = useState(25);
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [anulando, setAnulando] = useState(false);
  const id = pedido.id;
  const ruta = { params: { path: { id } } };

  const { negocio } = useNegocio();
  const impresoras = useImpresorasActivas();
  const aceptar = async () => {
    if (await onAccion(id, () => datos(api.POST("/pedidos/{id}/aceptar", { ...ruta, body: { tiempoEstimadoMin: tiempo } })))) {
      onCerrar();
      if (config.demo) imprimirPedidoEnNavegador({
        ...pedido,
        tiempoEstimadoMin: tiempo,
        historial: [...pedido.historial, { estadoAnterior: pedido.estado, estadoNuevo: "EN_PREPARACION", fecha: new Date().toISOString() }],
      }, negocio).catch(() => {});
    }
  };
  const rechazar = async () => {
    if (await onAccion(id, () => datos(api.POST("/pedidos/{id}/rechazar", { ...ruta, body: { motivo: motivo.trim() } })))) onCerrar();
  };
  const listo = () => onAccion(id, () => datos(api.POST("/pedidos/{id}/listo", ruta)));
  const anular = async () => {
    if (await onAccion(id, () => datos(api.POST("/pedidos/{id}/anular", ruta)))) onCerrar();
    else setAnulando(false);
  };
  const anulable = ANULABLES.has(pedido.estado);
  const delNegocio = pedido.origen === "NEGOCIO";
  const incidencia = useIncidencias().abiertaPorPedido.get(id);

  return (
    <Modal
      titulo={`Pedido ${refPedido(pedido)}`}
      junto={<span className="flex items-center gap-2">{delNegocio && <EtiquetaOrigen />}<EtiquetaEstado estado={pedido.estado} /></span>}
      subtitulo={delNegocio
        ? `Creado${pedido.creadoPor ? ` por ${pedido.creadoPor}` : ""} a las ${hora(pedido.fechaCreacion)}`
        : `Recibido a las ${hora(pedido.fechaCreacion)}`}
      abierto
      onCerrar={onCerrar}
      tamano="medio"
    >
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:gap-7">
        <div className="flex min-w-0 flex-col gap-3">
          {incidencia && (
            <Link
              href={`/negocio/incidencias?incidencia=${incidencia.id}`}
              className="flex items-start gap-2.5 rounded-xl bg-marca-rojo-claro px-4 py-3 texto-normal hover:underline focus-visible:outline-2 focus-visible:outline-marca-rojo"
            >
              <Icono nombre="incidencia" />
              <span className="min-w-0">
                <span className="font-semibold text-marca-rojo">Incidencia abierta: {TEXTO_TIPO_INCIDENCIA[incidencia.tipo]}</span>
                <span className="block texto-pequeno text-neutro-texto-secundario">
                  {incidencia.origen === "REPARTIDOR" ? "Repartidor" : "Cliente"} {incidencia.autor.nombre} a las {hora(incidencia.fechaCreacion)} · Ver y responder
                </span>
              </span>
            </Link>
          )}
          <div className="flex flex-col gap-2.5 rounded-xl bg-neutro-fondo px-4 py-3.5">
            <p className="texto-destacado">{pedido.cliente.nombre}</p>
            <p className="flex items-center gap-2.5 texto-normal">
              <Icono nombre="telefono" />
              <a href={`tel:${pedido.telefonoContacto.replace(/\s/g, "")}`} className="hover:underline">{pedido.telefonoContacto}</a>
            </p>
            <p className="flex items-center gap-2.5 texto-normal">
              <Icono nombre="ubicacion" />
              {pedido.direccionEntrega}
            </p>
            {pedido.reparto && (
              <p className="flex items-center gap-2.5 texto-normal">
                <Icono nombre="moto" />
                <span>
                  Repartidor: <span className="font-semibold">{pedido.reparto.repartidor.nombre}</span>
                  <span className="texto-pequeno text-neutro-texto-secundario"> · salió a las {hora(pedido.reparto.fechaAsignacion)}</span>
                </span>
              </p>
            )}
          </div>

          <h3 className="texto-subtitulo">Productos</h3>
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
        </div>

        <div className="flex min-w-0 flex-col gap-4 border-t border-neutro-borde pt-5 md:border-t-0 md:border-l md:pt-0 md:pl-7">

          {pedido.estado === "RECIBIDO" ? (
            rechazando ? (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="motivo-rechazo" className="texto-subtitulo">Motivo del rechazo</label>
                <p className="texto-pequeno text-neutro-texto-secundario">Lo verá el cliente en la app.</p>
                <textarea
                  id="motivo-rechazo"
                  autoFocus
                  rows={3}
                  maxLength={300}
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Por ejemplo: nos hemos quedado sin pan de hamburguesa."
                  className="w-full resize-none rounded-xl border border-neutro-borde px-4 py-3 texto-normal outline-none placeholder:text-neutro-texto-secundario focus:border-2 focus:border-marca-rojo focus:px-[0.9375rem] focus:py-[0.6875rem]"
                />
              </div>
            ) : (
              <>
                <h3 id="tiempo-estimado" className="texto-subtitulo">Tiempo estimado</h3>
                <div role="group" aria-labelledby="tiempo-estimado" className="flex flex-wrap gap-2">
                  {TIEMPOS.map((t) => (
                    <Chip key={t} texto={`${t} min`} seleccionado={tiempo === t} onClick={() => setTiempo(t)} />
                  ))}
                </div>
              </>
            )
          ) : anulando && anulable ? (
            <div role="alert" className="flex flex-col gap-2 rounded-xl bg-marca-rojo-claro px-4 py-3.5">
              <h3 className="texto-subtitulo text-marca-rojo">¿Anular el pedido?</h3>
              <p className="texto-normal">
                Pasará a <span className="font-semibold">Cancelado</span> y saldrá del tablero. El cliente lo verá cancelado en la app.
              </p>
              {pedido.estado === "EN_REPARTO" && pedido.reparto && (
                <p className="texto-pequeno text-neutro-texto-secundario">
                  {pedido.reparto.repartidor.nombre} ya lo lleva: avísale, porque dejará de verlo en su lista.
                </p>
              )}
              <p className="texto-pequeno text-neutro-texto-secundario">No se puede deshacer.</p>
            </div>
          ) : (
            <Historial pedido={pedido} />
          )}

          {ACEPTADOS.has(pedido.estado) && <SeccionTickets pedido={pedido} />}

          {delNegocio && (
            <p className="flex items-start gap-2.5 rounded-xl bg-neutro-fondo px-4 py-3 texto-pequeno text-neutro-texto-secundario">
              <Icono nombre="incidencia" />
              Pedido creado por el negocio, sin cuenta de cliente. No se puede editar: si surge un problema en el
              reparto, el repartidor puede comunicar una incidencia.
            </p>
          )}

          <div className="flex-1" />

          <div className="flex flex-col gap-3">
            {pedido.estado === "RECIBIDO" && !rechazando && (
              <>
                <Boton tipo="peligro" className="flex-1" disabled={ocupado} onClick={() => setRechazando(true)}>Rechazar</Boton>
                <Boton className="flex-1" disabled={ocupado} onClick={aceptar}>{ocupado ? "Guardando…" : "Aceptar pedido"}</Boton>
                {(config.demo || !!impresoras?.length) && (
                  <p className="flex items-center justify-center gap-1.5 texto-pequeno text-neutro-texto-secundario">
                    <Icono nombre="imprimir" className="size-4! opacity-60" />
                    Se imprimirán los tickets al aceptar
                  </p>
                )}
              </>
            )}
            {pedido.estado === "RECIBIDO" && rechazando && (
              <>
                <Boton tipo="fantasma" className="flex-1" disabled={ocupado} onClick={() => setRechazando(false)}>Volver</Boton>
                <Boton tipo="peligro" className="flex-1" disabled={ocupado || !motivo.trim()} onClick={rechazar}>{ocupado ? "Guardando…" : "Rechazar pedido"}</Boton>
              </>
            )}
            {anulando && anulable ? (
              <>
                <Boton tipo="fantasma" className="flex-1" disabled={ocupado} onClick={() => setAnulando(false)}>Volver</Boton>
                <Boton tipo="peligro" className="flex-1" disabled={ocupado} onClick={anular}>{ocupado ? "Guardando…" : "Sí, anular pedido"}</Boton>
              </>
            ) : anulable && (
              <Boton tipo="fantasma" className="flex-1" disabled={ocupado} onClick={() => setAnulando(true)}>Anular pedido</Boton>
            )}
            {pedido.estado === "EN_PREPARACION" && !anulando && (
              <Boton className="flex-1" disabled={ocupado} onClick={listo}>{ocupado ? "Guardando…" : "Marcar como listo"}</Boton>
            )}
            {pedido.estado === "LISTO" && !anulando && (
              <Boton className="flex-1" onClick={() => onAsignar(id)}>Asignar repartidor</Boton>
            )}
            {(pedido.estado === "EN_REPARTO" || pedido.estado === "ENTREGADO") && !anulando && (
              <Boton tipo="secundario" className="flex-1" onClick={onCerrar}>Cerrar</Boton>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function Fila({ izquierda, derecha, destacada, pequena }: { izquierda: ReactNode; derecha: ReactNode; destacada?: boolean; pequena?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-4 ${destacada ? "texto-destacado" : pequena ? "texto-pequeno" : "texto-normal"}`}>
      <span>{izquierda}</span>
      <span className="shrink-0 text-right">{derecha}</span>
    </div>
  );
}

/** Historial de estados con hora y autor (RF-16), más el tiempo estimado. El repartidor va junto a la dirección de entrega. */
function Historial({ pedido }: { pedido: PedidoNegocio }) {
  return (
    <section aria-labelledby="historial-titulo" className="flex flex-col gap-2.5">
      <h3 id="historial-titulo" className="texto-subtitulo">Historial</h3>
      <ol className="flex flex-col gap-2">
        {pedido.historial.map((c, i) => (
          <li key={i} className="flex items-center justify-between gap-4 texto-normal">
            <span className="flex items-center gap-2">
              <span aria-hidden className="size-2 rounded-full bg-neutro-borde" />
              {TEXTO_ESTADO_PEDIDO[c.estadoNuevo]}
              {c.autor && <span className="texto-pequeno text-neutro-texto-secundario">· {c.autor}</span>}
            </span>
            <time dateTime={c.fecha} className="texto-pequeno text-neutro-texto-secundario">{hora(c.fecha)}</time>
          </li>
        ))}
      </ol>
      {pedido.tiempoEstimadoMin && <p className="texto-pequeno text-neutro-texto-secundario">Tiempo estimado: {pedido.tiempoEstimadoMin} min</p>}
    </section>
  );
}
