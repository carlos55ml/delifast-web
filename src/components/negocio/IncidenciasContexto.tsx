"use client";

import { usePathname } from "next/navigation";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, datos } from "@/lib/api/client";
import type { IncidenciaNegocio } from "@/lib/api/tipos";
import { sonarAvisoIncidencia } from "@/lib/avisoSonoro";
import { TEXTO_TIPO_INCIDENCIA, refPedido } from "@/lib/formato";
import { escucharIncidenciasNegocio } from "@/lib/tiempoReal";
import { useConsulta } from "@/lib/useConsulta";
import { useNegocio } from "./NegocioContexto";

/** Respaldo por si Realtime se cae: llegan al momento por Realtime (escucharIncidenciasNegocio). */
const RECARGA_MS = 60_000;
const RUTA_INCIDENCIAS = "/negocio/incidencias";

type Contexto = {
  incidencias?: IncidenciaNegocio[];
  error?: Error;
  recargar: () => void;
  fijar: (actualizar: (lista: IncidenciaNegocio[] | undefined) => IncidenciaNegocio[]) => void;
  /** Incidencias abiertas (ABIERTA o RESPONDIDA) que aún no se han visto en N05: punto rojo de la campana. */
  sinVer: number;
  /** Última incidencia vista al entrar en N05: las de id mayor salen como "Nueva" en la lista. */
  vistaAlEntrar: number;
  /** Pedido → su incidencia abierta más reciente (icono en el tablero y aviso en el detalle). */
  abiertaPorPedido: Map<number, IncidenciaNegocio>;
};

const IncidenciasContexto = createContext<Contexto>({
  recargar: () => {},
  fijar: () => {},
  sinVer: 0,
  vistaAlEntrar: Number.MAX_SAFE_INTEGER,
  abiertaPorPedido: new Map(),
});

const abierta = (i: IncidenciaNegocio) => i.estado !== "RESUELTA";
const claveVista = (negocioId: number) => `delifast-incidencias-vista-${negocioId}`;

function leerVista(negocioId: number): number {
  try {
    return Number(localStorage.getItem(claveVista(negocioId)) ?? 0) || 0;
  } catch {
    return 0;
  }
}

/**
 * Recepción de incidencias en todo el panel del negocio (RF-21): carga GET /negocio/incidencias
 * cada pocos segundos y, cuando llega una nueva, suena un aviso, se anuncia a los lectores de
 * pantalla y se enciende el punto rojo de la campana hasta que se abre N05. Qué se ha visto se
 * guarda en el navegador (id de la última incidencia vista, por negocio).
 */
export function ProveedorIncidencias({ children }: { children: ReactNode }) {
  const { negocio } = useNegocio();
  const negocioId = negocio?.id;
  const enIncidencias = usePathname() === RUTA_INCIDENCIAS;
  const { datos: incidencias, error, recargar, fijar } = useConsulta(() => datos(api.GET("/negocio/incidencias")), []);
  const [anuncio, setAnuncio] = useState("");

  // Al momento por Realtime; de respaldo, recarga periódica y al volver a la pestaña.
  useEffect(() => {
    if (negocioId === undefined) return;
    return escucharIncidenciasNegocio(negocioId, recargar);
  }, [negocioId, recargar]);

  useEffect(() => {
    const intervalo = setInterval(recargar, RECARGA_MS);
    const alVolver = () => document.visibilityState === "visible" && recargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [recargar]);

  // Aviso de las que llegan con la página abierta (la primera carga no suena).
  const conocidas = useRef<Set<number>>(undefined);
  useEffect(() => {
    if (!incidencias) return;
    if (conocidas.current) {
      const llegadas = incidencias.filter((i) => abierta(i) && !conocidas.current!.has(i.id));
      if (llegadas.length) {
        sonarAvisoIncidencia();
        // eslint-disable-next-line react-hooks/set-state-in-effect -- anuncio para lectores de pantalla
        setAnuncio(llegadas.map((i) => `Nueva incidencia: ${TEXTO_TIPO_INCIDENCIA[i.tipo]} en el pedido ${refPedido(i.pedido)}`).join(". "));
      }
    }
    conocidas.current = new Set(incidencias.map((i) => i.id));
  }, [incidencias]);

  // Última vista: se lee del navegador al conocer el negocio y se adelanta mientras se está en N05.
  const [vista, setVista] = useState<number>();
  const [vistaAlEntrar, setVistaAlEntrar] = useState(Number.MAX_SAFE_INTEGER);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage solo existe en el navegador
  useEffect(() => { if (negocioId !== undefined) setVista(leerVista(negocioId)); }, [negocioId]);

  const maxId = incidencias?.reduce((m, i) => Math.max(m, i.id), 0) ?? 0;
  const entradaFijada = useRef(false);
  useEffect(() => {
    if (!enIncidencias) {
      entradaFijada.current = false;
      return;
    }
    if (negocioId === undefined || vista === undefined) return;
    if (!entradaFijada.current) {
      // Al entrar en N05 se guarda la última vista de antes, para resaltar las nuevas en la lista.
      entradaFijada.current = true;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- se fija una vez por visita
      setVistaAlEntrar(vista);
    }
    if (maxId > vista) {
      setVista(maxId);
      try {
        localStorage.setItem(claveVista(negocioId), String(maxId));
      } catch {
        // Sin almacenamiento: el punto se apagará solo mientras dure la página.
      }
    }
  }, [enIncidencias, negocioId, vista, maxId]);

  const sinVer = vista === undefined ? 0 : (incidencias ?? []).filter((i) => abierta(i) && i.id > vista).length;

  const abiertaPorPedido = useMemo(() => {
    const mapa = new Map<number, IncidenciaNegocio>();
    // Vienen de la más reciente a la más antigua: se queda la primera de cada pedido.
    for (const i of incidencias ?? []) if (abierta(i) && !mapa.has(i.pedido.id)) mapa.set(i.pedido.id, i);
    return mapa;
  }, [incidencias]);

  const fijarLista = useCallback((actualizar: (l: IncidenciaNegocio[] | undefined) => IncidenciaNegocio[]) => fijar(actualizar), [fijar]);

  return (
    <IncidenciasContexto value={{ incidencias, error, recargar, fijar: fijarLista, sinVer, vistaAlEntrar, abiertaPorPedido }}>
      <p aria-live="assertive" className="sr-only">{anuncio}</p>
      {children}
    </IncidenciasContexto>
  );
}

export function useIncidencias() {
  return use(IncidenciasContexto);
}
