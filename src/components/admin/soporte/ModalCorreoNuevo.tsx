"use client";

import { useRef, useState } from "react";
import { Aviso } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { Modal } from "@/components/ui/Modal";
import { api, datos, erroresPorCampo } from "@/lib/api/client";
import { CampoMensaje, mensajeError, nuevaClave, useFirma, VistaPrevia } from "./redaccion";

/** A11 (y A11b con el límite de Resend): correo nuevo desde soporte@delifast.es. */
export function ModalCorreoNuevo({ abierto, onCerrar, onEnviado }: { abierto: boolean; onCerrar: () => void; onEnviado: (para: string) => void }) {
  const [firma, guardarFirma] = useFirma();
  const [para, setPara] = useState("");
  const [asunto, setAsunto] = useState("");
  const [saludo, setSaludo] = useState("Hola:");
  const [mensaje, setMensaje] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string>();
  const [errores, setErrores] = useState<Record<string, string>>({});
  // Se crea al enviar (no al pintar: el prerender no puede usar crypto) y se reutiliza si hay que reintentar.
  const clave = useRef<string>(undefined);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const faltan: Record<string, string> = {};
    if (!para.trim()) faltan.para = "Escribe a quién va";
    if (!asunto.trim()) faltan.asunto = "Escribe el asunto";
    if (!mensaje.trim()) faltan.mensaje = "Escribe el mensaje";
    if (Object.keys(faltan).length) return setErrores(faltan);
    setEnviando(true);
    setError(undefined);
    setErrores({});
    try {
      await datos(api.POST("/admin/soporte/correos", {
        params: { header: { "Idempotency-Key": (clave.current ??= nuevaClave()) } },
        body: { para: para.trim(), asunto: asunto.trim(), saludo: saludo.trim() || null, mensaje, firma: firma.trim() },
      }));
      const destino = para.trim();
      setPara(""); setAsunto(""); setSaludo("Hola:"); setMensaje(""); clave.current = undefined;
      onEnviado(destino);
    } catch (err) {
      const porCampo = erroresPorCampo(err);
      if (porCampo) setErrores(porCampo);
      else setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  // Al cerrar se conserva lo escrito: si se vuelve a abrir, sigue ahí.
  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo="Correo nuevo" subtitulo="Se envía desde soporte@delifast.es con la plantilla de DeliFast." tamano="ancho">
      <form onSubmit={enviar} className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <div className="flex min-w-0 flex-col gap-3">
          {error && <Aviso tono="error" onCerrar={() => setError(undefined)}>{error}</Aviso>}
          <CampoTexto etiqueta="Para" type="email" value={para} onChange={(e) => setPara(e.target.value)} maxLength={254} placeholder="nombre@correo.es" error={errores.para} />
          <CampoTexto etiqueta="Asunto" value={asunto} onChange={(e) => setAsunto(e.target.value)} maxLength={200} error={errores.asunto} />
          <div className="flex flex-col gap-3 sm:flex-row">
            <CampoTexto etiqueta="Saludo" value={saludo} onChange={(e) => setSaludo(e.target.value)} maxLength={200} error={errores.saludo} />
            <CampoTexto etiqueta="Firma" value={firma} onChange={(e) => guardarFirma(e.target.value)} maxLength={100} error={errores.firma} />
          </div>
          <CampoMensaje rows={7} value={mensaje} onChange={(e) => setMensaje(e.target.value)} placeholder="Escribe el correo… Deja una línea en blanco entre párrafos." />
          {errores.mensaje && <p className="texto-etiqueta text-estado-error">{errores.mensaje}</p>}
          <div className="flex justify-end gap-3 pt-1">
            <Boton tipo="fantasma" onClick={onCerrar}>Cancelar</Boton>
            <Boton type="submit" disabled={enviando}>{enviando ? "Enviando…" : "Enviar"}</Boton>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="texto-etiqueta text-neutro-texto-secundario">Vista previa</span>
          <VistaPrevia saludo={saludo} mensaje={mensaje} firma={firma} />
        </div>
      </form>
    </Modal>
  );
}
