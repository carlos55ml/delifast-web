"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useUsuario } from "@/components/panel/UsuarioContexto";
import { Boton } from "@/components/ui/Boton";
import { Icono } from "@/components/ui/Icono";
import { ModalConfirmar } from "@/components/ui/ModalConfirmar";
import { EstadoTabla } from "@/components/ui/Tarjeta";
import { api, datos } from "@/lib/api/client";
import type { AgenteImpresion, DescargaAgente, Impresora, SistemaOperativo } from "@/lib/api/tipos";
import { config } from "@/lib/config";
import { useNegocio } from "@/components/negocio/NegocioContexto";
import { TEXTO_SISTEMA, TEXTO_TIPO_TICKET, haceCuanto, imprimirPruebaEnNavegador, origenImpresora, sistemaDelNavegador } from "@/lib/impresion";
import { useConsulta } from "@/lib/useConsulta";
import { CabeceraNegocio } from "../../CabeceraNegocio";
import { PestanasConfiguracion } from "../PestanasConfiguracion";
import { ModalImpresora } from "./ModalImpresora";
import { ModalVincular } from "./ModalVincular";
import { Aviso } from "@/components/ui/Aviso";

const tarjeta = "flex flex-col rounded-2xl bg-white px-4 py-4 shadow-tarjeta md:px-6 md:py-5";
/** Para ver al momento si el ordenador se conecta y las impresoras que detecta. */
const RECARGA_MS = 10_000;
/** Como el backend: sin noticias del programa en 60 s, "Sin conexión" (más un margen por la recarga). */
const SIN_CONEXION_MS = 75_000;
/** Tras vincular, el programa tarda unos segundos en informar de sus impresoras. */
const BUSCANDO_MS = 30_000;
const SOLO_DUENO = "Solo el dueño del negocio puede cambiar las impresoras";

/**
 * N07 › Impresoras (RF-33). Sin ordenadores, N15: los tres pasos, descargar DeliFast Print y
 * "Vincular ordenador". Con ordenadores, N17: cada ordenador con su estado y sus impresoras
 * (configurar, imprimir prueba) y, a la derecha, la descarga y los consejos. Con `?vincular=`
 * (desde el programa) abre N16 con el código puesto. Ver es para todos; cambiar, solo el dueño.
 */
