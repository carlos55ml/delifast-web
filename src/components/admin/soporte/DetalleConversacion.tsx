"use client";

import { useEffect, useRef, useState } from "react";
import { Aviso } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { Icono } from "@/components/ui/Icono";
import { useUsuario } from "@/components/panel/UsuarioContexto";
import { api, datos, erroresPorCampo } from "@/lib/api/client";
import type { CarpetaSoporte, ConversacionDetalle, CorreoSoporte } from "@/lib/api/tipos";
import { fechaRelativa, iniciales } from "@/lib/formato";
import { useConsulta } from "@/lib/useConsulta";
import { CuerpoCorreo } from "./CuerpoCorreo";
import { CampoMensaje, contar, mensajeError, NOTA_PLANTILLA, nuevaClave, saludoPara, useFirma, VistaPrevia } from "./redaccion";

const tamano = (bytes?: number | null) => {
  if (bytes == null) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
};

/** Panel derecho de A10: cabecera con acciones, correos del hilo y respuesta. */
export function DetalleConversacion({ id, onVolver, onLeida, onMovida, onEnviada }: {
  id: string;
  onVolver: () => void;
  onLeida: (leida: boolean) => void;
  onMovida: (destino: CarpetaSoporte) => void;
  onEnviada: () => void;
}) {
  const { datos: conversacion, error, recargar, fijar } = useConsulta(
    () => datos(api.GET("/admin/soporte/conversaciones/{id}", { params: { path: { id } } })),
    [id],
  );
  const [ocupado, setOcupado] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string>();
  const marcada = useRef(false);

  // Abrir una conversación sin leer la marca como leída (en Resend también).
  useEffect(() => {
    if (!conversacion || conversacion.leida || marcada.current) return;
    marcada.current = true;
    void cambiar({ leida: true }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo la primera vez que llega
  }, [conversacion]);

  async function cambiar(cambio: { leida?: boolean; carpeta?: CarpetaSoporte }, silencioso = false) {
    setOcupado(true);
    setErrorAccion(undefined);
    try {
      await datos(api.PATCH("/admin/soporte/conversaciones/{id}", { params: { path: { id } }, body: cambio }));
      if (cambio.leida !== undefined) {
        fijar((c) => ({ ...(c as ConversacionDetalle), leida: cambio.leida! }));
        onLeida(cambio.leida);
      }
      if (cambio.carpeta) onMovida(cambio.carpeta);
    } catch (e) {
      if (!silencioso) setErrorAccion(mensajeError(e));
    } finally {
      setOcupado(false);
    }
  }

  if (error && !conversacion) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 px-6 py-8 texto-normal text-estado-error">
        <p>{error.message}</p>
        <div className="flex gap-2">
          <Boton tipo="fantasma" onClick={recargar}>Reintentar</Boton>
          <Boton tipo="fantasma" onClick={onVolver} className="lg:hidden">Volver</Boton>
        </div>
      </div>
    );
  }
  if (!conversacion) return <p role="status" className="px-6 py-8 texto-normal text-neutro-texto-secundario">Cargando conversación…</p>;

  const otro = [...conversacion.correos].reverse().find((c) => c.recibido) ?? conversacion.correos.find((c) => !c.recibido);
  const nombreOtro = otro ? (otro.recibido ? otro.nombre : (otro.para[0] ?? otro.correo)) : "";
  const correoOtro = otro?.recibido ? otro.correo : (otro?.para[0] ?? "");
  const archivada = conversacion.carpeta === "ARCHIVADOS";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-start gap-3 border-b border-neutro-borde px-4 py-4 md:px-6">
        <button type="button" onClick={onVolver} aria-label="Volver a la lista"
          className="-ml-1 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[0.625rem] hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo lg:hidden">
          <Icono nombre="atras" />
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="texto-subtitulo break-words">{conversacion.asunto || "(Sin asunto)"}</h2>
          <p className="truncate texto-pequeno text-neutro-texto-secundario">
            {nombreOtro && nombreOtro !== correoOtro ? `${nombreOtro} <${correoOtro}>` : correoOtro} · {contar(conversacion.correos.length)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Boton tipo="secundario" disabled={ocupado} onClick={() => cambiar({ leida: !conversacion.leida })}>
            {conversacion.leida ? "Marcar como no leído" : "Marcar como leído"}
          </Boton>
          {conversacion.carpeta !== "ENVIADOS" && (
            <Boton tipo="secundario" disabled={ocupado} onClick={() => cambiar({ carpeta: archivada ? "BANDEJA" : "ARCHIVADOS" })}>
              {archivada ? "Mover a la bandeja" : "Archivar"}
            </Boton>
          )}
        </div>
      </div>

      {errorAccion && <Aviso tono="error" onCerrar={() => setErrorAccion(undefined)} className="mx-4 mt-3 md:mx-6">{errorAccion}</Aviso>}

      <Correos correos={conversacion.correos} />

      <Respuesta
        conversacionId={id}
        nombre={nombreOtro || correoOtro}
        onEnviada={() => { recargar(); onEnviada(); }}
      />
    </div>
  );
}

