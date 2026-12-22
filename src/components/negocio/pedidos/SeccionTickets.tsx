"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Boton } from "@/components/ui/Boton";
import { Icono } from "@/components/ui/Icono";
import { ErrorApi, api, datos } from "@/lib/api/client";
import type { AgenteImpresion, Impresora, PedidoNegocio, SolicitudReimpresion, TipoTicket } from "@/lib/api/tipos";
import { config } from "@/lib/config";
import { hora } from "@/lib/formato";
import { EN_CURSO, TEXTO_TIPO_TICKET, TIPO_CORTO, imprimirPedidoEnNavegador, ultimosPorImpresora } from "@/lib/impresion";
import { useConsulta } from "@/lib/useConsulta";
import { useNegocio } from "../NegocioContexto";
import { Aviso } from "@/components/ui/Aviso";

export const RUTA_IMPRESORAS = "/negocio/configuracion/impresoras";

/** Mientras haya tickets imprimiéndose, se vuelve a preguntar cada poco. */
const SONDEO_MS = 2500;

type ImpresoraLista = Impresora & { tipoTicket: TipoTicket };

/** Impresoras que imprimen (activas y configuradas), para el menú Reimprimir y el aviso de N02. */
export function useImpresorasActivas() {
  const { datos: agentes } = useConsulta(() => datos(api.GET("/negocio/impresion/agentes")), []);
  return agentes && impresorasActivas(agentes);
}

function impresorasActivas(agentes: AgenteImpresion[]): ImpresoraLista[] {
  return agentes.flatMap((a) => a.impresoras).filter((i): i is ImpresoraLista => i.activa && i.configurada && !!i.tipoTicket);
}

/**
 * Sección "Tickets" del detalle de un pedido aceptado (N10, N14, N14b): estado de los tickets
 * (el último trabajo de cada impresora) y el botón Reimprimir con su menú: todos los tickets o
 * uno por impresora. Si alguno falló, el error y el enlace a Configuración › Impresoras.
 * En la demostración, además, abre el diálogo de impresión del navegador.
 */
