"use client";

import type { ReactNode } from "react";
import { Boton } from "@/components/ui/Boton";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { Icono } from "@/components/ui/Icono";
import { Modal } from "@/components/ui/Modal";
import type { IncidenciaAdmin } from "@/lib/api/tipos";
import {
  TEXTO_ESTADO_INCIDENCIA, TEXTO_ORIGEN_INCIDENCIA, TEXTO_TIPO_INCIDENCIA, codigoCorto, fechaHoraCorta,
} from "@/lib/formato";

const tonoEstado = { ABIERTA: "aviso", RESPONDIDA: "aviso", RESUELTA: "exito" } as const;

/**
 * Detalle de una incidencia para el administrador, en ventana centrada (A01 "Incidencias
 * recientes" y A04). Solo consulta: la responde y la resuelve el negocio (RF-21, RF-30).
 */
export function VentanaDetalleIncidencia({ incidencia: inc, onCerrar, onVerPedido }: {
  incidencia?: IncidenciaAdmin;
  onCerrar: () => void;
  /** Abre el detalle del pedido (el del histórico global, A06). */
  onVerPedido?: (pedidoId: number) => void;
}) {
  return (
    <Modal
      titulo={inc ? TEXTO_TIPO_INCIDENCIA[inc.tipo] : "Incidencia"}
      junto={inc && <Etiqueta texto={TEXTO_ESTADO_INCIDENCIA[inc.estado]} tono={tonoEstado[inc.estado]} />}
      subtitulo={inc && `${inc.negocio.nombre} · Pedido ${codigoCorto(inc.pedido.codigo)}`}
      abierto={!!inc}
      onCerrar={onCerrar}
    >
      {inc && (
        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
            <Dato etiqueta="Negocio">{inc.negocio.nombre}</Dato>
            <Dato etiqueta="Pedido"><span className="tabular-nums">{inc.pedido.codigo}</span></Dato>
            <Dato etiqueta="Comunicada por">{TEXTO_ORIGEN_INCIDENCIA[inc.origen]}</Dato>
            <Dato etiqueta="Fecha">{fechaHoraCorta(inc.fechaCreacion, { conAnio: true })}</Dato>
          </dl>

          <div className="flex flex-col gap-1 rounded-xl bg-neutro-fondo px-4 py-3">
            <p className="texto-etiqueta text-neutro-texto-secundario">Descripción</p>
            <p className="texto-normal whitespace-pre-line">{inc.descripcion}</p>
          </div>

          {inc.respuesta || inc.estado === "RESUELTA" ? (
            <div className={`flex flex-col gap-1 rounded-xl px-4 py-3 ${inc.estado === "RESUELTA" ? "bg-estado-exito-fondo" : "bg-neutro-fondo"}`}>
              <p className={`texto-etiqueta ${inc.estado === "RESUELTA" ? "text-estado-exito-texto" : "text-neutro-texto-secundario"}`}>
                {inc.estado === "RESUELTA"
                  ? `Resuelta por el negocio${inc.fechaResolucion ? ` · ${fechaHoraCorta(inc.fechaResolucion, { conAnio: true })}` : ""}`
                  : "Respuesta del negocio"}
              </p>
              <p className="texto-normal whitespace-pre-line">{inc.respuesta ?? "Sin respuesta escrita."}</p>
            </div>
          ) : (
            <p className="flex items-center gap-2.5 texto-pequeno text-neutro-texto-secundario">
              <Icono nombre="incidencia" />
              El negocio aún no ha respondido.
            </p>
          )}

          <div className="flex justify-end gap-3">
            {onVerPedido && <Boton tipo="secundario" onClick={() => onVerPedido(inc.pedido.id)}>Ver pedido</Boton>}
            <Boton tipo="fantasma" onClick={onCerrar}>Cerrar</Boton>
          </div>
        </div>
      )}
    </Modal>
  );
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="texto-etiqueta text-neutro-texto-secundario">{etiqueta}</dt>
      <dd className="truncate texto-normal">{children}</dd>
    </div>
  );
}
