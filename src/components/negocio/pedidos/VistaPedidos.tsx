"use client";

import { useEffect, useRef, useState } from "react";
import { useFechaDeHoy } from "@/components/panel/Cabecera";
import { EtiquetaEstado } from "@/components/ui/EtiquetaEstado";
import { EstadoTabla } from "@/components/ui/Tarjeta";
import { ErrorApi, api, datos } from "@/lib/api/client";
import type { EstadoPedido, PedidoNegocio } from "@/lib/api/tipos";
import { sonarAvisoPedido } from "@/lib/avisoSonoro";
import { config } from "@/lib/config";
import { imprimirPedidoEnNavegador } from "@/lib/impresion";
import { TEXTO_ESTADO_PEDIDO, refPedido, fechaLarga, plural } from "@/lib/formato";
import { escucharPedidosNegocio } from "@/lib/tiempoReal";
import { useConsulta } from "@/lib/useConsulta";
import { CabeceraNegocio } from "../CabeceraNegocio";
import { useIncidencias } from "../IncidenciasContexto";
import { useNegocio } from "../NegocioContexto";
import { ModalAsignarRepartidor } from "./ModalAsignarRepartidor";
import { ModalNuevoPedido } from "./ModalNuevoPedido";
import { VentanaDetallePedido } from "./VentanaDetallePedido";
import { TarjetaPedido } from "./TarjetaPedido";
import { Aviso } from "@/components/ui/Aviso";

const COLUMNAS: { estado: EstadoPedido; vacia: string }[] = [
  { estado: "RECIBIDO", vacia: "No hay pedidos nuevos" },
  { estado: "EN_PREPARACION", vacia: "No hay pedidos en preparación" },
  { estado: "LISTO", vacia: "No hay pedidos listos" },
  { estado: "EN_REPARTO", vacia: "No hay pedidos en reparto" },
];

/** Un pedido RECIBIDO de hace menos de esto, aún sin abrir, sale como "Nuevo". */
const NUEVO_MS = 5 * 60_000;
/** Red de seguridad por si se corta el WebSocket de Realtime (los cambios llegan al momento por él). */
const RECARGA_MS = 60_000;

