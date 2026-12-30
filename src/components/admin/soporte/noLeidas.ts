"use client";

import { useEffect, useSyncExternalStore } from "react";
import { api, datos } from "@/lib/api/client";
import { escucharSoporte } from "@/lib/tiempoReal";

/*
 * Conversaciones de soporte sin leer (globo del menú y "2 sin leer" de A10). Un solo valor para
 * toda la zona /admin: se pide al entrar, llega por Realtime cuando el webhook de Resend cambia
 * `public.soporte_estado` y se vuelve a pedir al volver a la pestaña. Las acciones del panel lo
 * ajustan al momento con `fijarNoLeidas` sin esperar a Realtime.
 */
let total: number | undefined;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((o) => o());

export function fijarNoLeidas(valor: number) {
  if (valor === total) return;
  total = Math.max(0, valor);
  avisar();
}

/** Resta (o suma, con negativo) al valor actual, si ya se conoce. */
export function restarNoLeidas(n = 1) {
  if (total !== undefined) fijarNoLeidas(total - n);
}

export async function pedirNoLeidas() {
  try {
    fijarNoLeidas((await datos(api.GET("/admin/soporte/no-leidas"))).total);
  } catch {
    // Sin el contador el panel funciona igual: el globo no sale.
  }
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

/** Lee el contador. Solo un componente (la barra lateral) debe llamar a `useEscucharNoLeidas`. */
export function useNoLeidas(): number | undefined {
  return useSyncExternalStore(suscribir, () => total, () => undefined);
}

export function useEscucharNoLeidas() {
  useEffect(() => {
    void pedirNoLeidas();
    const dejar = escucharSoporte((nuevo) => (nuevo === undefined ? void pedirNoLeidas() : fijarNoLeidas(nuevo)));
    const alVolver = () => document.visibilityState === "visible" && void pedirNoLeidas();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      dejar();
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, []);
}