function Correos({ correos }: { correos: CorreoSoporte[] }) {
  const usuario = useUsuario();
  const final = useRef<HTMLDivElement>(null);
  // Como en Figma, se abre mostrando el último correo.
  // En llaves: en Chrome reciente scrollIntoView devuelve una promesa y useEffect la tomaría por la limpieza.
  useEffect(() => {
    final.current?.scrollIntoView({ block: "nearest" });
  }, [correos.length]);

  return (
    <div className="flex max-h-[60vh] min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-neutro-fondo px-4 py-4 md:px-6 lg:max-h-none">
      {correos.map((c) => (
        <article key={c.id} className={`flex flex-col gap-3 rounded-xl border border-neutro-borde bg-white px-5 py-4 ${c.recibido ? "" : "border-l-[3px] border-l-marca-rojo"}`}>
          <header className="flex items-start gap-3">
            <span className={`flex size-8 shrink-0 items-center justify-center rounded-full texto-etiqueta ${c.recibido ? "bg-marca-rojo-claro text-marca-rojo" : "bg-marca-rojo text-white"}`} aria-hidden>
              {iniciales(c.recibido ? c.nombre : (usuario?.nombre ?? "Soporte"))}
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="truncate texto-destacado">{c.recibido ? c.nombre : `${usuario?.nombre ?? "Soporte"} (tú)`}</p>
              <p className="truncate texto-etiqueta font-normal text-neutro-texto-secundario">
                {c.recibido ? c.correo : `Desde ${c.correo} · Para ${c.para.join(", ")}`}
                {c.cc.length > 0 && ` · Cc ${c.cc.join(", ")}`}
              </p>
            </div>
            <time dateTime={c.fecha} className="shrink-0 texto-etiqueta font-normal text-neutro-texto-secundario">{fechaRelativa(c.fecha)}</time>
          </header>
          <CuerpoCorreo html={c.html} texto={c.texto} />
          {c.adjuntos.length > 0 && (
            <div className="flex flex-col gap-2">
              <ul className="flex flex-wrap gap-2">
                {c.adjuntos.map((a, i) => (
                  <li key={i} className="flex items-center gap-2 rounded-[0.625rem] border border-neutro-borde px-3 py-2 texto-pequeno">
                    <Icono nombre="adjunto" className="size-4" />
                    <span className="max-w-[14rem] truncate">{a.nombre}</span>
                    {a.tamano != null && <span className="text-neutro-texto-secundario">{tamano(a.tamano)}</span>}
                  </li>
                ))}
              </ul>
              <p className="texto-etiqueta font-normal text-neutro-texto-secundario">Los adjuntos se ven en el panel de Resend en esta versión.</p>
            </div>
          )}
        </article>
      ))}
      <div ref={final} />
    </div>
  );
}

function Respuesta({ conversacionId, nombre, onEnviada }: { conversacionId: string; nombre: string; onEnviada: () => void }) {
  const [firma, guardarFirma] = useFirma();
  const [saludo, setSaludo] = useState(() => saludoPara(nombre));
  const [mensaje, setMensaje] = useState("");
  const [previa, setPrevia] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string>();
  const [errores, setErrores] = useState<Record<string, string>>({});
  // Se crea al enviar (no al pintar: el prerender no puede usar crypto) y se reutiliza si hay que reintentar.
  const clave = useRef<string>(undefined);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!mensaje.trim()) return setErrores({ mensaje: "Escribe la respuesta" });
    setEnviando(true);
    setError(undefined);
    setErrores({});
    try {
      await datos(api.POST("/admin/soporte/conversaciones/{id}/respuestas", {
        params: { path: { id: conversacionId }, header: { "Idempotency-Key": (clave.current ??= nuevaClave()) } },
        body: { saludo: saludo.trim() || null, mensaje, firma: firma.trim() },
      }));
      setMensaje("");
      setPrevia(false);
      clave.current = undefined;
      onEnviada();
    } catch (err) {
      const porCampo = erroresPorCampo(err);
      if (porCampo) setErrores(porCampo);
      else setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3 border-t border-neutro-borde px-4 py-4 md:px-6">
      <h3 className="texto-destacado">Responder a {nombre}</h3>
      {error && <Aviso tono="error" onCerrar={() => setError(undefined)}>{error}</Aviso>}
      <div className="flex flex-col gap-3 sm:flex-row">
        <CampoTexto etiqueta="Saludo" value={saludo} onChange={(e) => setSaludo(e.target.value)} maxLength={200} error={errores.saludo} />
        <CampoTexto etiqueta="Firma" value={firma} onChange={(e) => guardarFirma(e.target.value)} maxLength={100} required error={errores.firma} />
      </div>
      {previa ? (
        <VistaPrevia saludo={saludo} mensaje={mensaje} firma={firma} />
      ) : (
        <CampoMensaje rows={3} value={mensaje} onChange={(e) => setMensaje(e.target.value)} placeholder="Escribe tu respuesta…" aria-invalid={errores.mensaje ? true : undefined} />
      )}
      {errores.mensaje && <p className="texto-etiqueta text-estado-error">{errores.mensaje}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 texto-etiqueta font-normal text-neutro-texto-secundario">{NOTA_PLANTILLA}</p>
        <Boton tipo="fantasma" onClick={() => setPrevia((p) => !p)}>{previa ? "Editar" : "Vista previa"}</Boton>
        <Boton type="submit" disabled={enviando}>
          <Icono nombre="enviar" className="mr-2 size-4 brightness-0 invert" />
          {enviando ? "Enviando…" : "Enviar respuesta"}
        </Boton>
      </div>
    </form>
  );
}
