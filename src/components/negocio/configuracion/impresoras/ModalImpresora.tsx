"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { Chip } from "@/components/ui/Chip";
import { Icono } from "@/components/ui/Icono";
import { Modal } from "@/components/ui/Modal";
import { SelectorCantidad } from "@/components/ui/SelectorCantidad";
import { api, datos, erroresPorCampo } from "@/lib/api/client";
import type { AgenteImpresion, AnchoPapel, Impresora, TipoTicket, TrabajoPedido } from "@/lib/api/tipos";
import { config } from "@/lib/config";
import { useNegocio } from "@/components/negocio/NegocioContexto";
import { imprimirPruebaEnNavegador, origenImpresora } from "@/lib/impresion";
import { useConsulta } from "@/lib/useConsulta";

const TIPOS: { tipo: TipoTicket; titulo: string; texto: string }[] = [
  { tipo: "COCINA", titulo: "Ticket parcial", texto: "Solo los productos de las categorías elegidas, con la nota. Sin precios." },
  { tipo: "COMPLETO", titulo: "Ticket completo", texto: "Todo el pedido: cliente, dirección, productos, total y pago." },
];
const ANCHOS: AnchoPapel[] = [80, 58];
const MAX_COPIAS = 3;
const SONDEO_MS = 1500;

/**
 * N18 Configurar impresora: nombre, tipo de ticket (parcial o completo), categorías que salen en el
 * parcial (ninguna marcada = todas), ancho del papel y copias. "Imprimir prueba" usa lo que hay en
 * el formulario aunque no esté guardado y dice si salió. Guardar la deja activa (N17b).
 */
export function ModalImpresora({ impresora, agente, onCerrar, onGuardada }: {
  impresora?: Impresora;
  agente?: AgenteImpresion;
  onCerrar: () => void;
  onGuardada: (impresora: Impresora) => void;
}) {
  return (
    <Modal titulo="Configurar impresora" abierto={!!impresora} onCerrar={onCerrar}>
      {impresora && <Formulario key={impresora.id} impresora={impresora} agente={agente} onCerrar={onCerrar} onGuardada={onGuardada} />}
    </Modal>
  );
}