export function SeccionTickets({ pedido }: { pedido: PedidoNegocio }) {
  const { negocio } = useNegocio();
  const impresoras = useImpresorasActivas();
  const ruta = { params: { path: { id: pedido.id } } };
  const { datos: impresion, recargar } = useConsulta(() => datos(api.GET("/negocio/pedidos/{id}/impresion", ruta)), [pedido.id, pedido.estado]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<{ texto: string; sinImpresoras?: boolean }>();

  const ultimos = impresion ? ultimosPorImpresora(impresion.trabajos) : [];
  const enCurso = ultimos.some((t) => EN_CURSO.includes(t.estado));

  useEffect(() => {
    if (!enCurso) return;
    const t = setTimeout(recargar, SONDEO_MS);
    return () => clearTimeout(t);
  }, [enCurso, impresion, recargar]);

  async function reimprimir(filtro: SolicitudReimpresion) {
    setEnviando(true);
    setError(undefined);
    try {
      await datos(api.POST("/negocio/pedidos/{id}/imprimir", { ...ruta, body: filtro }));
      if (config.demo) await imprimirPedidoEnNavegador(pedido, negocio, filtro, "REIMPRESION");
      recargar();
    } catch (e) {
      setError({ texto: (e as Error).message, sinImpresoras: e instanceof ErrorApi && e.status === 409 });
    } finally {
      setEnviando(false);
    }
  }

  const fallidos = ultimos.filter((t) => t.estado === "ERROR");
  const impresos = ultimos.filter((t) => t.estado === "IMPRESO");
  const tipos = (lista: typeof ultimos) => [...new Set(lista.map((t) => TIPO_CORTO[t.tipoTicket]))].join(" y ");
  const ultimaHora = impresos.map((t) => t.impresoEn ?? t.creadoEn).sort().at(-1);
  const sinImpresoras = impresoras?.length === 0;

  return (
    <section aria-labelledby="tickets-titulo" className="flex flex-col gap-2.5">
      <h3 id="tickets-titulo" className="texto-subtitulo">Tickets</h3>
      <div aria-live="polite" className="flex flex-col gap-2">
        {!impresion ? (
          <p className="texto-pequeno text-neutro-texto-secundario">Cargando…</p>
        ) : ultimos.length === 0 ? (
          <p className="texto-pequeno text-neutro-texto-secundario">
            {sinImpresoras ? "No hay impresoras configuradas: los tickets no se imprimen." : "Este pedido no tiene tickets impresos."}
          </p>
        ) : (
          <>
            {fallidos.map((t) => (
              <Distintivo key={t.id} tono="error">
                <span aria-hidden>⚠</span> {TIPO_CORTO[t.tipoTicket]}: {t.error ?? "no se ha podido imprimir"}
              </Distintivo>
            ))}
            {enCurso && <Distintivo tono="aviso">Imprimiendo… · {tipos(ultimos.filter((t) => EN_CURSO.includes(t.estado)))}</Distintivo>}
            {!fallidos.length && !enCurso && ultimaHora && (
              <Distintivo tono="exito">
                <Icono nombre="check" className="size-3.5!" /> Impreso a las {hora(ultimaHora)} · {tipos(impresos)}
              </Distintivo>
            )}
            {fallidos.length > 0 && (
              <p className="texto-pequeno text-neutro-texto-secundario">
                {impresos.length > 0 && `El ${TEXTO_TIPO_TICKET[impresos[0]!.tipoTicket].toLowerCase()} salió a las ${hora(impresos[0]!.impresoEn ?? impresos[0]!.creadoEn)}. `}
                Revisa la impresora (papel, cable, que el ordenador del local esté encendido) y vuelve a imprimirlo.
              </p>
            )}
          </>
        )}
      </div>

      {error && (
        <Aviso tono="error" onCerrar={() => setError(undefined)}>{error.texto}</Aviso>
      )}

      <MenuReimprimir impresoras={impresoras} ocupado={enviando} onElegir={reimprimir} />

      {(fallidos.length > 0 || sinImpresoras || error?.sinImpresoras) && (
        <Link
          href={RUTA_IMPRESORAS}
          className="inline-flex items-center justify-center rounded-[0.625rem] border-[1.5px] border-neutro-borde bg-white px-[1.125rem] py-2.5 texto-destacado hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo"
        >
          Ver impresoras en Configuración
        </Link>
      )}
    </section>
  );
}

function Distintivo({ tono, children }: { tono: "exito" | "aviso" | "error"; children: React.ReactNode }) {
  const estilo = {
    exito: "bg-estado-exito-fondo text-estado-exito-texto",
    aviso: "bg-estado-aviso-fondo text-estado-aviso-texto",
    error: "bg-marca-rojo-claro text-estado-error",
  }[tono];
  return <p className={`inline-flex items-center gap-1.5 self-start rounded-md px-2.5 py-1 texto-etiqueta ${estilo}`}>{children}</p>;
}

/** "Reimprimir ticket" con su desplegable (N14): Todos los tickets / un ticket por impresora. */
function MenuReimprimir({ impresoras, ocupado, onElegir }: {
  impresoras?: ImpresoraLista[];
  ocupado: boolean;
  onElegir: (filtro: SolicitudReimpresion) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setAbierto(false);
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // que no cierre también la ventana del pedido
      e.preventDefault();
      setAbierto(false);
    };
    document.addEventListener("pointerdown", fuera);
    ref.current?.addEventListener("keydown", escape);
    const nodo = ref.current;
    nodo?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    return () => {
      document.removeEventListener("pointerdown", fuera);
      nodo?.removeEventListener("keydown", escape);
    };
  }, [abierto]);

  const elegir = (filtro: SolicitudReimpresion) => {
    setAbierto(false);
    onElegir(filtro);
  };
  const opcion = "w-full cursor-pointer px-3 py-2.5 text-left texto-pequeno hover:bg-neutro-fondo focus-visible:bg-neutro-fondo focus-visible:outline-none";

  return (
    <div ref={ref} className="relative">
      <Boton
        tipo="secundario"
        className="w-full gap-2"
        disabled={ocupado}
        aria-haspopup="menu"
        aria-expanded={abierto}
        onClick={() => setAbierto((a) => !a)}
      >
        <Icono nombre="imprimir-activo" className="size-5!" />
        {ocupado ? "Enviando…" : "Reimprimir ticket"}
        <Icono nombre="chevron-abajo" className="size-5!" />
      </Boton>
      {abierto && (
        <div role="menu" aria-label="Reimprimir" className="absolute inset-x-0 top-full z-10 mt-1.5 overflow-hidden rounded-xl border border-neutro-borde bg-white py-1 shadow-tarjeta">
          <button type="button" role="menuitem" className={opcion} onClick={() => elegir({})}>Todos los tickets</button>
          {impresoras?.map((i) => (
            <button key={i.id} type="button" role="menuitem" className={opcion} onClick={() => elegir({ impresoraId: i.id })}>
              {TEXTO_TIPO_TICKET[i.tipoTicket]} · {i.nombre}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
