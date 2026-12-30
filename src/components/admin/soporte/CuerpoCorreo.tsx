"use client";

import { useMemo, useRef, useState } from "react";
import { Icono } from "@/components/ui/Icono";

/*
 * Cuerpo de un correo recibido (A10, A10b). El HTML llega tal cual lo escribió el remitente, así
 * que nunca se mete en la página:
 * - va en un iframe con `sandbox` sin `allow-scripts` y con una CSP que solo deja estilos en línea
 *   e imágenes `data:` (ni scripts, ni formularios, ni fuentes o CSS remotos);
 * - lleva `allow-same-origin` solo para que la página pueda medir su alto: sin scripts dentro no
 *   hay nada que pueda usar ese origen;
 * - los enlaces se abren en otra pestaña (`<base target="_blank">` + allow-popups sin sandbox);
 * - las imágenes externas se quitan (el remitente sabría si y desde dónde se ha abierto) hasta
 *   pulsar "Mostrar imágenes", que relaja la CSP a `img-src https:` para ese correo.
 */

const CSP_BASE = "default-src 'none'; style-src 'unsafe-inline'; form-action 'none'";
const ESTILO = `<style>html,body{margin:0;padding:0;background:#fff;color:#1E1E1E;font:15px/22px Inter,system-ui,sans-serif;overflow-wrap:anywhere}img{max-width:100%;height:auto}.df-oculta{display:inline-block;border:1px dashed #E6E6E6;border-radius:8px;padding:12px 16px;color:#6B6B6B;font-size:13px}</style>`;

const esExterna = (url: string | null) => !!url && /^\s*(https?:)?\/\//i.test(url);

/** Prepara el documento del iframe. Devuelve también si había imágenes externas. */
function preparar(html: string, mostrarImagenes: boolean): { documento: string; externas: boolean } {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, iframe, object, embed, form, meta, link, base").forEach((n) => n.remove());
  let externas = false;
  doc.querySelectorAll("img").forEach((img) => {
    if (!esExterna(img.getAttribute("src"))) return;
    externas = true;
    if (mostrarImagenes) return;
    const marca = doc.createElement("span");
    marca.className = "df-oculta";
    marca.textContent = "Imagen externa oculta";
    img.replaceWith(marca);
  });
  // Fondos remotos en estilos (style="background:url(https://…)") también avisan al remitente.
  doc.querySelectorAll<HTMLElement>("[style*='url('], [background]").forEach((n) => {
    externas = true;
    if (mostrarImagenes) return;
    n.removeAttribute("background");
    n.style.removeProperty("background-image");
    n.style.removeProperty("background");
  });
  const csp = `${CSP_BASE}; img-src data: cid:${mostrarImagenes ? " https:" : ""}`;
  const cabeza = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank">${ESTILO}`;
  return { documento: `<!DOCTYPE html><html><head>${cabeza}</head><body>${doc.body.innerHTML}</body></html>`, externas };
}

export function CuerpoCorreo({ html, texto }: { html?: string | null; texto?: string | null }) {
  const [mostrarImagenes, setMostrarImagenes] = useState(false);
  const [alto, setAlto] = useState(80);
  const marco = useRef<HTMLIFrameElement>(null);
  const preparado = useMemo(() => (html ? preparar(html, mostrarImagenes) : undefined), [html, mostrarImagenes]);

  if (!preparado) {
    return <p className="whitespace-pre-wrap break-words texto-normal">{texto?.trim() || "(Sin contenido)"}</p>;
  }

  function medir() {
    const cuerpo = marco.current?.contentDocument?.documentElement;
    if (cuerpo) setAlto(Math.min(Math.max(cuerpo.scrollHeight, 40), 4000));
  }

  return (
    <div className="flex flex-col gap-3">
      {preparado.externas && !mostrarImagenes && (
        <div className="flex flex-wrap items-center gap-3 rounded-[0.625rem] bg-estado-aviso-fondo px-4 py-2.5 texto-pequeno text-estado-aviso-texto">
          <Icono nombre="imagen" className="size-5" />
          <p className="min-w-0 flex-1">Este correo tiene imágenes externas. Se han ocultado para que el remitente no sepa si lo has abierto ni desde dónde.</p>
          <button type="button" onClick={() => setMostrarImagenes(true)} className="cursor-pointer font-semibold underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-marca-rojo">
            Mostrar imágenes
          </button>
        </div>
      )}
      <iframe
        ref={marco}
        title="Contenido del correo"
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="no-referrer"
        srcDoc={preparado.documento}
        onLoad={medir}
        style={{ height: alto }}
        className="w-full border-0"
      />
    </div>
  );
}
