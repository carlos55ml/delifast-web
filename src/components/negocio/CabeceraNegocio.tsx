"use client";

import Link from "next/link";
import { useState } from "react";
import { Cabecera } from "@/components/panel/Cabecera";
import { Boton } from "@/components/ui/Boton";
import { Icono } from "@/components/ui/Icono";
import { Interruptor } from "@/components/ui/Interruptor";
import { api, datos } from "@/lib/api/client";
import { useIncidencias } from "./IncidenciasContexto";
import { useNegocio } from "./NegocioContexto";

/**
 * "Cabecera web" con "Mostrar abierto": el interruptor abre o cierra el negocio a mano (RF-18).
 * Con `onNuevoPedido` ("Mostrar nuevo pedido", N01) añade el botón que abre N09 (RF-32).
 * La campana lleva a N05 y muestra un punto rojo si hay incidencias abiertas sin ver.
 */
export function CabeceraNegocio({ titulo, subtitulo, onNuevoPedido }: { titulo: string; subtitulo?: string; onNuevoPedido?: () => void }) {
  return (
    <Cabecera
      titulo={titulo}
      subtitulo={subtitulo}
      acciones={
        <>
          {onNuevoPedido && <Boton onClick={onNuevoPedido}>+ Nuevo pedido</Boton>}
          <InterruptorAbierto />
        </>
      }
      campana={<CampanaIncidencias />}
    />
  );
}

/** Campana de la cabecera del negocio: enlace a N05 con punto rojo si hay incidencias abiertas sin ver. */
export function CampanaIncidencias() {
  const { sinVer } = useIncidencias();
  const texto = sinVer ? `Incidencias: ${sinVer} ${sinVer === 1 ? "nueva" : "nuevas"}` : "Incidencias";
  return (
    <Link
      href="/negocio/incidencias"
      aria-label={texto}
      title={texto}
      className="relative -m-2 flex size-10 items-center justify-center rounded-[0.625rem] hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo"
    >
      <Icono nombre="campana" />
      {sinVer > 0 && (
        <span aria-hidden className="absolute top-1.5 right-1.5 size-2.5 animate-pulse rounded-full bg-marca-rojo ring-2 ring-white" />
      )}
    </Link>
  );
}

function InterruptorAbierto() {
  const { negocio, fijar } = useNegocio();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string>();
  if (!negocio) return null;

  async function cambiar(abierto: boolean) {
    setGuardando(true);
    setError(undefined);
    try {
      fijar(await datos(api.PATCH("/negocio/abierto", { body: { abierto } })));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="flex items-center gap-2" title={error}>
      <Interruptor
        activado={negocio.abiertoManual}
        onChange={cambiar}
        deshabilitado={guardando}
        etiqueta={negocio.abiertoManual ? "Cerrar el negocio: dejar de aceptar pedidos" : "Abrir el negocio: aceptar pedidos"}
      />
      <span className={`texto-destacado ${error ? "text-estado-error" : negocio.abierto ? "text-estado-exito-texto" : "text-neutro-texto-secundario"}`}>
        {error ? "Error" : negocio.abierto ? "Abierto" : negocio.abiertoManual ? "Fuera de horario" : "Cerrado"}
      </span>
    </div>
  );
}
