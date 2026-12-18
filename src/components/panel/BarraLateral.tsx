"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Icono, type NombreIcono } from "@/components/ui/Icono";
import { Logo } from "@/components/ui/Logo";
import { cerrarSesion } from "@/lib/auth/sesion";
import { iniciales } from "@/lib/formato";
import { useUsuario } from "./UsuarioContexto";

export type Seccion = { href: string; texto: string; icono: NombreIcono };

const elemento = "flex h-11 w-full items-center gap-3 rounded-[0.625rem] px-3 py-2.5 texto-normal transition focus-visible:outline-2 focus-visible:outline-marca-rojo";

/*
 * Barra plegada o expandida: se recuerda en este navegador (localStorage) y es la misma para
 * admin y negocio. useSyncExternalStore evita leer localStorage en el servidor (allí, expandida).
 */
const CLAVE = "delifast.barraLateralPlegada";
const oyentes = new Set<() => void>();
function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  window.addEventListener("storage", oyente);
  return () => {
    oyentes.delete(oyente);
    window.removeEventListener("storage", oyente);
  };
}
const leerPlegada = () => localStorage.getItem(CLAVE) === "1";
function guardarPlegada(plegada: boolean) {
  localStorage.setItem(CLAVE, plegada ? "1" : "0");
  oyentes.forEach((o) => o());
}

/**
 * "Barra lateral/Admin" y "Barra lateral/Negocio" de Figma. La primera sección es la de inicio
 * (solo está activa en su ruta exacta); el resto, en su ruta y las que cuelgan de ella.
 * El botón de arriba la pliega a solo iconos (con el nombre como tooltip) y la vuelve a expandir.
 */
export function BarraLateral({ etiqueta, secciones, descripcionUsuario }: {
  etiqueta: string;
  secciones: Seccion[];
  /** Línea bajo el nombre: "Administrador", "Dueño · Hamburguesería Pepe"... */
  descripcionUsuario?: string;
}) {
  const ruta = usePathname();
  const usuario = useUsuario();
  const inicio = secciones[0]!.href;
  const plegada = useSyncExternalStore(suscribir, leerPlegada, () => false);
  const textoOculto = plegada ? "sr-only" : "truncate";

  return (
    <nav
      aria-label={etiqueta}
      className={`sticky top-0 flex h-dvh shrink-0 flex-col gap-1 overflow-hidden border-r border-neutro-borde bg-white pt-6 pb-5 transition-[width] duration-200 ${
        plegada ? "w-[4.75rem] px-4" : "w-[16.5rem] px-4"
      }`}
    >
      <div className={`flex items-center pb-6 ${plegada ? "justify-center" : "justify-between pl-3"}`}>
        {!plegada && (
          <Link href={inicio} aria-label={`DeliFast: ir a ${secciones[0]!.texto.toLowerCase()}`}>
            <Logo />
          </Link>
        )}
        <button
          type="button"
          onClick={() => guardarPlegada(!plegada)}
          aria-expanded={!plegada}
          aria-label={plegada ? "Expandir el menú lateral" : "Plegar el menú lateral"}
          title={plegada ? "Expandir menú" : "Plegar menú"}
          className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[0.625rem] hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo"
        >
          <Icono nombre={plegada ? "chevron-derecha" : "chevron-izquierda"} />
        </button>
      </div>

      {secciones.map(({ href, texto, icono }) => {
        const activa = href === inicio ? ruta === href : ruta.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={activa ? "page" : undefined}
            title={plegada ? texto : undefined}
            className={`${elemento} ${activa ? "bg-marca-rojo-claro font-semibold text-marca-rojo" : "text-neutro-texto-secundario hover:bg-neutro-fondo"}`}
          >
            <Icono nombre={activa ? (`${icono}-activo` as NombreIcono) : icono} />
            <span className={textoOculto}>{texto}</span>
          </Link>
        );
      })}

      <div className="flex-1" />

      <div className={`flex items-center gap-2.5 py-3 ${plegada ? "justify-center" : "pl-3"}`} title={plegada ? usuario?.nombre : undefined}>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-marca-rojo-claro texto-destacado text-marca-rojo">
          {usuario ? iniciales(usuario.nombre) : ""}
        </span>
        <div className={plegada ? "sr-only" : "flex min-w-0 flex-col"}>
          <p className="truncate texto-destacado">{usuario?.nombre ?? "…"}</p>
          <p className="truncate texto-etiqueta text-neutro-texto-secundario">{descripcionUsuario}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={cerrarSesion}
        title={plegada ? "Cerrar sesión" : undefined}
        className={`${elemento} cursor-pointer text-neutro-texto-secundario hover:bg-neutro-fondo`}
      >
        <Icono nombre="cerrar-sesion" />
        <span className={textoOculto}>Cerrar sesión</span>
      </button>
    </nav>
  );
}
