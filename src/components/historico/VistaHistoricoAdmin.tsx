"use client";

import { useSearchParams } from "next/navigation";
import { VistaHistorico } from "./VistaHistorico";

/**
 * A05 con el negocio de `?negocio=` ya filtrado (enlace desde el Resumen, A01). La `key` hace
 * que entrar desde la barra lateral, sin parámetro, vuelva a los filtros por defecto.
 */
export function VistaHistoricoAdmin() {
  const negocio = useSearchParams().get("negocio") ?? "";
  const negocioId = /^\d+$/.test(negocio) ? negocio : "";
  return <VistaHistorico key={negocioId} ambito="admin" negocioInicial={negocioId} />;
}
