"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { Icono } from "@/components/ui/Icono";
import { TarjetaKpi } from "@/components/ui/TarjetaKpi";
import { EstadoTabla, Tarjeta } from "@/components/ui/Tarjeta";
import { api, datos } from "@/lib/api/client";
import { TEXTO_TIPO_INCIDENCIA, fechaLarga, fechaRelativa, plural } from "@/lib/formato";
import { useConsulta } from "@/lib/useConsulta";
import { Cabecera, useFechaDeHoy } from "@/components/panel/Cabecera";
import { VentanaDetalleHistorico } from "@/components/historico/VentanaDetalleHistorico";
import type { IncidenciaAdmin } from "@/lib/api/tipos";
import { VentanaDetalleIncidencia } from "./VentanaDetalleIncidencia";

/** Histórico global filtrado por un negocio (A05 con `?negocio=`). */
const historicoDe = (negocioId: number) => `/admin/historico?negocio=${negocioId}`;

/** A01 Admin · Resumen (RF-31). */
export function VistaResumen() {
  const hoy = useFechaDeHoy();
  const router = useRouter();
  const [incidencia, setIncidencia] = useState<IncidenciaAdmin>();
  const [pedidoId, setPedidoId] = useState<number>();
  const { datos: resumen, error, cargando, recargar } = useConsulta(() => datos(api.GET("/admin/resumen")), []);

  return (
    <>
      <Cabecera titulo="Resumen de la plataforma" subtitulo={hoy && fechaLarga(hoy)} />
      <main className="flex flex-1 flex-col gap-6 px-4 py-5 md:px-8 md:py-7">
        {error && <EstadoTabla error onReintentar={recargar}>{error.message}</EstadoTabla>}

        <div className="grid grid-cols-2 gap-3 md:gap-6 xl:grid-cols-4" aria-busy={cargando}>
          <TarjetaKpi
            etiqueta="Negocios activos"
            valor={resumen?.negociosActivos ?? "–"}
            detalle={resumen ? `de ${resumen.negociosTotales} dados de alta` : " "}
          />
          <TarjetaKpi
            etiqueta="Pedidos hoy"
            valor={resumen?.pedidosHoy ?? "–"}
            detalle={resumen ? `en ${plural(resumen.localidadesConPedidosHoy, "localidad", "localidades")}` : " "}
          />
          <TarjetaKpi
            etiqueta="Incidencias abiertas"
            valor={resumen?.incidenciasAbiertas ?? "–"}
            detalle={resumen ? `${resumen.incidenciasHoy} ${resumen.incidenciasHoy === 1 ? "comunicada" : "comunicadas"} hoy` : " "}
          />
          <TarjetaKpi etiqueta="Repartidores en ruta" valor={resumen?.repartidoresEnRuta ?? "–"} detalle="ahora mismo" />
        </div>

        <div className="flex flex-col items-start gap-6 xl:flex-row">
          <Tarjeta titulo="Pedidos de hoy por negocio" className="w-full min-w-0 flex-1">
            {/* Móvil: una fila compacta por negocio en lugar de la tabla. */}
            <ul className="flex flex-col md:hidden">
              {resumen?.pedidosHoyPorNegocio.map((fila) => (
                <li key={fila.negocioId} className="border-b border-neutro-borde last:border-b-0">
                  <Link
                    href={historicoDe(fila.negocioId)}
                    className="flex items-center gap-3 py-3 focus-visible:outline-2 focus-visible:outline-marca-rojo"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate texto-destacado">{fila.nombre}</span>
                      <span className="truncate texto-pequeno text-neutro-texto-secundario">
                        {fila.localidad} · {plural(fila.pedidos, "pedido")}
                      </span>
                    </span>
                    <Etiqueta texto={fila.abierto ? "Abierto" : "Cerrado"} tono={fila.abierto ? "exito" : "neutro"} />
                  </Link>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[35rem] border-collapse text-left">
                <thead>
                  <tr className="border-b border-neutro-borde texto-etiqueta text-neutro-texto-secundario">
                    <th className="py-2 pr-4 font-medium">Negocio</th>
                    <th className="w-40 py-2 pr-4 font-medium">Localidad</th>
                    <th className="w-[6.25rem] py-2 pr-4 font-medium">Pedidos</th>
                    <th className="w-[8.75rem] py-2 font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {resumen?.pedidosHoyPorNegocio.map((fila) => (
                    <tr
                      key={fila.negocioId}
                      onClick={() => router.push(historicoDe(fila.negocioId))}
                      title={`Ver el histórico de ${fila.nombre}`}
                      className="cursor-pointer border-b border-neutro-borde texto-normal hover:bg-neutro-fondo"
                    >
                      <td className="py-3 pr-4 font-semibold">
                        <Link href={historicoDe(fila.negocioId)} onClick={(e) => e.stopPropagation()} className="hover:underline focus-visible:outline-2 focus-visible:outline-marca-rojo">
                          {fila.nombre}
                        </Link>
                      </td>
                      <td className="py-3 pr-4">{fila.localidad}</td>
                      <td className="py-3 pr-4 tabular-nums">{fila.pedidos}</td>
                      <td className="py-3">
                        <Etiqueta texto={fila.abierto ? "Abierto" : "Cerrado"} tono={fila.abierto ? "exito" : "neutro"} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {cargando && !resumen && <EstadoTabla>Cargando…</EstadoTabla>}
            {resumen?.pedidosHoyPorNegocio.length === 0 && <EstadoTabla>Aún no hay negocios activos.</EstadoTabla>}
          </Tarjeta>

          <Tarjeta className="w-full shrink-0 gap-3 xl:w-[23.75rem]">
            <h2 className="texto-subtitulo">Incidencias recientes</h2>
            {resumen?.incidenciasRecientes.length === 0 && <p className="texto-normal text-neutro-texto-secundario">No hay incidencias abiertas.</p>}
            <ul className="flex flex-col gap-3">
              {resumen?.incidenciasRecientes.map((inc) => (
                <li key={inc.id}>
                  <button
                    type="button"
                    onClick={() => setIncidencia(inc)}
                    className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo"
                  >
                    <Icono nombre="incidencia" />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="texto-destacado">{TEXTO_TIPO_INCIDENCIA[inc.tipo]}</span>
                      <span className="truncate texto-pequeno text-neutro-texto-secundario">
                        {inc.negocio.nombre} · {fechaRelativa(inc.fechaCreacion).replace(/^Hoy, /, "")}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <Link
              href="/admin/incidencias"
              className="self-start rounded-[0.625rem] border-[1.5px] border-neutro-borde bg-white px-[1.125rem] py-2.5 texto-destacado hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo"
            >
              Ver todas
            </Link>
          </Tarjeta>
        </div>
      </main>

      <VentanaDetalleIncidencia
        incidencia={incidencia}
        onCerrar={() => setIncidencia(undefined)}
        onVerPedido={(id) => { setIncidencia(undefined); setPedidoId(id); }}
      />
      <VentanaDetalleHistorico ambito="admin" id={pedidoId} onCerrar={() => setPedidoId(undefined)} />
    </>
  );
}
