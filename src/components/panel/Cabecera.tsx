"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Icono } from "@/components/ui/Icono";
import { iniciales } from "@/lib/formato";
import { fijarMenuMovil, useMenuMovilAbierto } from "./menuMovil";
import { useUsuario } from "./UsuarioContexto";

/**
 * "Cabecera web" de Figma. `acciones` va antes de la campana (el interruptor "Abierto" del negocio).
 * `campana` sustituye al icono decorativo (en el negocio, enlace a incidencias con punto rojo).
 * En el móvil: botón de menú a la izquierda, título y subtítulo en una línea cada uno, solo el
 * avatar a la derecha y las acciones en una segunda fila a lo ancho. Se queda pegada arriba mientras
 * la columna de contenido hace scroll.
 */
export function Cabecera({ titulo, subtitulo, acciones, campana }: { titulo: string; subtitulo?: string; acciones?: ReactNode; campana?: ReactNode }) {
  const usuario = useUsuario();
  const menuAbierto = useMenuMovilAbierto();
  return (
    <header className="sticky top-0 z-30 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-3 border-b border-neutro-borde bg-white px-4 py-3 md:h-20 md:flex-nowrap md:justify-between md:gap-6 md:px-8 md:py-0">
      <button
        type="button"
        onClick={() => fijarMenuMovil(true)}
        aria-label="Abrir el menú"
        aria-controls="menu-lateral"
        aria-expanded={menuAbierto}
        className="-ml-1.5 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[0.625rem] hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo md:hidden"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden className="block size-6">
          <path d="M4 6h16M4 12h16M4 18h16" stroke="#1E1E1E" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h1 className="line-clamp-2 font-display text-lg leading-6 font-bold md:line-clamp-1 md:text-[1.375rem] md:leading-7">{titulo}</h1>
        <p className="min-h-[1.125rem] truncate texto-pequeno text-neutro-texto-secundario">{subtitulo}</p>
      </div>
      {acciones && (
        <div className="order-last flex w-full flex-wrap items-center justify-between gap-3 md:order-none md:w-auto md:shrink-0 md:flex-nowrap md:gap-5">
          {acciones}
        </div>
      )}
      <div className="flex shrink-0 items-center gap-3 md:gap-5">
        {campana ?? <Icono nombre="campana" />}
        <div className="flex items-center gap-2.5" title={usuario?.nombre}>
          <span className="flex size-9 items-center justify-center rounded-full bg-marca-rojo-claro texto-destacado text-marca-rojo" aria-hidden>
            {usuario ? iniciales(usuario.nombre) : ""}
          </span>
          <span className="hidden texto-destacado md:inline">{usuario?.nombre}</span>
        </div>
      </div>
    </header>
  );
}

/** Fecha de hoy calculada en el navegador (con Cache Components no se puede usar new Date() al prerenderizar). */
export function useFechaDeHoy() {
  const [hoy, setHoy] = useState<Date>();
  // eslint-disable-next-line react-hooks/set-state-in-effect -- la fecha solo existe en el navegador
  useEffect(() => setHoy(new Date()), []);
  return hoy;
}
