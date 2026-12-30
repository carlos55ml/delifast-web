"use client";

import { useEffect, useRef, useState } from "react";
import { Aviso } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { Chip } from "@/components/ui/Chip";
import { Icono } from "@/components/ui/Icono";
import { Cabecera } from "@/components/panel/Cabecera";
import { api, datos } from "@/lib/api/client";
import type { CarpetaSoporte, ConversacionResumen, PaginaConversaciones } from "@/lib/api/tipos";
import { useConsulta } from "@/lib/useConsulta";
import { DetalleConversacion } from "./DetalleConversacion";
import { ModalCorreoNuevo } from "./ModalCorreoNuevo";
import { restarNoLeidas, useNoLeidas } from "./noLeidas";

const CARPETAS: { carpeta: CarpetaSoporte; texto: string }[] = [
  { carpeta: "BANDEJA", texto: "Bandeja" },
  { carpeta: "ARCHIVADOS", texto: "Archivados" },
  { carpeta: "ENVIADOS", texto: "Enviados" },
];

const ZONA = "Europe/Madrid";
const diaDe = (f: Date) => new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeZone: ZONA }).format(f);

/** Hora en la lista: "19:32" hoy, "Ayer", "28 dic" o "28 dic 2025". */
function cuando(iso: string): string {
  const fecha = new Date(iso);
  const ahora = new Date();
  const ayer = new Date(ahora.getTime() - 86_400_000);
  if (diaDe(fecha) === diaDe(ahora)) return new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: ZONA }).format(fecha);
  if (diaDe(fecha) === diaDe(ayer)) return "Ayer";
  const mismoAnio = fecha.getFullYear() === ahora.getFullYear();
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: mismoAnio ? undefined : "numeric", timeZone: ZONA }).format(fecha).replace(".", "");
}

