"use client";

import { useId, useSyncExternalStore, type ComponentProps } from "react";
import { ErrorApi } from "@/lib/api/client";
import { plural } from "@/lib/formato";

/*
 * Piezas compartidas por la respuesta (A10) y el correo nuevo (A11): firma recordada, campo de
 * mensaje y vista previa con la misma plantilla que aplica el backend (correo-conversacion.html).
 */

const CLAVE_FIRMA = "delifast.soporte.firma";
export const FIRMA_POR_DEFECTO = "Carlos Moran";

const oyentesFirma = new Set<() => void>();
function suscribirFirma(oyente: () => void) {
  oyentesFirma.add(oyente);
  return () => oyentesFirma.delete(oyente);
}

/** Firma de los correos, recordada en este navegador. */
export function useFirma(): [string, (firma: string) => void] {
  const firma = useSyncExternalStore(suscribirFirma, () => localStorage.getItem(CLAVE_FIRMA) ?? FIRMA_POR_DEFECTO, () => FIRMA_POR_DEFECTO);
  const guardar = (nueva: string) => {
    localStorage.setItem(CLAVE_FIRMA, nueva);
    oyentesFirma.forEach((o) => o());
  };
  return [firma, guardar];
}

/** "Lucía Martín" → "Hola, Lucía:"; un correo sin nombre → "Hola:". */
export function saludoPara(nombre: string): string {
  const primero = nombre.includes("@") ? "" : nombre.trim().split(/\s+/)[0];
  return primero ? `Hola, ${primero}:` : "Hola:";
}

/** Clave de idempotencia nueva para cada envío (un reintento con la misma no manda otro correo). */
export const nuevaClave = () => crypto.randomUUID();

export function CampoMensaje({ etiqueta = "Mensaje", ...props }: { etiqueta?: string } & ComponentProps<"textarea">) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="texto-etiqueta text-neutro-texto-secundario">{etiqueta}</label>
      <textarea
        id={id}
        maxLength={20000}
        {...props}
        className="min-h-24 w-full resize-y rounded-xl border border-neutro-borde px-4 py-3 texto-normal outline-none placeholder:text-neutro-texto-secundario focus:border-2 focus:border-marca-rojo focus:px-[0.9375rem] focus:py-[0.6875rem]"
      />
    </div>
  );
}

export const NOTA_PLANTILLA = "Se envía con la plantilla de DeliFast: saludo, tu mensaje, «Un saludo,» y la firma.";

/** Cómo lo verá quien lo recibe (texto escapado, párrafos separados por una línea en blanco). */
export function VistaPrevia({ saludo, mensaje, firma }: { saludo: string; mensaje: string; firma: string }) {
  const parrafos = mensaje.trim().split(/\n\s*\n/).filter((p) => p.trim());
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-neutro-borde bg-neutro-fondo px-5 py-4 texto-normal" aria-label="Vista previa del correo">
      {saludo.trim() && <p>{saludo.trim()}</p>}
      {parrafos.length ? parrafos.map((p, i) => <p key={i} className="whitespace-pre-line">{p.trim()}</p>)
        : <p className="text-neutro-texto-secundario">Tu mensaje aparecerá aquí.</p>}
      <p>Un saludo,</p>
      <div>
        <p className="font-semibold">{firma.trim() || FIRMA_POR_DEFECTO}</p>
        <p>DeliFast</p>
        <p className="texto-pequeno text-neutro-texto-secundario">soporte@delifast.es · delifast.es</p>
      </div>
    </div>
  );
}

/** Mensaje para el usuario a partir de un error de la API (el 429 trae el texto del backend). */
export function mensajeError(e: unknown): string {
  if (e instanceof ErrorApi && e.status === 429) {
    return `No se ha enviado: ${e.message.charAt(0).toLowerCase()}${e.message.slice(1)} Tu texto sigue aquí; puedes enviarlo más tarde.`;
  }
  return e instanceof Error ? e.message : "No se ha podido enviar.";
}

export const contar = (n: number) => plural(n, "correo");
