"use client";

import { useState } from "react";
import { Selector } from "@/components/ui/Selector";
import { Chip } from "@/components/ui/Chip";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { EstadoTabla, Tarjeta } from "@/components/ui/Tarjeta";
import { api, datos } from "@/lib/api/client";
import type { EstadoIncidencia, IncidenciaAdmin } from "@/lib/api/tipos";
import {
  TEXTO_ESTADO_INCIDENCIA, TEXTO_ORIGEN_INCIDENCIA, TEXTO_TIPO_INCIDENCIA, codigoCorto, fechaRelativa, plural,
} from "@/lib/formato";
import { useConsulta } from "@/lib/useConsulta";
import { Cabecera } from "@/components/panel/Cabecera";
import { VentanaDetalleHistorico } from "@/components/historico/VentanaDetalleHistorico";
import { VentanaDetalleIncidencia } from "./VentanaDetalleIncidencia";

const filtros: { clave: string; texto: string; titulo: string; estados?: EstadoIncidencia[] }[] = [
  { clave: "abiertas", texto: "Abiertas", titulo: "Incidencias abiertas", estados: ["ABIERTA", "RESPONDIDA"] },
  { clave: "resueltas", texto: "Resueltas", titulo: "Incidencias resueltas", estados: ["RESUELTA"] },
  { clave: "todas", texto: "Todas", titulo: "Todas las incidencias" },
];

const tonoEstado = { ABIERTA: "aviso", RESPONDIDA: "aviso", RESUELTA: "exito" } as const;

/** A04 Admin · Incidencias de todos los negocios (RF-30). Solo consulta: las gestiona cada negocio. */
export function VistaIncidencias() {
  const [filtro, setFiltro] = useState(filtros[0]);
  const [negocioId, setNegocioId] = useState<number>();
  const [elegida, setElegida] = useState<IncidenciaAdmin>();
  const [pedidoId, setPedidoId] = useState<number>();

  const { datos: incidencias, error, cargando, recargar } = useConsulta(
    () => datos(api.GET("/admin/incidencias", { params: { query: { estado: filtro.estados, negocioId } } })),
    [filtro, negocioId],
  );
  const { datos: abiertas } = useConsulta(
    () => datos(api.GET("/admin/incidencias", { params: { query: { estado: ["ABIERTA", "RESPONDIDA"] } } })),
    [],
  );
  const { datos: negocios } = useConsulta(() => datos(api.GET("/admin/negocios")), []);

  return (
    <>
      <Cabecera
        titulo="Incidencias de todos los negocios"
        subtitulo={abiertas && plural(abiertas.length, "abierta")}
      />
      <main className="flex flex-1 flex-col gap-6 px-4 py-5 md:px-8 md:py-7">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar incidencias">
          {filtros.map((f) => (
            <Chip key={f.clave} texto={f.texto} seleccionado={filtro.clave === f.clave} onClick={() => setFiltro(f)} />
          ))}
          <Selector
            valor={negocioId === undefined ? "" : String(negocioId)}
            onCambiar={(v) => setNegocioId(v ? Number(v) : undefined)}
            opciones={[{ valor: "", texto: "Todos los negocios" }, ...(negocios ?? []).map((n) => ({ valor: String(n.id), texto: n.nombre }))]}
            etiquetaAccesible="Negocio"
            className="min-h-11 rounded-[0.625rem] border-[1.5px] border-neutro-borde bg-white py-2.5 pr-3.5 pl-[1.125rem] texto-destacado hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo aria-expanded:border-marca-rojo"
          />
        </div>

        <Tarjeta titulo={filtro.titulo}>
          {/* Móvil: una fila por incidencia en lugar de la tabla. */}
          <ul className="flex flex-col md:hidden">
            {incidencias?.map((inc) => (
              <li key={inc.id} className="border-b border-neutro-borde last:border-b-0">
                <button
                  type="button"
                  onClick={() => setElegida(inc)}
                  className="flex w-full cursor-pointer items-start gap-3 py-3 text-left focus-visible:outline-2 focus-visible:outline-marca-rojo"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate texto-destacado">{TEXTO_TIPO_INCIDENCIA[inc.tipo]}</span>
                    <span className="truncate texto-pequeno text-neutro-texto-secundario">
                      {inc.negocio.nombre} · {codigoCorto(inc.pedido.codigo)} · {TEXTO_ORIGEN_INCIDENCIA[inc.origen]}
                    </span>
                    <span className="texto-pequeno text-neutro-texto-secundario">{fechaRelativa(inc.fechaCreacion)}</span>
                  </span>
                  <Etiqueta texto={TEXTO_ESTADO_INCIDENCIA[inc.estado]} tono={tonoEstado[inc.estado]} />
                </button>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[51.25rem] border-collapse text-left">
              <thead>
                <tr className="border-b border-neutro-borde texto-etiqueta text-neutro-texto-secundario">
                  <th className="py-2 pr-4 font-medium">Tipo</th>
                  <th className="w-[12.5rem] py-2 pr-4 font-medium">Negocio</th>
                  <th className="w-[5.625rem] py-2 pr-4 font-medium">Pedido</th>
                  <th className="w-[7.5rem] py-2 pr-4 font-medium">Origen</th>
                  <th className="w-[8.125rem] py-2 pr-4 font-medium">Fecha</th>
                  <th className="w-[6.875rem] py-2 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {incidencias?.map((inc) => (
                  <tr
                    key={inc.id}
                    onClick={() => setElegida(inc)}
                    className="cursor-pointer border-b border-neutro-borde texto-normal hover:bg-neutro-fondo"
                  >
                    <td className="py-3 pr-4 font-semibold">
                      {/* El botón hace la fila accesible con teclado; el clic en cualquier celda abre lo mismo. */}
                      <button type="button" onClick={(e) => { e.stopPropagation(); setElegida(inc); }} className="cursor-pointer text-left font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-marca-rojo">
                        {TEXTO_TIPO_INCIDENCIA[inc.tipo]}
                      </button>
                    </td>
                    <td className="py-3 pr-4">{inc.negocio.nombre}</td>
                    <td className="py-3 pr-4 tabular-nums" title={inc.pedido.codigo}>{codigoCorto(inc.pedido.codigo)}</td>
                    <td className="py-3 pr-4">{TEXTO_ORIGEN_INCIDENCIA[inc.origen]}</td>
                    <td className="py-3 pr-4 whitespace-nowrap">{fechaRelativa(inc.fechaCreacion)}</td>
                    <td className="py-3">
                      <Etiqueta texto={TEXTO_ESTADO_INCIDENCIA[inc.estado]} tono={tonoEstado[inc.estado]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {cargando && !incidencias && <EstadoTabla>Cargando incidencias…</EstadoTabla>}
          {error && <EstadoTabla error onReintentar={recargar}>{error.message}</EstadoTabla>}
          {incidencias?.length === 0 && <EstadoTabla>No hay incidencias con este filtro.</EstadoTabla>}
        </Tarjeta>
      </main>

      <VentanaDetalleIncidencia
        incidencia={elegida}
        onCerrar={() => setElegida(undefined)}
        onVerPedido={(id) => { setElegida(undefined); setPedidoId(id); }}
      />
      <VentanaDetalleHistorico ambito="admin" id={pedidoId} onCerrar={() => setPedidoId(undefined)} />
    </>
  );
}
