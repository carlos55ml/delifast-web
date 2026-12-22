"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { Icono } from "@/components/ui/Icono";
import { Modal } from "@/components/ui/Modal";
import { ErrorApi, api, datos, erroresPorCampo } from "@/lib/api/client";
import type { AgenteImpresion, VinculacionPendiente } from "@/lib/api/tipos";
import { CODIGO_VALIDO, TEXTO_SISTEMA, normalizarCodigo } from "@/lib/impresion";

/**
 * N16 Vincular ordenador: el código que enseña DeliFast Print (P01) y el nombre del ordenador.
 * Si se llega desde el botón "Vincular en la web" del programa, el código ya viene puesto. Al
 * escribir un código completo se comprueba y se propone el nombre del equipo.
 */
export function ModalVincular({ abierto, codigoInicial, onCerrar, onVinculado }: {
  abierto: boolean;
  codigoInicial?: string;
  onCerrar: () => void;
  onVinculado: (agente: AgenteImpresion) => void;
}) {
  return (
    <Modal titulo="Vincular ordenador" abierto={abierto} onCerrar={onCerrar} tamano="compacto">
      {/* key: cada apertura empieza limpia (o con el código del programa). */}
      {abierto && <Formulario key={codigoInicial ?? ""} codigoInicial={codigoInicial} onCerrar={onCerrar} onVinculado={onVinculado} />}
    </Modal>
  );
}

/** "PC-MOSTRADOR" → "PC Mostrador" como propuesta de nombre. */
function nombreLegible(equipo: string) {
  return equipo
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((p) => (p.length <= 3 ? p.toUpperCase() : p[0]!.toUpperCase() + p.slice(1).toLowerCase()))
    .join(" ");
}

function Formulario({ codigoInicial, onCerrar, onVinculado }: {
  codigoInicial?: string;
  onCerrar: () => void;
  onVinculado: (agente: AgenteImpresion) => void;
}) {
  const [codigo, setCodigo] = useState(normalizarCodigo(codigoInicial ?? ""));
  const [nombre, setNombre] = useState("");
  const [pendiente, setPendiente] = useState<VinculacionPendiente>();
  const [errores, setErrores] = useState<{ codigo?: string; nombre?: string }>({});
  const [errorGeneral, setErrorGeneral] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const completo = CODIGO_VALIDO.test(codigo);

  // Con el código completo, pregunta a la API de qué equipo es (y si sigue valiendo).
  useEffect(() => {
    if (!completo) return;
    let vigente = true;
    datos(api.GET("/negocio/impresion/vinculaciones/{codigo}", { params: { path: { codigo } } })).then(
      (p) => {
        if (!vigente) return;
        setPendiente(p);
        setErrores((e) => ({ ...e, codigo: undefined }));
        setNombre((n) => n || nombreLegible(p.nombreEquipo));
      },
      (e: Error) => {
        if (!vigente) return;
        setPendiente(undefined);
        setErrores((x) => ({
          ...x,
          codigo: e instanceof ErrorApi && e.status === 404 ? "Ese código no existe o ha caducado. Pide uno nuevo en DeliFast Print." : e.message,
        }));
      },
    );
    return () => {
      vigente = false;
    };
  }, [codigo, completo]);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const nuevos: typeof errores = {};
    if (!completo) nuevos.codigo = "Escribe el código de 8 caracteres que aparece en DeliFast Print";
    if (!nombre.trim()) nuevos.nombre = "Ponle un nombre para reconocerlo, como “PC Mostrador”";
    setErrores(nuevos);
    setErrorGeneral(undefined);
    if (Object.keys(nuevos).length) return;
    setEnviando(true);
    try {
      onVinculado(await datos(api.POST("/negocio/impresion/vinculaciones/{codigo}/confirmar", { params: { path: { codigo } }, body: { nombre: nombre.trim() } })));
    } catch (e) {
      const porCampo = erroresPorCampo(e);
      if (porCampo) setErrores(porCampo);
      else if (e instanceof ErrorApi && e.status === 404) setErrores({ codigo: "Ese código no existe o ha caducado. Pide uno nuevo en DeliFast Print." });
      else setErrorGeneral((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
      <p className="texto-normal text-neutro-texto-secundario">
        Si vienes desde DeliFast Print, el código ya está puesto: comprueba el nombre y pulsa Vincular. Si no, escribe el código que aparece en el
        programa.
      </p>
      <CampoTexto
        etiqueta="Código de vinculación"
        name="codigo"
        value={codigo}
        onChange={(e) => {
          setCodigo(normalizarCodigo(e.target.value));
          setPendiente(undefined);
          setErrores((x) => ({ ...x, codigo: undefined }));
        }}
        placeholder="ABCD-2345"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        error={errores.codigo}
      />
      {pendiente && (
        <p className="-mt-2 texto-etiqueta text-estado-exito-texto">
          Código válido: {pendiente.nombreEquipo} · {TEXTO_SISTEMA[pendiente.sistemaOperativo]}
        </p>
      )}
      <CampoTexto
        etiqueta="Nombre del ordenador"
        name="nombre"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        placeholder="PC Mostrador"
        maxLength={60}
        autoComplete="off"
        error={errores.nombre}
      />
      <p className="flex items-start gap-2.5 rounded-xl bg-neutro-fondo px-3.5 py-3 texto-pequeno text-neutro-texto-secundario">
        <Icono nombre="imprimir" className="size-5!" />
        ¿Aún no lo tienes? Descarga DeliFast Print para Windows o Linux desde Configuración › Impresoras.
      </p>
      {errorGeneral && <p role="alert" className="texto-pequeno text-estado-error">{errorGeneral}</p>}
      <div className="flex justify-end gap-3">
        <Boton tipo="secundario" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" disabled={enviando}>{enviando ? "Vinculando…" : "Vincular"}</Boton>
      </div>
    </form>
  );
}
