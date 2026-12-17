"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

export type OpcionSelector = { valor: string; texto: string; deshabilitada?: boolean };

/**
 * Desplegable con el estilo de DeliFast, en lugar del <select> del navegador: caja blanca con
 * flecha y una lista con sombra en la que la opción elegida va en rojo con ✓. Sigue el patrón
 * "combobox de solo selección" de ARIA: el foco se queda en el botón y las flechas, Inicio, Fin,
 * Intro, Escape y las letras mueven la opción activa. La lista se coloca con position: fixed
 * para que no la recorten las tablas ni los diálogos, y se abre hacia arriba si no cabe debajo.
 *
 * Funciona controlado (`valor` + `onCambiar`) o no controlado (`valorInicial`); con `name`
 * añade un campo oculto para que el valor llegue en el FormData del formulario.
 */
export function Selector({
  valor, valorInicial = "", opciones, onCambiar, name, id, className = "", estiloLista = "texto-normal",
  etiquetaAccesible, etiquetadoPor, descritoPor, invalido, marcador = "Elige una opción", disabled,
}: {
  valor?: string;
  valorInicial?: string;
  opciones: OpcionSelector[];
  onCambiar?: (valor: string) => void;
  name?: string;
  id?: string;
  /** Clases de la caja (alto, bordes, tipografía). */
  className?: string;
  /** Tipografía de las opciones de la lista. */
  estiloLista?: string;
  etiquetaAccesible?: string;
  etiquetadoPor?: string;
  descritoPor?: string;
  invalido?: boolean;
  /** Texto si el valor no corresponde a ninguna opción. */
  marcador?: string;
  disabled?: boolean;
}) {
  const [interno, setInterno] = useState(valorInicial);
  const actual = valor ?? interno;
  const [abierto, setAbierto] = useState(false);
  const [activa, setActiva] = useState(-1);
  const [posicion, setPosicion] = useState<CSSProperties>();
  const boton = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const busqueda = useRef({ texto: "", hasta: 0 });
  const base = useId();
  const idLista = `${base}-lista`;
  const idOpcion = (i: number) => `${base}-op-${i}`;

  const elegida = opciones.find((o) => o.valor === actual);
  const indiceElegida = opciones.findIndex((o) => o.valor === actual);

  const colocar = useCallback(() => {
    const caja = boton.current?.getBoundingClientRect();
    if (!caja) return;
    const margen = 6;
    const debajo = window.innerHeight - caja.bottom - margen - 8;
    const encima = caja.top - margen - 8;
    const haciaArriba = debajo < 220 && encima > debajo;
    setPosicion({
      position: "fixed",
      left: caja.left,
      minWidth: caja.width,
      maxWidth: Math.max(caja.width, 360),
      maxHeight: Math.min(360, haciaArriba ? encima : debajo),
      ...(haciaArriba ? { bottom: window.innerHeight - caja.top + margen } : { top: caja.bottom + margen }),
    });
  }, []);

  const abrir = (indice = indiceElegida) => {
    if (disabled) return;
    colocar();
    setActiva(indice >= 0 ? indice : siguienteHabilitada(opciones, -1, 1));
    setAbierto(true);
  };
  const cerrar = () => setAbierto(false);
  const elegir = (i: number) => {
    const opcion = opciones[i];
    if (!opcion || opcion.deshabilitada) return;
    if (valor === undefined) setInterno(opcion.valor);
    if (opcion.valor !== actual) onCambiar?.(opcion.valor);
    cerrar();
    boton.current?.focus();
  };

  // Mientras está abierta: se cierra al pulsar fuera, y se recoloca al desplazar o redimensionar.
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!boton.current?.contains(t) && !lista.current?.contains(t)) cerrar();
    };
    const desplazar = (e: Event) => {
      if (!lista.current?.contains(e.target as Node)) colocar();
    };
    document.addEventListener("pointerdown", fuera);
    window.addEventListener("scroll", desplazar, true);
    window.addEventListener("resize", colocar);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      window.removeEventListener("scroll", desplazar, true);
      window.removeEventListener("resize", colocar);
    };
  }, [abierto, colocar]);

  // La opción activa siempre a la vista dentro de la lista.
  useLayoutEffect(() => {
    if (abierto && activa >= 0) document.getElementById(idOpcion(activa))?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- idOpcion depende solo de base
  }, [abierto, activa]);

  function teclado(e: KeyboardEvent<HTMLButtonElement>) {
    const mover = (indice: number) => { e.preventDefault(); setActiva(indice); };
    if (!abierto) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        abrir();
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown": return mover(siguienteHabilitada(opciones, activa, 1));
      case "ArrowUp": return mover(siguienteHabilitada(opciones, activa, -1));
      case "Home": return mover(siguienteHabilitada(opciones, -1, 1));
      case "End": return mover(siguienteHabilitada(opciones, opciones.length, -1));
      case "Enter":
      case " ":
        e.preventDefault();
        return elegir(activa);
      case "Escape":
        // Sin preventDefault, Escape cerraría también el <dialog> que contiene el selector.
        e.preventDefault();
        e.stopPropagation();
        return cerrar();
      case "Tab":
        return cerrar();
    }
    // Escribir letras salta a la primera opción que empieza por ellas.
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const ahora = Date.now();
      const b = busqueda.current;
      b.texto = (ahora > b.hasta ? "" : b.texto) + e.key.toLowerCase();
      b.hasta = ahora + 700;
      const i = opciones.findIndex((o) => !o.deshabilitada && o.texto.toLowerCase().startsWith(b.texto));
      if (i >= 0) setActiva(i);
    }
  }

  return (
    <>
      <button
        ref={boton}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-activedescendant={abierto && activa >= 0 ? idOpcion(activa) : undefined}
        aria-label={etiquetaAccesible}
        aria-labelledby={etiquetadoPor}
        aria-describedby={descritoPor}
        aria-invalid={invalido || undefined}
        disabled={disabled}
        onClick={() => (abierto ? cerrar() : abrir())}
        onKeyDown={teclado}
        className={`flex min-w-0 cursor-pointer items-center gap-2 text-left outline-none disabled:cursor-not-allowed ${className}`}
      >
        <span className={`min-w-0 flex-1 truncate ${elegida ? "" : "text-neutro-texto-secundario"}`}>{elegida?.texto ?? marcador}</span>
        <Flecha abierta={abierto} />
      </button>
      {name && <input type="hidden" name={name} value={actual} />}
      {abierto && posicion && (
        <ul
          ref={lista}
          id={idLista}
          role="listbox"
          aria-labelledby={etiquetadoPor}
          aria-label={etiquetadoPor ? undefined : etiquetaAccesible}
          style={posicion}
          className={`z-50 flex flex-col gap-0.5 overflow-y-auto rounded-xl border border-neutro-borde bg-white p-1.5 text-neutro-texto shadow-tarjeta ${estiloLista}`}
        >
          {opciones.map((o, i) => {
            const seleccionada = o.valor === actual;
            return (
              <li
                key={o.valor}
                id={idOpcion(i)}
                role="option"
                aria-selected={seleccionada}
                aria-disabled={o.deshabilitada || undefined}
                onPointerMove={() => !o.deshabilitada && setActiva(i)}
                // pointerdown sin foco: el foco se queda en el botón.
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => elegir(i)}
                className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 ${
                  o.deshabilitada ? "cursor-default text-neutro-texto-secundario" : "cursor-pointer"
                } ${i === activa && !o.deshabilitada ? "bg-neutro-fondo" : ""} ${seleccionada ? "font-semibold text-marca-rojo" : ""}`}
              >
                <span className="min-w-0 flex-1 truncate">{o.texto}</span>
                {seleccionada && <span aria-hidden>✓</span>}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function siguienteHabilitada(opciones: OpcionSelector[], desde: number, paso: 1 | -1): number {
  for (let i = desde + paso; i >= 0 && i < opciones.length; i += paso) {
    if (!opciones[i]!.deshabilitada) return i;
  }
  return desde >= 0 && desde < opciones.length ? desde : -1;
}

function Flecha({ abierta }: { abierta: boolean }) {
  return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" className={`shrink-0 text-neutro-texto-secundario transition-transform ${abierta ? "rotate-180" : ""}`}>
      <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
