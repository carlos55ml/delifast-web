import type { ReactNode } from "react";
import { Icono } from "./Icono";

const TONOS = {
  exito: "bg-estado-exito-fondo text-estado-exito-texto",
  error: "bg-marca-rojo-claro text-estado-error",
} as const;

/**
 * Cuadro de mensaje (confirmación o error) con una "x" para descartarlo. `onCerrar` suele vaciar
 * el estado que lo muestra; sin él, no lleva "x".
 */
export function Aviso({ tono = "exito", onCerrar, className = "", children }: {
  tono?: keyof typeof TONOS;
  onCerrar?: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role={tono === "error" ? "alert" : "status"} className={`flex items-start gap-2 rounded-[0.625rem] px-4 py-2.5 texto-pequeno ${TONOS[tono]} ${className}`}>
      <p className="min-w-0 flex-1">{children}</p>
      {onCerrar && (
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Descartar mensaje"
          className="-my-1.5 -mr-2 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-marca-rojo"
        >
          <Icono nombre="cerrar" className="size-4" />
        </button>
      )}
    </div>
  );
}
