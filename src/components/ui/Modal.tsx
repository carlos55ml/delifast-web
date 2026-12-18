"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Icono } from "./Icono";

/**
 * Superposición con fondo oscuro (como A03 en Figma). Usa <dialog> nativo: Escape cierra,
 * el foco queda dentro y el resto de la página no es accesible mientras está abierta.
 */
export function Modal({ titulo, junto, subtitulo, abierto, onCerrar, children, tamano = "normal" }: {
  titulo: string;
  /** Algo junto al título (la etiqueta "Teléfono" en N09). */
  junto?: ReactNode;
  subtitulo?: string;
  abierto: boolean;
  onCerrar: () => void;
  children: ReactNode;
  /** normal = 600 px (A03); compacto = 480 px (N08); medio = 880 px (N12); ancho = 1120 px (N09). */
  tamano?: "normal" | "compacto" | "medio" | "ancho";
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (abierto && !dialogo.open) {
      dialogo.showModal();
      // showModal() lleva el foco al primer botón (Cerrar); mejor al primer campo, si lo hay.
      dialogo.querySelector<HTMLElement>("input:not([disabled]):not([type=hidden]):not(.sr-only), select, textarea")?.focus();
    }
    if (!abierto && dialogo.open) dialogo.close();
  }, [abierto]);

  return (
    <dialog
      ref={ref}
      onClose={onCerrar}
      onClick={(e) => e.target === ref.current && onCerrar()}
      aria-labelledby="modal-titulo"
      className={`m-auto max-w-[calc(100vw-32px)] rounded-[1.25rem] bg-white p-0 text-neutro-texto shadow-tarjeta backdrop:bg-black/40 ${{ normal: "w-[37.5rem]", compacto: "w-[30rem]", medio: "w-[55rem]", ancho: "w-[70rem]" }[tamano]}`}
    >
      <div className={`flex flex-col ${tamano === "compacto" ? "gap-3.5 px-5 py-5 md:px-7 md:py-6" : "gap-4 px-5 py-5 md:px-8 md:py-7"}`}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex items-center gap-3">
              <h2 id="modal-titulo" className="texto-titulo-l">{titulo}</h2>
              {junto}
            </div>
            {subtitulo && <p className="texto-pequeno text-neutro-texto-secundario">{subtitulo}</p>}
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="-m-2 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo">
            <Icono nombre="cerrar" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