function Formulario({ impresora, agente, onCerrar, onGuardada }: {
  impresora: Impresora;
  agente?: AgenteImpresion;
  onCerrar: () => void;
  onGuardada: (impresora: Impresora) => void;
}) {
  const { negocio } = useNegocio();
  const { datos: carta } = useConsulta(() => datos(api.GET("/negocio/carta")), []);
  const [nombre, setNombre] = useState(impresora.configurada ? impresora.nombre : "");
  const [tipo, setTipo] = useState<TipoTicket>(impresora.tipoTicket ?? "COMPLETO");
  const [categorias, setCategorias] = useState<Set<number>>(new Set(impresora.categoriaIds));
  const [ancho, setAncho] = useState<AnchoPapel>(impresora.anchoPapel);
  const [copias, setCopias] = useState(impresora.copias);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const [prueba, setPrueba] = useState<TrabajoPedido>();

  // Sigue la prueba hasta que el programa diga si salió.
  const pruebaEnCurso = prueba && (prueba.estado === "PENDIENTE" || prueba.estado === "ENVIADO");
  useEffect(() => {
    if (!prueba || !pruebaEnCurso) return;
    const t = setTimeout(async () => {
      try {
        setPrueba(await datos(api.GET("/negocio/impresion/trabajos/{id}", { params: { path: { id: prueba.id } } })));
      } catch {
        /* se reintenta en la siguiente vuelta */
      }
    }, SONDEO_MS);
    return () => clearTimeout(t);
  }, [prueba, pruebaEnCurso]);

  const alternar = (id: number) =>
    setCategorias((c) => {
      const copia = new Set(c);
      if (!copia.delete(id)) copia.add(id);
      return copia;
    });

  async function probar() {
    setErrorGeneral(undefined);
    try {
      setPrueba(await datos(api.POST("/negocio/impresion/impresoras/{id}/prueba", { params: { path: { id: impresora.id } }, body: { tipoTicket: tipo, anchoPapel: ancho } })));
      if (config.demo) imprimirPruebaEnNavegador({ nombre: nombre.trim() || impresora.nombre, anchoPapel: ancho, tipoTicket: tipo }, negocio);
    } catch (e) {
      setErrorGeneral((e as Error).message);
    }
  }

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const nuevos: Record<string, string> = {};
    if (!nombre.trim()) nuevos.nombre = "Ponle un nombre, como “Impresora cocina”";
    setErrores(nuevos);
    setErrorGeneral(undefined);
    if (Object.keys(nuevos).length) return;
    setEnviando(true);
    try {
      onGuardada(await datos(api.PATCH("/negocio/impresion/impresoras/{id}", {
        params: { path: { id: impresora.id } },
        body: { nombre: nombre.trim(), tipoTicket: tipo, categoriaIds: tipo === "COCINA" ? [...categorias] : [], anchoPapel: ancho, copias, activa: true },
      })));
    } catch (e) {
      const porCampo = erroresPorCampo(e);
      if (porCampo) setErrores(porCampo);
      else setErrorGeneral((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={guardar} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-0.5 rounded-xl bg-neutro-fondo px-3.5 py-2.5">
        <span className="texto-etiqueta text-neutro-texto-secundario">Impresora detectada</span>
        <span className="texto-pequeno">
          {impresora.nombreSistema ?? impresora.nombre} · {impresora.conexion === "RED" ? origenImpresora(impresora) : "USB"}
          {agente && ` · en ${agente.nombre}`}
        </span>
      </div>

      <CampoTexto
        etiqueta="Nombre"
        name="nombre"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        placeholder={tipo === "COCINA" ? "Impresora cocina" : "Impresora principal"}
        maxLength={60}
        autoComplete="off"
        error={errores.nombre}
      />

      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2.5 texto-subtitulo">Tipo de ticket</legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {TIPOS.map((t) => {
            const elegido = tipo === t.tipo;
            return (
              <label
                key={t.tipo}
                className={`flex cursor-pointer gap-2.5 rounded-xl border px-3.5 py-3 has-focus-visible:outline-2 has-focus-visible:outline-marca-rojo ${
                  elegido ? "border-marca-rojo bg-marca-rojo-claro" : "border-neutro-borde bg-white hover:bg-neutro-fondo"
                }`}
              >
                <input type="radio" name="tipoTicket" value={t.tipo} checked={elegido} onChange={() => setTipo(t.tipo)} className="sr-only" />
                {/* eslint-disable-next-line @next/next/no-img-element -- icono SVG estático */}
                <img src={elegido ? "/iconos/radio-activo.svg" : "/iconos/radio.svg"} alt="" width={20} height={20} aria-hidden className="mt-0.5 block size-5 shrink-0" />
                <span className="flex flex-col gap-0.5">
                  <span className="texto-destacado">{t.titulo}</span>
                  <span className="texto-pequeno text-neutro-texto-secundario">{t.texto}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {tipo === "COCINA" && (
        <div className="flex flex-col gap-2.5">
          <h3 id="categorias-parcial" className="texto-subtitulo">Categorías que salen en el ticket parcial</h3>
          <div role="group" aria-labelledby="categorias-parcial" className="flex flex-wrap gap-2">
            {!carta && <p className="texto-pequeno text-neutro-texto-secundario">Cargando la carta…</p>}
            {carta?.map((c) => <Chip key={c.id} texto={c.nombre} seleccionado={categorias.has(c.id)} onClick={() => alternar(c.id)} />)}
          </div>
          <p className="texto-pequeno text-neutro-texto-secundario">
            {categorias.size === 0 ? "Sin ninguna marcada salen todas las categorías." : "Si un pedido no trae nada de estas categorías, esta impresora no saca ticket."}
          </p>
          {errores.categoriaIds && <p className="texto-etiqueta text-estado-error">{errores.categoriaIds}</p>}
        </div>
      )}

      <div className="flex flex-wrap gap-8">
        <div className="flex flex-col gap-2">
          <span id="ancho-papel" className="texto-etiqueta text-neutro-texto-secundario">Ancho del papel</span>
          <div role="group" aria-labelledby="ancho-papel" className="flex gap-2">
            {ANCHOS.map((a) => <Chip key={a} texto={`${a} mm`} seleccionado={ancho === a} onClick={() => setAncho(a)} />)}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className="texto-etiqueta text-neutro-texto-secundario">Copias</span>
          <SelectorCantidad cantidad={copias} onCambiar={(n) => setCopias(Math.min(MAX_COPIAS, Math.max(1, n)))} nombre="copias" maximo={MAX_COPIAS} />
        </div>
      </div>

      {errorGeneral && <p role="alert" className="texto-pequeno text-estado-error">{errorGeneral}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Boton tipo="secundario" className="gap-2" disabled={pruebaEnCurso} onClick={probar}>
            <Icono nombre="imprimir-activo" className="size-5!" />
            {pruebaEnCurso ? "Imprimiendo…" : "Imprimir prueba"}
          </Boton>
          {prueba && !pruebaEnCurso && (
            <p role="status" className={`texto-etiqueta ${prueba.estado === "IMPRESO" ? "text-estado-exito-texto" : "text-estado-error"}`}>
              {prueba.estado === "IMPRESO" ? "La prueba ha salido. ¿Se lee bien?" : `No ha salido: ${prueba.error ?? "error de la impresora"}`}
            </p>
          )}
        </div>
        <div className="flex gap-3">
          <Boton tipo="secundario" onClick={onCerrar}>Cancelar</Boton>
          <Boton type="submit" disabled={enviando}>{enviando ? "Guardando…" : "Guardar"}</Boton>
        </div>
      </div>
    </form>
  );
}
