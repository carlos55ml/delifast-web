"use client";

import { useSyncExternalStore } from "react";

/*
 * Estado compartido del menú lateral en el móvil (< 768 px): allí la barra lateral no ocupa
 * sitio, se abre por encima del contenido con el botón de la cabecera y se cierra al elegir
 * una sección, al tocar fuera o con Escape.
 */
let abierto = false;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((o) => o());

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  return () => { oyentes.delete(oyente); };
}

export function fijarMenuMovil(valor: boolean) {
  if (abierto === valor) return;
  abierto = valor;
  avisar();
}

export const useMenuMovilAbierto = () => useSyncExternalStore(suscribir, () => abierto, () => false);

/** true por debajo de 768 px (el `md` de Tailwind). En el servidor, false. */
const CONSULTA_MOVIL = "(max-width: 47.99rem)";
function suscribirAncho(oyente: () => void) {
  const mq = window.matchMedia(CONSULTA_MOVIL);
  mq.addEventListener("change", oyente);
  return () => mq.removeEventListener("change", oyente);
}
export const useEsMovil = () => useSyncExternalStore(suscribirAncho, () => window.matchMedia(CONSULTA_MOVIL).matches, () => false);