/** A10, A10b, A10c: buzón soporte@delifast.es con la lista a la izquierda y la conversación a la derecha. */
export function VistaSoporte() {
  const noLeidas = useNoLeidas();
  const [carpeta, setCarpeta] = useState<CarpetaSoporte>("BANDEJA");
  const [texto, setTexto] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [seleccion, setSeleccion] = useState<string>();
  const [mas, setMas] = useState<ConversacionResumen[]>([]);
  const [siguienteMas, setSiguienteMas] = useState<string | null>();
  const [cargandoMas, setCargandoMas] = useState(false);
  const [nuevo, setNuevo] = useState(false);
  const [aviso, setAviso] = useState<{ tono: "exito" | "error"; texto: string }>();

  useEffect(() => {
    const t = setTimeout(() => setBusqueda(texto.trim()), 300);
    return () => clearTimeout(t);
  }, [texto]);

  const { datos: pagina, error, cargando, recargar, fijar } = useConsulta(
    () => datos(api.GET("/admin/soporte/conversaciones", { params: { query: { carpeta, texto: busqueda || undefined } } })),
    [carpeta, busqueda],
  );

  // Al cambiar de carpeta o búsqueda se olvidan las páginas extra.
  const claveLista = `${carpeta}#${busqueda}`;
  const [claveAnterior, setClaveAnterior] = useState(claveLista);
  if (claveAnterior !== claveLista) {
    setClaveAnterior(claveLista);
    setMas([]);
    setSiguienteMas(undefined);
  }

  // Al volver a la pestaña se recarga la lista (puede haber correos nuevos o leídos en Resend).
  useEffect(() => {
    const alVolver = () => document.visibilityState === "visible" && recargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [recargar]);

  // Un correo nuevo (webhook → contador) también trae la lista al día si estás en la bandeja.
  // En el móvil la conversación sustituye a la lista: se empieza a leer desde arriba.
  const detalle = useRef<HTMLElement>(null);
  useEffect(() => {
    if (seleccion && !window.matchMedia("(min-width: 1024px)").matches) detalle.current?.scrollIntoView({ block: "start" });
  }, [seleccion]);

  const anterior = useRef(noLeidas);
  useEffect(() => {
    if (anterior.current !== undefined && noLeidas !== undefined && noLeidas > anterior.current && carpeta === "BANDEJA" && !busqueda) recargar();
    anterior.current = noLeidas;
  }, [noLeidas, carpeta, busqueda, recargar]);

  const conversaciones = [...(pagina?.contenido ?? []), ...mas.filter((m) => !pagina?.contenido.some((c) => c.id === m.id))];
  const siguiente = siguienteMas === undefined ? pagina?.siguiente : siguienteMas;

  async function cargarMas() {
    if (!siguiente) return;
    setCargandoMas(true);
    try {
      const resto = await datos(api.GET("/admin/soporte/conversaciones", { params: { query: { carpeta, despues: siguiente } } }));
      setMas((m) => [...m, ...resto.contenido]);
      setSiguienteMas(resto.siguiente ?? null);
    } catch (e) {
      setAviso({ tono: "error", texto: (e as Error).message });
    } finally {
      setCargandoMas(false);
    }
  }

  /** Cambia una conversación de la lista sin volver a pedirla (al leerla, archivarla…). */
  function cambiarEnLista(id: string, cambio: Partial<ConversacionResumen> | "quitar") {
    const aplicar = (c: ConversacionResumen) => (c.id === id && cambio !== "quitar" ? { ...c, ...cambio } : c);
    const filtrar = (c: ConversacionResumen) => cambio !== "quitar" || c.id !== id;
    fijar((p) => (p ? { ...p, contenido: p.contenido.filter(filtrar).map(aplicar) } : (p as unknown as PaginaConversaciones)));
    setMas((m) => m.filter(filtrar).map(aplicar));
  }

  function alLeer(id: string, leida: boolean) {
    const c = conversaciones.find((x) => x.id === id);
    if (c && c.leida !== leida && c.carpeta === "BANDEJA") restarNoLeidas(leida ? 1 : -1);
    cambiarEnLista(id, { leida });
  }

  function alMover(id: string, destino: CarpetaSoporte) {
    const c = conversaciones.find((x) => x.id === id);
    if (c && !c.leida && c.carpeta === "BANDEJA" && destino !== "BANDEJA") restarNoLeidas(1);
    if (c && !c.leida && c.carpeta !== "BANDEJA" && destino === "BANDEJA") restarNoLeidas(-1);
    if (!busqueda) cambiarEnLista(id, "quitar");
    else cambiarEnLista(id, { carpeta: destino });
    setSeleccion(undefined);
    setAviso({ tono: "exito", texto: destino === "ARCHIVADOS" ? "Conversación archivada." : "Conversación devuelta a la bandeja." });
  }

  const textoCarpeta = (c: (typeof CARPETAS)[number]) =>
    c.carpeta === "BANDEJA" && noLeidas ? `${c.texto} · ${noLeidas}` : c.texto;

  const vacia = carpeta === "BANDEJA" && !busqueda
    ? { titulo: "No hay correos en la bandeja", texto: "Los archivados siguen en Archivados." }
    : busqueda
      ? { titulo: "No hay resultados", texto: "Prueba con otro nombre, correo o palabra." }
      : { titulo: carpeta === "ARCHIVADOS" ? "No hay conversaciones archivadas" : "No has enviado correos todavía", texto: "" };

  const subtitulo = `soporte@delifast.es${noLeidas !== undefined ? ` · ${noLeidas ? `${noLeidas} sin leer` : "todo leído"}` : ""}`;

  return (
    <>
      <Cabecera titulo="Soporte" subtitulo={subtitulo} />
      <main className="flex min-h-0 flex-1 flex-col gap-4 px-4 py-5 md:px-8 md:py-7">
        {aviso && <Aviso tono={aviso.tono} onCerrar={() => setAviso(undefined)}>{aviso.texto}</Aviso>}
        <div className="grid min-h-0 flex-1 gap-6 lg:grid-cols-[23.75rem_minmax(0,1fr)]">
          {/* Lista: en pantallas estrechas se oculta mientras se lee una conversación. */}
          <section aria-label="Conversaciones" className={`flex min-h-[28rem] flex-col gap-4 rounded-2xl bg-white px-4 py-5 shadow-tarjeta lg:flex ${seleccion ? "max-lg:hidden" : ""}`}>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Carpeta">
              {CARPETAS.map((c) => (
                <Chip key={c.carpeta} texto={textoCarpeta(c)} seleccionado={!busqueda && carpeta === c.carpeta}
                  onClick={() => { setCarpeta(c.carpeta); setTexto(""); setBusqueda(""); setSeleccion(undefined); }} />
              ))}
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="texto-etiqueta text-neutro-texto-secundario">Buscar en el buzón</span>
              <span className="flex h-11 items-center gap-2 rounded-[0.625rem] border border-neutro-borde bg-white px-3 focus-within:border-marca-rojo">
                {/* eslint-disable-next-line @next/next/no-img-element -- icono SVG de Figma */}
                <img src="/iconos/buscar.svg" alt="" width={18} height={18} aria-hidden className="size-[1.125rem]" />
                <input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={200} placeholder="Nombre, correo o texto"
                  className="min-w-0 flex-1 bg-transparent texto-pequeno outline-none placeholder:text-neutro-texto-secundario" />
              </span>
            </label>
            <Boton onClick={() => setNuevo(true)} className="w-full">Correo nuevo</Boton>

            {error && !pagina ? (
              <div role="alert" className="flex flex-col items-start gap-2 py-6 texto-normal text-estado-error">
                <p>{error.message}</p>
                <Boton tipo="fantasma" onClick={recargar}>Reintentar</Boton>
              </div>
            ) : !pagina ? (
              <p role="status" className="py-6 texto-normal text-neutro-texto-secundario">Cargando…</p>
            ) : conversaciones.length === 0 ? (
              <div className="flex flex-col items-center gap-1 py-10 text-center">
                <Icono nombre="correo" className="mb-2 size-8 opacity-60" />
                <p className="texto-destacado">{vacia.titulo}</p>
                {vacia.texto && <p className="texto-pequeno text-neutro-texto-secundario">{vacia.texto}</p>}
              </div>
            ) : (
              <ul className={`-mx-1 flex flex-col gap-1 overflow-y-auto ${cargando ? "opacity-60" : ""}`} aria-busy={cargando}>
                {conversaciones.map((c) => (
                  <li key={c.id}>
                    <FilaConversacion c={c} activa={c.id === seleccion} onElegir={() => setSeleccion(c.id)} mostrarCarpeta={!!busqueda} />
                  </li>
                ))}
                {siguiente && (
                  <li className="pt-2">
                    <Boton tipo="fantasma" onClick={cargarMas} disabled={cargandoMas} className="w-full">{cargandoMas ? "Cargando…" : "Cargar más"}</Boton>
                  </li>
                )}
              </ul>
            )}
          </section>

          <section ref={detalle} aria-label="Conversación" className={`flex min-h-[28rem] min-w-0 flex-col rounded-2xl bg-white shadow-tarjeta ${seleccion ? "" : "max-lg:hidden"}`}>
            {seleccion ? (
              <DetalleConversacion
                key={seleccion}
                id={seleccion}
                onVolver={() => setSeleccion(undefined)}
                onLeida={(leida) => alLeer(seleccion, leida)}
                onMovida={(destino) => alMover(seleccion, destino)}
                onEnviada={() => { recargar(); setAviso({ tono: "exito", texto: "Respuesta enviada." }); }}
              />
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-1 px-6 py-10 text-center">
                <Icono nombre="correo" className="mb-2 size-10 opacity-50" />
                <p className="texto-destacado">Elige una conversación para leerla</p>
                <p className="texto-pequeno text-neutro-texto-secundario">o escribe un correo nuevo desde soporte@delifast.es.</p>
              </div>
            )}
          </section>
        </div>
      </main>

      <ModalCorreoNuevo
        abierto={nuevo}
        onCerrar={() => setNuevo(false)}
        onEnviado={(para) => {
          setNuevo(false);
          setAviso({ tono: "exito", texto: `Correo enviado a ${para}.` });
          if (carpeta === "ENVIADOS") recargar();
        }}
      />
    </>
  );
}

const TEXTO_CARPETA: Partial<Record<CarpetaSoporte, string>> = { ARCHIVADOS: "Archivado", ENVIADOS: "Enviado", SPAM: "Spam", PAPELERA: "Papelera" };

function FilaConversacion({ c, activa, onElegir, mostrarCarpeta }: { c: ConversacionResumen; activa: boolean; onElegir: () => void; mostrarCarpeta: boolean }) {
  const sinLeer = !c.leida;
  return (
    <button
      type="button"
      onClick={onElegir}
      aria-current={activa ? "true" : undefined}
      className={`flex w-full cursor-pointer flex-col gap-1 rounded-xl py-3 pr-4 pl-7 text-left transition focus-visible:outline-2 focus-visible:outline-marca-rojo ${activa ? "bg-marca-rojo-claro" : "hover:bg-neutro-fondo"}`}
    >
      <span className="relative flex items-center gap-2">
        {sinLeer && <span className="absolute -left-4 size-2 rounded-full bg-marca-rojo" aria-hidden />}
        <span className={`min-w-0 flex-1 truncate texto-normal ${sinLeer ? "font-semibold" : ""}`}>
          {c.nombre}
          {c.numeroCorreos > 1 && <span className="font-normal">{`  (${c.numeroCorreos})`}</span>}
          {sinLeer && <span className="sr-only"> (sin leer)</span>}
        </span>
        {c.tieneAdjuntos && <Icono nombre="adjunto" className="size-4" />}
        <span className={`shrink-0 texto-pequeno tabular-nums ${sinLeer ? "text-marca-rojo" : "text-neutro-texto-secundario"}`}>{cuando(c.ultimaActividad)}</span>
      </span>
      <span className={`truncate texto-pequeno ${sinLeer ? "font-semibold" : ""}`}>{c.asunto || "(Sin asunto)"}</span>
      {mostrarCarpeta && TEXTO_CARPETA[c.carpeta] && (
        <span className="w-fit rounded-full bg-neutro-gris px-2 py-0.5 texto-etiqueta text-neutro-texto-secundario">{TEXTO_CARPETA[c.carpeta]}</span>
      )}
    </button>
  );
}