/** N01 / N01b / N01c: tablero de pedidos en tiempo real (RF-14, RF-15, RF-16, RF-20) y "+ Nuevo pedido" (N09, RF-32). */
export function VistaPedidos() {
  const hoy = useFechaDeHoy();
  const { negocio, recargar: recargarNegocio } = useNegocio();
  const { datos: pedidos, error, cargando, recargar, fijar } = useConsulta(() => datos(api.GET("/negocio/pedidos")), []);
  const { abiertaPorPedido } = useIncidencias();

  const [abierto, setAbierto] = useState<number>();
  const [asignando, setAsignando] = useState<number>();
  const [creando, setCreando] = useState(false);
  const [ocupado, setOcupado] = useState<number>();
  const [errorAccion, setErrorAccion] = useState<string>();
  const [anuncio, setAnuncio] = useState("");
  const { nuevos, quitarNuevo } = usePedidosNuevos(pedidos, hoy, setAnuncio);

  // Realtime: cualquier cambio en los pedidos del negocio (pedido nuevo, también los del repartidor:
  // En reparto → Entregado) vuelve a cargar el tablero. Las incidencias llegan por su propio canal. Si el WebSocket falla, la recarga periódica y la de volver
  // a la pestaña lo mantienen al día.
  const negocioId = negocio?.id;
  useEffect(() => {
    if (negocioId === undefined) return;
    const dejar = escucharPedidosNegocio(negocioId, () => {
      recargar();
      recargarNegocio();
    });
    const intervalo = setInterval(recargar, RECARGA_MS);
    const alVolver = () => document.visibilityState === "visible" && recargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      dejar();
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [negocioId, recargar, recargarNegocio]);

  /** Sustituye el pedido devuelto por la API en el tablero (o lo quita si ya no está activo). */
  function actualizar(pedido: PedidoNegocio) {
    fijar((lista = []) =>
      COLUMNAS.some((c) => c.estado === pedido.estado)
        ? lista.map((p) => (p.id === pedido.id ? pedido : p))
        : lista.filter((p) => p.id !== pedido.id),
    );
  }

  /** Ejecuta una acción sobre un pedido; si otra persona se adelantó (409), recarga. */
  async function ejecutar(id: number, accion: () => Promise<PedidoNegocio>) {
    setOcupado(id);
    setErrorAccion(undefined);
    try {
      actualizar(await accion());
      return true;
    } catch (e) {
      setErrorAccion((e as Error).message);
      if (e instanceof ErrorApi && (e.status === 409 || e.status === 404)) recargar();
      return false;
    } finally {
      setOcupado(undefined);
    }
  }

  const abrir = (id: number) => {
    quitarNuevo(id);
    setAbierto(id);
  };

  const pedidoAbierto = pedidos?.find((p) => p.id === abierto);
  const pedidoAsignando = pedidos?.find((p) => p.id === asignando);
  const subtitulo = hoy && [fechaLarga(hoy, { conAnio: false }), negocio && plural(negocio.pedidosHoy, "pedido hoy", "pedidos hoy")].filter(Boolean).join(" · ");

  return (
    <>
      <CabeceraNegocio titulo="Pedidos" subtitulo={subtitulo} onNuevoPedido={() => setCreando(true)} />
      <main className="flex min-h-0 flex-1 flex-col gap-3 px-4 py-5 md:px-8 md:py-7">
        <p aria-live="assertive" className="sr-only">{anuncio}</p>
        {errorAccion && (
          <Aviso tono="error" onCerrar={() => setErrorAccion(undefined)}>{errorAccion}</Aviso>
        )}
        {error && !pedidos ? (
          <EstadoTabla error onReintentar={recargar}>No se han podido cargar los pedidos. {error.message}</EstadoTabla>
        ) : (
          <div className="grid min-h-[30rem] flex-1 auto-cols-[85%] grid-flow-col gap-3 overflow-x-auto pb-2 max-md:snap-x max-md:snap-mandatory md:auto-cols-[minmax(240px,1fr)] md:gap-4 [grid-template-rows:minmax(0,1fr)]" aria-busy={cargando && !pedidos}>
            {COLUMNAS.map(({ estado, vacia }) => {
              // Por orden de llegada: el más antiguo arriba (el primero que llega, el primero que se atiende).
              const columna = (pedidos ?? []).filter((p) => p.estado === estado).sort(porLlegada);
              return (
                <section key={estado} aria-label={`Columna ${estado.toLowerCase().replace("_", " ")}`} className="flex min-h-0 snap-start flex-col gap-3 rounded-2xl bg-neutro-columna p-3">
                  <div className="flex shrink-0 items-center justify-between">
                    <EtiquetaEstado estado={estado} />
                    <span className="texto-destacado text-neutro-texto-secundario">{pedidos ? columna.length : ""}</span>
                  </div>
                  {/* Cada columna se desplaza por separado; la cabecera con el estado y el número queda fija. */}
                  <div tabIndex={0} aria-label={`Pedidos ${TEXTO_ESTADO_PEDIDO[estado].toLowerCase()}`} className="-mx-1 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-1 pb-1 focus-visible:outline-2 focus-visible:outline-marca-rojo">
                    {!pedidos && <p className="texto-pequeno text-neutro-texto-secundario">Cargando…</p>}
                    {pedidos && columna.length === 0 && <p className="texto-pequeno text-neutro-texto-secundario">{vacia}</p>}
                    {columna.map((pedido) => (
                      <TarjetaPedido
                        key={pedido.id}
                        pedido={pedido}
                        nuevo={nuevos.has(pedido.id)}
                        incidencia={abiertaPorPedido.get(pedido.id)}
                        ocupado={ocupado === pedido.id}
                        onAbrir={() => abrir(pedido.id)}
                        accion={
                          estado === "RECIBIDO"
                            ? { texto: "Ver pedido", ejecutar: () => abrir(pedido.id) }
                            : estado === "EN_PREPARACION"
                              ? { texto: "Marcar como listo", ejecutar: () => ejecutar(pedido.id, () => datos(api.POST("/pedidos/{id}/listo", { params: { path: { id: pedido.id } } }))) }
                              : estado === "LISTO"
                                ? { texto: "Asignar repartidor", ejecutar: () => setAsignando(pedido.id) }
                                : undefined
                        }
                      />
                    ))}
                    {pedidos && estado === "LISTO" && columna.length > 0 && (
                      <p className="texto-pequeno text-neutro-texto-secundario">Asigna un repartidor para enviarlo</p>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>

      <VentanaDetallePedido
        pedido={pedidoAbierto}
        onCerrar={() => setAbierto(undefined)}
        ocupado={ocupado === abierto}
        onAccion={ejecutar}
        onAsignar={(id) => {
          setAbierto(undefined);
          setAsignando(id);
        }}
      />
      <ModalNuevoPedido
        abierto={creando}
        onCerrar={() => setCreando(false)}
        onCreado={(pedido) => {
          // N01c: el pedido aparece ya en Preparando con la etiqueta "Teléfono".
          fijar((lista = []) => [...lista.filter((p) => p.id !== pedido.id), pedido]);
          setCreando(false);
          setAnuncio(`Pedido ${refPedido(pedido)} de ${pedido.cliente.nombre} creado en preparación`);
          recargarNegocio();
          // Los tickets salen al crearlo (DeliFast Print; en la demostración, el diálogo del navegador).
          if (config.demo) imprimirPedidoEnNavegador(pedido, negocio, {}, "CREACION").catch(() => {});
        }}
      />
      <ModalAsignarRepartidor
        pedido={pedidoAsignando}
        onCerrar={() => setAsignando(undefined)}
        onAsignado={(pedido) => {
          actualizar(pedido);
          setAsignando(undefined);
        }}
      />
    </>
  );
}

/** Orden de llegada (FIFO): primero el pedido creado antes. */
function porLlegada(a: PedidoNegocio, b: PedidoNegocio) {
  return a.fechaCreacion.localeCompare(b.fechaCreacion) || a.id - b.id;
}

/**
 * Pedidos que se marcan como "Nuevo": los RECIBIDO recientes al abrir el tablero y los que
 * llegan después (con aviso sonoro y anuncio para lectores de pantalla). Dejan de serlo al abrirlos.
 */
function usePedidosNuevos(pedidos: PedidoNegocio[] | undefined, hoy: Date | undefined, anunciar: (texto: string) => void) {
  const [nuevos, setNuevos] = useState<Set<number>>(new Set());
  const conocidos = useRef<Set<number>>(undefined);

  useEffect(() => {
    if (!pedidos || !hoy) return;
    const recibidos = pedidos.filter((p) => p.estado === "RECIBIDO");
    if (!conocidos.current) {
      // Primera carga: solo los recientes.
      const recientes = recibidos.filter((p) => hoy.getTime() - new Date(p.fechaCreacion).getTime() < NUEVO_MS);
      setNuevos(new Set(recientes.map((p) => p.id)));
    } else {
      const llegados = recibidos.filter((p) => !conocidos.current!.has(p.id));
      if (llegados.length) {
        setNuevos((n) => new Set([...n, ...llegados.map((p) => p.id)]));
        sonarAvisoPedido();
        anunciar(llegados.map((p) => `Nuevo pedido ${refPedido(p)} de ${p.cliente.nombre}`).join(". "));
      }
    }
    conocidos.current = new Set(pedidos.map((p) => p.id));
  }, [pedidos, hoy, anunciar]);

  const quitarNuevo = (id: number) =>
    setNuevos((n) => {
      if (!n.has(id)) return n;
      const copia = new Set(n);
      copia.delete(id);
      return copia;
    });

  return { nuevos, quitarNuevo };
}
