"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { Icono, type NombreIcono } from "@/components/ui/Icono";
import { Logo } from "@/components/ui/Logo";
import { cerrarSesion } from "@/lib/auth/sesion";
import { iniciales } from "@/lib/formato";
import { fijarMenuMovil, useEsMovil, useMenuMovilAbierto } from "./menuMovil";
import { useUsuario } from "./UsuarioContexto";

/** `globo`: número en rojo junto al nombre (Soporte del administrador); 0 o sin valor, no sale. */
export type Seccion = { href: string; texto: string; icono: NombreIcono; globo?: number };

const elemento = "flex h-11 w-full shrink-0 items-center gap-3 rounded-[0.625rem] py-2.5 texto-normal transition focus-visible:outline-2 focus-visible:outline-marca-rojo";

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
  const esMovil = useEsMovil();
  const abiertaMovil = useMenuMovilAbierto();
  // En el móvil la barra se abre siempre expandida (por encima del contenido); plegar es cosa del escritorio.
  const plegada = useSyncExternalStore(suscribir, leerPlegada, () => false) && !esMovil;
  const textoOculto = plegada ? "sr-only" : "truncate";
  const cerrarMovil = () => fijarMenuMovil(false);
  // Plegada, el icono va centrado y sin relleno lateral: con px-3 solo le quedaban 20 px de ancho y se estrechaba.
  const relleno = plegada ? "justify-center px-0" : "px-3";

  // Al cambiar de página o pasar a escritorio, el menú del móvil se cierra; Escape también lo cierra.
  useEffect(() => fijarMenuMovil(false), [ruta, esMovil]);
  useEffect(() => {
    if (!abiertaMovil) return;
    const alPulsar = (e: KeyboardEvent) => e.key === "Escape" && fijarMenuMovil(false);
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [abiertaMovil]);

  return (
    <>
    {esMovil && abiertaMovil && (
      <div aria-hidden onClick={cerrarMovil} className="fixed inset-0 z-40 bg-black/40 md:hidden" />
    )}
    <nav
      aria-label={etiqueta}
      id="menu-lateral"
      className={`fixed inset-y-0 left-0 z-50 flex h-dvh shrink-0 flex-col gap-1 overflow-hidden border-r border-neutro-borde bg-white px-4 pt-[max(1.5rem,var(--franja-estado))] pb-5 shadow-tarjeta transition-[width,translate] duration-200 md:sticky md:top-0 md:z-auto md:translate-x-0 md:shadow-none ${
        abiertaMovil ? "translate-x-0" : "-translate-x-full max-md:invisible"
      } ${plegada ? "w-[4.75rem]" : "w-[16.5rem] max-md:max-w-[85vw]"}`}
    >
      <div className={`flex items-center pb-6 ${plegada ? "justify-center" : "justify-between pl-3"}`}>
        {!plegada && (
          <Link href={inicio} aria-label={`DeliFast: ir a ${secciones[0]!.texto.toLowerCase()}`}>
            <Logo />
          </Link>
        )}
        {esMovil ? (
          <button
            type="button"
            onClick={cerrarMovil}
            aria-label="Cerrar el menú"
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[0.625rem] hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo"
          >
            <Icono nombre="cerrar" />
          </button>
        ) : (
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
        )}
      </div>

      {secciones.map(({ href, texto, icono, globo }) => {
        const conGlobo = !!globo && globo > 0;
        const textoGlobo = globo! > 99 ? "99+" : String(globo);
        const activa = href === inicio ? ruta === href : ruta.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={activa ? "page" : undefined}
            title={plegada ? (conGlobo ? `${texto} (${globo} sin leer)` : texto) : undefined}
            onClick={cerrarMovil}
            className={`${elemento} ${relleno} relative ${activa ? "bg-marca-rojo-claro font-semibold text-marca-rojo" : "text-neutro-texto-secundario hover:bg-neutro-fondo"}`}
          >
            <Icono nombre={activa ? (`${icono}-activo` as NombreIcono) : icono} />
            <span className={plegada ? "sr-only" : "min-w-0 flex-1 truncate"}>{texto}</span>
            {conGlobo && (
              <span className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-marca-rojo px-1.5 texto-etiqueta text-white ${plegada ? "absolute top-1 right-1 h-4 min-w-4 px-1 text-[0.625rem]" : ""}`}>
                <span aria-hidden>{textoGlobo}</span>
                <span className="sr-only">, {globo} sin leer</span>
              </span>
            )}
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
        className={`${elemento} ${relleno} cursor-pointer text-neutro-texto-secundario hover:bg-neutro-fondo`}
      >
        <Icono nombre="cerrar-sesion" />
        <span className={textoOculto}>Cerrar sesión</span>
      </button>
    </nav>
    </>
  );
}