export function VistaImpresoras() {
  const usuario = useUsuario();
  const esDueno = !!usuario?.esDueno;
  const router = useRouter();
  const ruta = usePathname();
  const codigoUrl = useSearchParams().get("vincular") ?? undefined;

  const { negocio } = useNegocio();
  const { datos: agentes, error, recargar, fijar } = useConsulta(() => datos(api.GET("/negocio/impresion/agentes")), []);
  const { datos: descarga } = useConsulta(() => datos(api.GET("/negocio/impresion/descarga")), []);
  const [vinculandoManual, setVinculando] = useState<{ codigo?: string }>();
  // Enlace "Vincular en la web" de DeliFast Print: ?vincular= abre N16 con el código puesto.
  const [codigoCerrado, setCodigoCerrado] = useState<string>();
  const vinculando = vinculandoManual ?? (codigoUrl && codigoUrl !== codigoCerrado ? { codigo: codigoUrl } : undefined);
  const cerrarVinculacion = () => {
    setVinculando(undefined);
    if (codigoUrl) {
      setCodigoCerrado(codigoUrl);
      router.replace(ruta);
    }
  };
  const [configurando, setConfigurando] = useState<number>();
  const [desvinculando, setDesvinculando] = useState<AgenteImpresion>();
  const [aviso, setAviso] = useState<{ error?: boolean; texto: string }>();

  useEffect(() => {
    const intervalo = setInterval(recargar, RECARGA_MS);
    const alVolver = () => document.visibilityState === "visible" && recargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [recargar]);

  const impresoraAbierta = agentes?.flatMap((a) => a.impresoras).find((i) => i.id === configurando);
  const agenteDeAbierta = agentes?.find((a) => a.id === impresoraAbierta?.agenteId);

  function sustituirImpresora(impresora: Impresora) {
    fijar((lista = []) => lista.map((a) => ({ ...a, impresoras: a.impresoras.map((i) => (i.id === impresora.id ? impresora : i)) })));
  }

  async function probar(impresora: Impresora) {
    setAviso(undefined);
    try {
      await datos(api.POST("/negocio/impresion/impresoras/{id}/prueba", { params: { path: { id: impresora.id } }, body: {} }));
      if (config.demo) imprimirPruebaEnNavegador({ ...impresora, tipoTicket: impresora.tipoTicket ?? "COMPLETO" }, negocio);
      setAviso({ texto: `Ticket de prueba enviado a ${impresora.nombre}.` });
    } catch (e) {
      setAviso({ error: true, texto: (e as Error).message });
    }
  }

  return (
    <>
      <CabeceraNegocio titulo="Configuración del negocio" subtitulo="Conecta las impresoras de tickets del local" />
      <main className="flex flex-1 flex-col gap-5 px-4 py-5 md:px-8 md:py-7">
        <PestanasConfiguracion activa="impresoras" />
        {aviso && (
          <Aviso tono={aviso.error ? "error" : "exito"} onCerrar={() => setAviso(undefined)}>{aviso.texto}</Aviso>
        )}
        {!agentes ? (
          <div className={tarjeta}>
            {error ? (
              <EstadoTabla error onReintentar={recargar}>No se han podido cargar las impresoras. {error.message}</EstadoTabla>
            ) : (
              <EstadoTabla>Cargando las impresoras…</EstadoTabla>
            )}
          </div>
        ) : agentes.length === 0 ? (
          <SinOrdenadores descarga={descarga} esDueno={esDueno} onVincular={() => setVinculando({})} />
        ) : (
          <div className="flex flex-1 flex-col gap-6 lg:flex-row lg:items-stretch">
            <section aria-labelledby="titulo-ordenadores" className={`${tarjeta} min-w-0 flex-1 gap-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="titulo-ordenadores" className="texto-subtitulo">Ordenadores vinculados</h2>
                <Boton tipo="secundario" disabled={!esDueno} title={esDueno ? undefined : SOLO_DUENO} onClick={() => setVinculando({})}>
                  + Vincular ordenador
                </Boton>
              </div>
              {agentes.map((agente) => (
                <TarjetaOrdenador
                  key={agente.id}
                  agente={agente}
                  descarga={descarga}
                  esDueno={esDueno}
                  onConfigurar={setConfigurando}
                  onProbar={probar}
                  onDesvincular={() => setDesvinculando(agente)}
                />
              ))}
              <p className="texto-pequeno text-neutro-texto-secundario">
                Al aceptar un pedido o crearlo por teléfono, cada impresora saca su ticket. Desde el detalle del pedido puedes reimprimirlo.
              </p>
            </section>
            <AyudaDescarga descarga={descarga} />
          </div>
        )}
      </main>

      <ModalVincular
        abierto={!!vinculando}
        codigoInicial={vinculando?.codigo}
        onCerrar={cerrarVinculacion}
        onVinculado={(agente) => {
          cerrarVinculacion();
          fijar((lista = []) => [...lista.filter((a) => a.id !== agente.id), agente]);
          setAviso({ texto: `${agente.nombre} vinculado. Sus impresoras aparecerán aquí en unos segundos: configúralas para que impriman.` });
          // El programa informa de sus impresoras justo después de vincularse.
          setTimeout(recargar, 3000);
        }}
      />
      <ModalImpresora
        impresora={impresoraAbierta}
        agente={agenteDeAbierta}
        onCerrar={() => setConfigurando(undefined)}
        onGuardada={(impresora) => {
          sustituirImpresora(impresora);
          setConfigurando(undefined);
          setAviso({ texto: `${impresora.nombre} configurada: imprimirá el ${TEXTO_TIPO_TICKET[impresora.tipoTicket ?? "COMPLETO"].toLowerCase()}.` });
        }}
      />
      <ModalConfirmar
        titulo="Desvincular ordenador"
        abierto={!!desvinculando}
        textoConfirmar="Desvincular"
        onCerrar={() => setDesvinculando(undefined)}
        onConfirmar={async () => {
          const agente = desvinculando!;
          await datos(api.DELETE("/negocio/impresion/agentes/{id}", { params: { path: { id: agente.id } } }));
          fijar((lista = []) => lista.filter((a) => a.id !== agente.id));
          setAviso({ texto: `${agente.nombre} desvinculado.` });
        }}
      >
        {desvinculando?.nombre} dejará de imprimir tickets. Para volver a usarlo, abre DeliFast Print en ese ordenador y vincúlalo de nuevo.
      </ModalConfirmar>
    </>
  );
}

/** Botón de descarga del instalador para el sistema de este ordenador. */
function BotonDescarga({ descarga, sistema, className = "" }: { descarga?: DescargaAgente; sistema: SistemaOperativo; className?: string }) {
  return (
    <a
      href={descarga?.instaladores[sistema]}
      aria-disabled={!descarga}
      className={`inline-flex items-center justify-center gap-2 rounded-[0.625rem] px-[1.125rem] py-2.5 texto-destacado text-white degradado-marca hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-rojo aria-disabled:pointer-events-none aria-disabled:opacity-60 ${className}`}
    >
      Descargar para {TEXTO_SISTEMA[sistema]}
    </a>
  );
}

/** "Otras versiones: Linux (.deb) · Versión 1.0.0" */
function OtrasVersiones({ descarga, sistema }: { descarga?: DescargaAgente; sistema: SistemaOperativo }) {
  const otro: SistemaOperativo = sistema === "WINDOWS" ? "LINUX" : "WINDOWS";
  if (!descarga) return null;
  return (
    <>
      <a href={descarga.instaladores[otro]} className="underline hover:text-neutro-texto">
        {TEXTO_SISTEMA[otro]} ({otro === "LINUX" ? ".deb" : ".msi"})
      </a>
      {` · Versión ${descarga.version}`}
    </>
  );
}

/** El sistema del navegador solo se conoce en el cliente: hasta montar, Windows. */
function useSistema(): SistemaOperativo {
  return useSyncExternalStore(sinSuscripcion, sistemaDelNavegador, () => "WINDOWS");
}
const sinSuscripcion = () => () => {};

/** N15: el negocio aún no tiene ningún ordenador vinculado. */
function SinOrdenadores({ descarga, esDueno, onVincular }: { descarga?: DescargaAgente; esDueno: boolean; onVincular: () => void }) {
  const sistema = useSistema();
  const pasos = [
    ["Descarga e instala", "DeliFast Print en el ordenador del local (Windows o Linux)."],
    ["Vincula el ordenador", "Escribe aquí el código que te muestra el programa."],
    ["Elige los tickets", "Decide qué ticket saca cada impresora: completo o de cocina."],
  ];
  return (
    <section aria-labelledby="titulo-sin-impresoras" className={`${tarjeta} flex-1 items-center justify-center gap-5 py-10 text-center md:py-14`}>
      <span aria-hidden className="flex size-[4.5rem] items-center justify-center rounded-full bg-marca-rojo-claro">
        <Icono nombre="imprimir-activo" className="size-8!" />
      </span>
      <h2 id="titulo-sin-impresoras" className="texto-titulo-l">Imprime los tickets automáticamente</h2>
      <p className="max-w-[34rem] texto-normal text-neutro-texto-secundario">
        Instala DeliFast Print en el ordenador del local que tiene conectadas las impresoras. Al aceptar un pedido, los tickets salen solos,
        aunque lo aceptes desde el móvil.
      </p>
      <ol className="grid w-full max-w-[40rem] gap-3 text-left sm:grid-cols-3">
        {pasos.map(([titulo, texto], i) => (
          <li key={titulo} className="flex flex-col gap-1.5 rounded-xl bg-neutro-fondo p-3.5">
            <span aria-hidden className="flex size-7 items-center justify-center rounded-full bg-marca-rojo texto-destacado text-white">{i + 1}</span>
            <span className="texto-destacado">{titulo}</span>
            <span className="texto-pequeno text-neutro-texto-secundario">{texto}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap justify-center gap-3">
        <BotonDescarga descarga={descarga} sistema={sistema} />
        <Boton tipo="secundario" disabled={!esDueno} title={esDueno ? undefined : SOLO_DUENO} onClick={onVincular}>Vincular ordenador</Boton>
      </div>
      <p className="texto-pequeno text-neutro-texto-secundario">
        También para <OtrasVersiones descarga={descarga} sistema={sistema} /> · Se inicia con el ordenador y avisa de las versiones nuevas
      </p>
      {config.demo && (
        <p className="max-w-[34rem] texto-pequeno text-neutro-texto-secundario">
          En la demostración no hace falta el programa: los tickets salen por el diálogo de impresión del navegador.
        </p>
      )}
    </section>
  );
}

/** Columna derecha de N17: descarga y "Si no sale el ticket". */
function AyudaDescarga({ descarga }: { descarga?: DescargaAgente }) {
  const sistema = useSistema();
  return (
    <aside aria-labelledby="titulo-delifast-print" className={`${tarjeta} gap-4 lg:w-[26.25rem] lg:shrink-0`}>
      <h2 id="titulo-delifast-print" className="texto-subtitulo">DeliFast Print</h2>
      <p className="texto-normal text-neutro-texto-secundario">
        Programa para el ordenador del local que tiene las impresoras. Se inicia con el ordenador. En Windows se actualiza solo; en
        Linux avisa de la versión nueva y se instala con su botón Actualizar.
      </p>
      <BotonDescarga descarga={descarga} sistema={sistema} className="w-full" />
      <p className="texto-pequeno text-neutro-texto-secundario">
        Otras versiones: <OtrasVersiones descarga={descarga} sistema={sistema} />
      </p>
      <div className="h-px bg-neutro-borde" />
      <h3 className="texto-destacado">Si no sale el ticket</h3>
      <ul className="flex list-disc flex-col gap-1 pl-5 texto-pequeno text-neutro-texto-secundario">
        <li>Comprueba que el ordenador del local está encendido.</li>
        <li>El ordenador debe aparecer como Conectado.</li>
        <li>Usa “Imprimir prueba” para revisar papel y conexión.</li>
        <li>Desde el detalle del pedido puedes reimprimir.</li>
      </ul>
      {config.demo && (
        <p className="rounded-xl bg-neutro-fondo px-3.5 py-3 texto-pequeno text-neutro-texto-secundario">
          Demostración: los tickets y las pruebas salen por el diálogo de impresión del navegador.
        </p>
      )}
    </aside>
  );
}

/** Primera versión de DeliFast Print para Linux con el botón Actualizar (las anteriores, a mano). */
const LINUX_CON_BOTON = [1, 0, 3];
const anterior = (version: string, a: number[]) => {
  const v = version.split(".").map(Number);
  for (let i = 0; i < a.length; i++) if ((v[i] ?? 0) !== a[i]) return (v[i] ?? 0) < a[i]!;
  return false;
};

/**
 * Aviso de versión nueva. En Windows se instala sola al reiniciar; en Linux hace falta la
 * contraseña de administrador: desde la 1.0.3 con el botón Actualizar del programa, y antes
 * descargando el .deb e instalándolo a mano.
 */
function AvisoActualizacion({ agente, descarga }: { agente: AgenteImpresion; descarga?: DescargaAgente }) {
  const estilo = "text-estado-aviso-texto";
  if (agente.sistemaOperativo === "WINDOWS") return <span className={estilo}> · hay una versión nueva, se instalará sola al reiniciar</span>;
  if (!anterior(agente.version, LINUX_CON_BOTON)) return <span className={estilo}> · hay una versión nueva: abre DeliFast Print y pulsa Actualizar</span>;
  return (
    <span className={estilo}>
      {" · hay una versión nueva: "}
      {descarga ? <a href={descarga.instaladores.LINUX} className="underline">descárgala (.deb)</a> : "descárgala"}
      {" e instálala a mano; desde ahí se actualizará con un botón"}
    </span>
  );
}

/** Reloj que avanza cada 5 s: el "hace 31 s" y el paso a "Sin conexión" se ven sin recargar. */
const TIC_MS = 5000;
const suscribirReloj = (aviso: () => void) => {
  const t = setInterval(aviso, TIC_MS);
  return () => clearInterval(t);
};
const leerReloj = () => Math.floor(Date.now() / TIC_MS) * TIC_MS;
function useAhora() {
  return useSyncExternalStore(suscribirReloj, leerReloj, () => 0);
}

/** Un ordenador de N17 con su estado (Conectado · hace 5 s) y sus impresoras. */
function TarjetaOrdenador({ agente, descarga, esDueno, onConfigurar, onProbar, onDesvincular }: {
  agente: AgenteImpresion;
  descarga?: DescargaAgente;
  esDueno: boolean;
  onConfigurar: (id: number) => void;
  onProbar: (impresora: Impresora) => void;
  onDesvincular: () => void;
}) {
  const ahora = useAhora();
  // Si la lista lleva un rato sin refrescarse, no nos fiamos del "conectado" que trajo.
  const conectado = agente.conectado && !!agente.ultimaConexion && ahora - new Date(agente.ultimaConexion).getTime() < SIN_CONEXION_MS;
  const recienVinculado = ahora - new Date(agente.vinculadoEn).getTime() < BUSCANDO_MS;
  return (
    <article aria-label={`Ordenador ${agente.nombre}`} className="flex flex-col gap-3 rounded-xl bg-neutro-fondo p-3 md:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="texto-destacado">{agente.nombre}</h3>
          <p className="texto-pequeno text-neutro-texto-secundario">
            {TEXTO_SISTEMA[agente.sistemaOperativo]} · DeliFast Print {agente.version}
            {agente.actualizado === false && <AvisoActualizacion agente={agente} descarga={descarga} />}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {conectado ? (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-estado-exito-fondo px-2.5 py-1 texto-etiqueta text-estado-exito-texto">
              <Icono nombre="check" className="size-3.5!" /> Conectado{agente.ultimaConexion && ` · ${haceCuanto(agente.ultimaConexion, ahora)}`}
            </span>
          ) : (
            <span className="inline-flex rounded-md bg-marca-rojo-claro px-2.5 py-1 texto-etiqueta text-estado-error">
              Sin conexión{agente.ultimaConexion && ` · ${haceCuanto(agente.ultimaConexion, ahora)}`}
            </span>
          )}
          {esDueno && (
            <button type="button" onClick={onDesvincular} className="cursor-pointer rounded px-1 texto-etiqueta text-neutro-texto-secundario underline hover:text-estado-error focus-visible:outline-2 focus-visible:outline-marca-rojo">
              Desvincular
            </button>
          )}
        </div>
      </div>
      {agente.impresoras.length === 0 && (
        <p className="rounded-xl border border-neutro-borde bg-white px-4 py-3 texto-pequeno text-neutro-texto-secundario">
          {!conectado
            ? "Cuando el ordenador se conecte, aparecerán aquí sus impresoras."
            : recienVinculado
              ? "Buscando impresoras en este ordenador…"
              : "No se ve ninguna impresora en este ordenador. Conéctala y enciéndela; aparecerá sola."}
        </p>
      )}
      {agente.impresoras.map((impresora) => (
        <FilaImpresora key={impresora.id} impresora={impresora} esDueno={esDueno} onConfigurar={() => onConfigurar(impresora.id)} onProbar={() => onProbar(impresora)} />
      ))}
    </article>
  );
}

function FilaImpresora({ impresora, esDueno, onConfigurar, onProbar }: { impresora: Impresora; esDueno: boolean; onConfigurar: () => void; onProbar: () => void }) {
  const lista = impresora.configurada && impresora.tipoTicket;
  const detalle = [origenImpresora(impresora), lista && `${impresora.anchoPapel} mm`, lista && `${impresora.copias} ${impresora.copias === 1 ? "copia" : "copias"}`]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-neutro-borde bg-white px-4 py-3.5">
      <Icono nombre="imprimir" className="hidden sm:block" />
      {/* Si no cabe junto a los botones, los botones bajan a otra línea. */}
      <div className="flex min-w-[15rem] flex-1 flex-col gap-1">
        <p className="texto-destacado">{impresora.nombre}</p>
        <p className="texto-pequeno text-neutro-texto-secundario">{lista ? detalle : `${detalle} · detectada por DeliFast Print`}</p>
        <div className="flex flex-wrap gap-1.5">
          {lista ? (
            <span className={`inline-flex rounded-md px-2 py-0.5 texto-etiqueta ${impresora.activa ? "bg-marca-rojo-claro text-marca-rojo" : "bg-neutro-gris text-neutro-texto-secundario"}`}>
              {TEXTO_TIPO_TICKET[impresora.tipoTicket!]}{!impresora.activa && " · desactivada"}
            </span>
          ) : (
            <span className="inline-flex rounded-md bg-estado-aviso-fondo px-2 py-0.5 texto-etiqueta text-estado-aviso-texto">Sin configurar: no imprime nada</span>
          )}
          {!impresora.detectada && (
            <span className="inline-flex rounded-md bg-neutro-gris px-2 py-0.5 texto-etiqueta text-neutro-texto-secundario">El ordenador ya no la ve</span>
          )}
          {impresora.ultimoError && (
            <span className="inline-flex rounded-md bg-marca-rojo-claro px-2 py-0.5 texto-etiqueta text-estado-error">Último error: {impresora.ultimoError}</span>
          )}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2.5">
        {lista ? (
          <>
            <Boton tipo="fantasma" disabled={!esDueno} title={esDueno ? undefined : SOLO_DUENO} onClick={onProbar}>Imprimir prueba</Boton>
            <Boton tipo="secundario" disabled={!esDueno} title={esDueno ? undefined : SOLO_DUENO} onClick={onConfigurar}>Editar</Boton>
          </>
        ) : (
          <Boton disabled={!esDueno} title={esDueno ? undefined : SOLO_DUENO} onClick={onConfigurar}>Configurar</Boton>
        )}
      </div>
    </div>
  );
}
