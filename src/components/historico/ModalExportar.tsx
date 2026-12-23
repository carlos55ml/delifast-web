"use client";

import { useState } from "react";
import { Boton } from "@/components/ui/Boton";
import { Modal } from "@/components/ui/Modal";
import { api } from "@/lib/api/client";
import { descargar } from "@/lib/api/descarga";
import type { FormatoExportacion, ModoExportacion, OrdenHistorico } from "@/lib/api/tipos";
import { plural } from "@/lib/formato";
import { nombreExportacion } from "@/lib/nombreExportacion";
import { type Ambito, type Filtros, SOLO_ACEPTADOS, parametros } from "./filtros";

/** Límite del backend: más pedidos devuelve 422 y hay que acotar los filtros. */
const MAXIMO = 10_000;

const FORMATOS: { valor: FormatoExportacion; titulo: string; descripcion: string }[] = [
  { valor: "CSV", titulo: "CSV (.csv)", descripcion: "Texto separado por punto y coma, UTF-8. Se abre en cualquier programa." },
  { valor: "XLSX", titulo: "Excel (.xlsx)", descripcion: "Hoja de cálculo con cabecera, formato de moneda y fila de totales." },
];

/**
 * N13 / A07 Exportar pedidos: exporta todos los pedidos que cumplen los filtros actuales (sin
 * paginar) a CSV o xlsx, con una fila por pedido o una por producto. El admin añade las columnas
 * Negocio y Localidad.
 */
export function ModalExportar({ abierto, onCerrar, ambito, filtros, orden, total, resumenFiltros, nombreNegocio }: {
  abierto: boolean;
  onCerrar: () => void;
  ambito: Ambito;
  filtros: Filtros;
  orden: OrdenHistorico;
  total: number;
  resumenFiltros: string;
  /** Negocio del panel o el filtrado en la administración, para el nombre del fichero. */
  nombreNegocio?: string;
}) {
  const [formato, setFormato] = useState<FormatoExportacion>("CSV");
  const [modo, setModo] = useState<ModoExportacion>("PEDIDO");
  const [descargando, setDescargando] = useState(false);
  const [error, setError] = useState<string>();
  const admin = ambito === "admin";
  const demasiados = total > MAXIMO;

  const columnasPedido = admin
    ? "Nº, negocio, localidad, fecha y hora, cliente, teléfono, dirección, origen, total, pago, repartidor y estado."
    : "Nº, fecha y hora, cliente, teléfono, dirección, origen, total, pago, repartidor y estado.";

  const cerrar = () => {
    setError(undefined);
    onCerrar();
  };

  const exportar = async () => {
    setDescargando(true);
    setError(undefined);
    const query = { ...parametros(filtros, ambito, orden), formato, modo };
    // De reserva: el backend manda el mismo nombre en Content-Disposition.
    const nombre = nombreExportacion({
      negocio: nombreNegocio ?? (admin ? undefined : "negocio"),
      estados: filtros.estado && filtros.estado !== SOLO_ACEPTADOS ? [filtros.estado] : [],
      soloAceptados: filtros.estado === SOLO_ACEPTADOS,
      origen: filtros.origen || undefined,
      desde: filtros.desde || undefined,
      hasta: filtros.hasta || undefined,
      porProducto: modo === "PRODUCTO",
      extension: formato === "CSV" ? "csv" : "xlsx",
    });
    try {
      await descargar(
        admin
          ? api.GET("/admin/pedidos/exportar", { params: { query }, parseAs: "blob" })
          : api.GET("/negocio/historico/exportar", { params: { query }, parseAs: "blob" }),
        nombre,
      );
      cerrar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDescargando(false);
    }
  };

  return (
    <Modal
      titulo="Exportar pedidos"
      subtitulo={`Se exportarán ${plural(total, "pedido", "pedidos")} que cumplen los filtros actuales${admin ? ", de todos los negocios elegidos" : " del histórico"}.`}
      abierto={abierto}
      onCerrar={cerrar}
    >
      <div className="flex flex-col gap-1 rounded-xl bg-neutro-fondo px-3.5 py-3">
        <p className="texto-etiqueta text-neutro-texto-secundario">Filtros aplicados</p>
        <p className="texto-pequeno">{resumenFiltros}</p>
      </div>

      <h3 id="formato-titulo" className="texto-subtitulo">Formato</h3>
      <div role="radiogroup" aria-labelledby="formato-titulo" className="flex gap-3">
        {FORMATOS.map((f) => (
          <Opcion key={f.valor} titulo={f.titulo} descripcion={f.descripcion} elegida={formato === f.valor} onElegir={() => setFormato(f.valor)} />
        ))}
      </div>

      <h3 id="contenido-titulo" className="texto-subtitulo">Contenido</h3>
      <div role="radiogroup" aria-labelledby="contenido-titulo" className="flex flex-col gap-2.5">
        <Opcion titulo="Una fila por pedido" descripcion={columnasPedido} elegida={modo === "PEDIDO"} onElegir={() => setModo("PEDIDO")} />
        <Opcion titulo="Una fila por producto" descripcion="Repite los datos del pedido en cada línea y añade producto, cantidad y precio."
          elegida={modo === "PRODUCTO"} onElegir={() => setModo("PRODUCTO")} />
      </div>

      {demasiados && (
        <p role="alert" className="texto-pequeno text-estado-error">
          Se pueden exportar como mucho {MAXIMO.toLocaleString("es-ES")} pedidos a la vez. Acota las fechas o los filtros.
        </p>
      )}
      {error && <p role="alert" className="texto-pequeno text-estado-error">{error}</p>}

      <div className="flex justify-end gap-3 pt-1">
        <Boton tipo="secundario" onClick={cerrar} disabled={descargando}>Cancelar</Boton>
        <Boton onClick={exportar} disabled={descargando || demasiados || total === 0}>
          {descargando ? "Preparando…" : `Descargar ${formato === "CSV" ? "CSV" : "Excel"}`}
        </Boton>
      </div>
    </Modal>
  );
}

function Opcion({ titulo, descripcion, elegida, onElegir }: { titulo: string; descripcion: string; elegida: boolean; onElegir: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={elegida}
      onClick={onElegir}
      className={`flex flex-1 cursor-pointer items-start gap-3 rounded-xl p-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-rojo ${
        elegida ? "border-[1.5px] border-marca-rojo bg-marca-rojo-claro" : "border border-neutro-borde bg-white hover:bg-neutro-fondo"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- icono SVG de Figma */}
      <img src={`/iconos/${elegida ? "radio-activo" : "radio"}.svg`} alt="" width={20} height={20} aria-hidden className="mt-0.5 size-5 shrink-0" />
      <span className="flex flex-col gap-0.5">
        <span className="texto-destacado">{titulo}</span>
        <span className="texto-pequeno text-neutro-texto-secundario">{descripcion}</span>
      </span>
    </button>
  );
}
