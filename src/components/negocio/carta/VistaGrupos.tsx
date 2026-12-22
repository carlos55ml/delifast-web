"use client";

import { useId, useState, type FormEvent } from "react";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { Icono } from "@/components/ui/Icono";
import { Modal } from "@/components/ui/Modal";
import { ModalConfirmar } from "@/components/ui/ModalConfirmar";
import { api, datos, erroresPorCampo } from "@/lib/api/client";
import type { DatosGrupoOpciones, GrupoOpcionesNegocio, IngredienteNegocio } from "@/lib/api/tipos";
import { euros, importeEditable, leerImporte, plural } from "@/lib/formato";
import { textoRegla } from "@/lib/opciones";
import { FormularioIngrediente } from "./VistaIngredientes";

const botonIcono = "cursor-pointer rounded-md p-0.5 hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo";

/** "Pollo · Cerdo · Ternera (+1,00 €)". */
const textoOpciones = (g: GrupoOpcionesNegocio) =>
  g.opciones.map((o) => (o.suplemento > 0 ? `${o.nombre} (+${euros(o.suplemento)})` : o.nombre)).join(" · ");

/**
 * N03d Carta › Grupos de opciones (v0.20.0): listas de las que el cliente elige (la carne del
 * bocadillo, la salsa de la burger…). Un grupo se reutiliza en varios productos.
 */
export function VistaGrupos({ grupos, ingredientes, onCambio, onIngredienteCreado, onRecargarCarta }: {
  grupos: GrupoOpcionesNegocio[] | undefined;
  ingredientes: IngredienteNegocio[];
  onCambio: (lista: GrupoOpcionesNegocio[]) => void;
  onIngredienteCreado: (i: IngredienteNegocio) => void;
  /** Al editar o borrar cambia lo que muestran los productos: se recarga la carta. */
  onRecargarCarta: () => void;
}) {
  const [form, setForm] = useState<{ grupo?: GrupoOpcionesNegocio }>();
  const [borrar, setBorrar] = useState<GrupoOpcionesNegocio>();
  const lista = grupos ?? [];
  const guardar = (g: GrupoOpcionesNegocio) =>
    onCambio(
      (lista.some((x) => x.id === g.id) ? lista.map((x) => (x.id === g.id ? g : x)) : [...lista, g])
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <h2 id="titulo-productos" className="texto-subtitulo">Grupos de opciones</h2>
        <Boton onClick={() => setForm({})}>+ Nuevo grupo</Boton>
      </div>
      {!grupos && <p className="texto-pequeno text-neutro-texto-secundario">Cargando…</p>}

      {/* Móvil: una ficha por grupo. */}
      <ul className="flex flex-col md:hidden">
        {lista.map((g) => (
          <li key={g.id} className="flex flex-col gap-1 border-b border-neutro-borde py-3 last:border-b-0">
            <div className="flex items-start justify-between gap-3">
              <span className="texto-destacado">{g.nombre}</span>
              <span className="texto-destacado whitespace-nowrap">{textoRegla(g, { conObligatorio: false })}</span>
            </div>
            <span className="texto-pequeno text-neutro-texto-secundario">{textoOpciones(g)}</span>
            <div className="flex items-center justify-between gap-3">
              <span className="texto-pequeno text-neutro-texto-secundario">{g.productos ? plural(g.productos, "producto") : "Sin usar"}</span>
              <Acciones grupo={g} onEditar={() => setForm({ grupo: g })} onBorrar={() => setBorrar(g)} />
            </div>
          </li>
        ))}
      </ul>
      <div className="overflow-x-auto">
        <table className="hidden w-full min-w-[38.75rem] border-collapse md:table">
          <thead>
            <tr className="border-b border-neutro-borde text-left texto-etiqueta text-neutro-texto-secundario">
              <th scope="col" className="py-2 pr-4 font-medium">Grupo y opciones</th>
              <th scope="col" className="w-[10rem] py-2 pr-4 font-medium">Cómo se elige</th>
              <th scope="col" className="w-[8rem] py-2 pr-4 font-medium">Se usa en</th>
              <th scope="col" className="w-[5rem] py-2"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {lista.map((g) => (
              <tr key={g.id} className="border-b border-neutro-borde">
                <td className="py-3 pr-4">
                  <div className="flex flex-col gap-0.5">
                    <span className="texto-destacado">{g.nombre}</span>
                    <span className="block max-w-[23rem] truncate texto-pequeno text-neutro-texto-secundario" title={textoOpciones(g)}>{textoOpciones(g)}</span>
                  </div>
                </td>
                <td className="py-3 pr-4 texto-destacado">{textoRegla(g, { conObligatorio: false })}</td>
                <td className="py-3 pr-4 texto-pequeno text-neutro-texto-secundario">{g.productos ? plural(g.productos, "producto") : "Sin usar"}</td>
                <td className="py-3"><Acciones grupo={g} onEditar={() => setForm({ grupo: g })} onBorrar={() => setBorrar(g)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {grupos?.length === 0 && (
          <p className="py-6 texto-normal text-neutro-texto-secundario">
            Aún no hay grupos. Crea uno, por ejemplo «Salsa» con Mayonesa, Barbacoa y Ketchup, y añádelo a tus productos.
          </p>
        )}
      </div>

      <FormularioGrupo
        abierto={!!form}
        grupo={form?.grupo}
        ingredientes={ingredientes}
        onIngredienteCreado={onIngredienteCreado}
        onCerrar={() => setForm(undefined)}
        onGuardado={(g) => {
          guardar(g);
          setForm(undefined);
          onRecargarCarta();
        }}
      />
      <ModalConfirmar
        titulo="Borrar grupo de opciones"
        abierto={!!borrar}
        onCerrar={() => setBorrar(undefined)}
        onConfirmar={async () => {
          const g = borrar!;
          await datos(api.DELETE("/negocio/grupos-opciones/{id}", { params: { path: { id: g.id } } }));
          onCambio(lista.filter((x) => x.id !== g.id));
          onRecargarCarta();
        }}
      >
        ¿Borrar «{borrar?.nombre}»? {borrar?.productos ? `Se quitará de ${plural(borrar.productos, "producto")}. ` : ""}
        Los pedidos ya hechos lo conservan.
      </ModalConfirmar>
    </>
  );
}

function Acciones({ grupo: g, onEditar, onBorrar }: { grupo: GrupoOpcionesNegocio; onEditar: () => void; onBorrar: () => void }) {
  return (
    <div className="flex justify-end gap-3">
      <button type="button" className={botonIcono} aria-label={`Editar ${g.nombre}`} onClick={onEditar}>
        <Icono nombre="editar" />
      </button>
      <button type="button" className={botonIcono} aria-label={`Borrar ${g.nombre}`} onClick={onBorrar}>
        <Icono nombre="papelera" />
      </button>
    </div>
  );
}

type Modo = "uno" | "uno-opcional" | "varias";
type Opcion = { ingredienteId: number; suplemento: string };
type Errores = Partial<Record<"nombre" | "opciones" | "minimo" | "maximo" | "gratis", string>>;

/** N20 Alta y edición de un grupo. También se abre desde el formulario de producto («Crear grupo nuevo»). */
export function FormularioGrupo({ abierto, grupo, ingredientes, onIngredienteCreado, onCerrar, onGuardado }: {
  abierto: boolean;
  grupo?: GrupoOpcionesNegocio;
  ingredientes: IngredienteNegocio[];
  onIngredienteCreado: (i: IngredienteNegocio) => void;
  onCerrar: () => void;
  onGuardado: (g: GrupoOpcionesNegocio) => void;
}) {
  return (
    <Modal titulo={grupo ? "Editar grupo de opciones" : "Nuevo grupo de opciones"} subtitulo="Carta · un grupo se puede usar en varios productos" abierto={abierto} onCerrar={onCerrar}>
      {abierto && (
        <ContenidoGrupo key={grupo?.id ?? "nuevo"} grupo={grupo} ingredientes={ingredientes} onIngredienteCreado={onIngredienteCreado} onCerrar={onCerrar} onGuardado={onGuardado} />
      )}
    </Modal>
  );
}

function modoInicial(g?: GrupoOpcionesNegocio): Modo {
  if (!g || (g.minimo === 1 && g.maximo === 1)) return "uno";
  return g.maximo === 1 && g.minimo === 0 ? "uno-opcional" : "varias";
}

function ContenidoGrupo({ grupo, ingredientes, onIngredienteCreado, onCerrar, onGuardado }: Omit<Parameters<typeof FormularioGrupo>[0], "abierto">) {
  const [opciones, setOpciones] = useState<Opcion[]>(() =>
    (grupo?.opciones ?? []).map((o) => ({ ingredienteId: o.ingredienteId, suplemento: o.suplemento ? importeEditable(o.suplemento) : "" })));
  const [modo, setModo] = useState<Modo>(() => modoInicial(grupo));
  const [crear, setCrear] = useState<string>();
  const [errores, setErrores] = useState<Errores>({});
  const [errorGeneral, setErrorGeneral] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const porId = new Map(ingredientes.map((i) => [i.id, i]));
  const nombreDe = (id: number) => porId.get(id)?.nombre ?? grupo?.opciones.find((o) => o.ingredienteId === id)?.nombre ?? "Ingrediente";

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    evento.stopPropagation(); // puede abrirse encima del formulario de producto
    const f = new FormData(evento.currentTarget);
    const numero = (campo: string, defecto: number) => {
      const t = String(f.get(campo) ?? "").trim();
      return t === "" ? defecto : Number(t);
    };
    const nombre = String(f.get("nombre") ?? "").trim();
    const [minimo, maximo, gratis] = modo === "uno" ? [1, 1, 0]
      : modo === "uno-opcional" ? [0, 1, 0]
      : [numero("minimo", 0), numero("maximo", opciones.length), numero("gratis", 0)];
    const suplementos = opciones.map((o) => (o.suplemento.trim() ? leerImporte(o.suplemento) : 0));

    const nuevos: Errores = {};
    if (!nombre) nuevos.nombre = "Escribe el nombre, por ejemplo «Salsa»";
    if (opciones.length === 0) nuevos.opciones = "Añade al menos una opción";
    else if (suplementos.some((s) => Number.isNaN(s) || s < 0 || s > 99.99)) nuevos.opciones = "Escribe los suplementos como 0,50 o déjalos vacíos";
    if (modo === "varias") {
      if (!Number.isInteger(maximo) || maximo < 1 || maximo > opciones.length) nuevos.maximo = `Entre 1 y ${Math.max(1, opciones.length)}`;
      if (!Number.isInteger(minimo) || minimo < 0 || minimo > maximo) nuevos.minimo = "Entre 0 y el máximo";
      if (!Number.isInteger(gratis) || gratis < 0 || gratis > maximo) nuevos.gratis = "Entre 0 y el máximo";
    }
    setErrores(nuevos);
    setErrorGeneral(undefined);
    if (Object.keys(nuevos).length) return;

    const body: DatosGrupoOpciones = {
      nombre, minimo, maximo, gratis,
      opciones: opciones.map((o, i) => ({ ingredienteId: o.ingredienteId, suplemento: suplementos[i] })),
    };
    setEnviando(true);
    try {
      onGuardado(
        grupo
          ? await datos(api.PUT("/negocio/grupos-opciones/{id}", { params: { path: { id: grupo.id } }, body }))
          : await datos(api.POST("/negocio/grupos-opciones", { body })),
      );
    } catch (e) {
      const porCampo = erroresPorCampo(e);
      if (porCampo) setErrores(porCampo);
      else setErrorGeneral((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  const varias = modo === "varias";
  const valorVarias = (campo: "minimo" | "maximo" | "gratis", defecto: number) =>
    grupo && modoInicial(grupo) === "varias" ? grupo[campo] : defecto;
  return (
    <>
      <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
        <CampoTexto etiqueta="Nombre (lo ve el cliente)" name="nombre" defaultValue={grupo?.nombre} placeholder="Carne" maxLength={60} error={errores.nombre} autoFocus />
        <div className="h-px w-full bg-neutro-borde" />

        <fieldset className="flex flex-col gap-2">
          <legend className="texto-subtitulo">Opciones</legend>
          <p className="texto-pequeno text-neutro-texto-secundario">
            Salen de tu catálogo de ingredientes. El suplemento es opcional y se suma al precio del producto.
          </p>
          {/* Chips de N20: nombre, suplemento editable ("+1,00 €") y ×; al final, «+ Añadir opción». */}
          <ul className="flex flex-wrap items-center gap-2">
            {opciones.map((o, indice) => (
              <li key={o.ingredienteId} className="flex items-center gap-1.5 rounded-full border border-neutro-borde bg-neutro-fondo py-1 pr-1 pl-3 texto-pequeno">
                {nombreDe(o.ingredienteId)}
                <label className="flex items-center text-neutro-texto-secundario">
                  +
                  <input
                    value={o.suplemento}
                    onChange={(e) => setOpciones((l) => l.map((x, i) => (i === indice ? { ...x, suplemento: e.target.value } : x)))}
                    inputMode="decimal"
                    placeholder="0,00"
                    aria-label={`Suplemento de ${nombreDe(o.ingredienteId)} en euros`}
                    className="w-11 rounded bg-transparent px-0.5 text-right texto-pequeno placeholder:text-neutro-texto-secundario/60 focus:bg-white focus:outline-1 focus:outline-marca-rojo"
                  />
                  €
                </label>
                <button
                  type="button"
                  aria-label={`Quitar ${nombreDe(o.ingredienteId)}`}
                  onClick={() => setOpciones((l) => l.filter((_, i) => i !== indice))}
                  className="flex size-6 cursor-pointer items-center justify-center rounded-full hover:bg-white focus-visible:outline-2 focus-visible:outline-marca-rojo"
                >
                  ×
                </button>
              </li>
            ))}
            <li>
              <BuscadorIngrediente
                catalogo={ingredientes.filter((i) => !opciones.some((o) => o.ingredienteId === i.id))}
                existe={(nombre) => ingredientes.some((i) => i.nombre.toLowerCase() === nombre)}
                onElegir={(i) => setOpciones((l) => [...l, { ingredienteId: i.id, suplemento: "" }])}
                onCrear={setCrear}
              />
            </li>
          </ul>
          {errores.opciones && <p role="alert" className="texto-pequeno text-estado-error">{errores.opciones}</p>}
        </fieldset>

        <fieldset className="flex flex-col gap-1">
          <legend className="texto-subtitulo">Cómo se elige</legend>
          <p className="pb-1 texto-pequeno text-neutro-texto-secundario">
            Lo normal es «Elige 1». Las otras dos son para salsas o ingredientes de los que se pueden coger varios.
          </p>
          <OpcionModo texto="Elige 1 · obligatorio" activo={modo === "uno"} onElegir={() => setModo("uno")} derecha="Predeterminado" />
          <OpcionModo texto="Elige 1 · opcional (puede no elegir)" activo={modo === "uno-opcional"} onElegir={() => setModo("uno-opcional")} />
          <OpcionModo texto="Elige varias" activo={varias} onElegir={() => setModo("varias")} />
          {/* Siempre visibles, como en Figma; solo se pueden tocar con «Elige varias». */}
          <div className="flex gap-3 pl-[2.125rem] sm:max-w-[26rem]">
            <CampoTexto etiqueta="Mínimo" name="minimo" inputMode="numeric" disabled={!varias} defaultValue={valorVarias("minimo", 0)} error={errores.minimo} />
            <CampoTexto etiqueta="Máximo" name="maximo" inputMode="numeric" disabled={!varias} defaultValue={valorVarias("maximo", 3)} error={errores.maximo} />
            <CampoTexto etiqueta="Gratis" name="gratis" inputMode="numeric" disabled={!varias} defaultValue={valorVarias("gratis", 1)} error={errores.gratis} />
          </div>
          <p className="pt-1 texto-pequeno text-neutro-texto-secundario">
            Con «Gratis 1», la más cara de las que elija no suma su precio y las demás sí.
          </p>
        </fieldset>

        {errorGeneral && <p role="alert" className="texto-pequeno text-estado-error">{errorGeneral}</p>}
        <div className="flex justify-end gap-3">
          <Boton tipo="secundario" className="w-40" onClick={onCerrar}>Cancelar</Boton>
          <Boton type="submit" className="w-[12.5rem]" disabled={enviando}>{enviando ? "Guardando…" : grupo ? "Guardar cambios" : "Crear grupo"}</Boton>
        </div>
      </form>
      {/* Fuera del <form>: el alta de un ingrediente tiene su propio formulario. */}
      <FormularioIngrediente
        abierto={crear !== undefined}
        nombreInicial={crear}
        onCerrar={() => setCrear(undefined)}
        onGuardado={(i) => {
          onIngredienteCreado(i);
          setOpciones((l) => [...l, { ingredienteId: i.id, suplemento: "" }]);
          setCrear(undefined);
        }}
      />
    </>
  );
}

/** Fila con círculo de «Cómo se elige» (componente «Opción única» de Figma). */
function OpcionModo({ texto, activo, onElegir, derecha }: { texto: string; activo: boolean; onElegir: () => void; derecha?: string }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 texto-normal">
      <input type="radio" name="modo" checked={activo} onChange={onElegir} className="size-5 accent-marca-rojo" />
      <span className="flex-1">{texto}</span>
      {derecha && <span className="texto-destacado">{derecha}</span>}
    </label>
  );
}

/** "Buscar o crear ingrediente…" para añadir opciones al grupo. */
function BuscadorIngrediente({ catalogo, existe, onElegir, onCrear }: {
  catalogo: IngredienteNegocio[];
  existe: (nombreEnMinusculas: string) => boolean;
  onElegir: (i: IngredienteNegocio) => void;
  onCrear: (nombre: string) => void;
}) {
  const id = useId();
  const [texto, setTexto] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const buscado = texto.trim().toLowerCase();
  const encontrados = catalogo.filter((i) => i.nombre.toLowerCase().includes(buscado));
  const elegir = (i: IngredienteNegocio) => {
    onElegir(i);
    setTexto("");
  };

  if (!buscando) {
    return (
      <button
        type="button"
        onClick={() => { setBuscando(true); setAbierto(true); }}
        className="cursor-pointer rounded-full border border-dashed border-marca-rojo px-3 py-1 texto-pequeno text-marca-rojo hover:bg-marca-rojo-claro focus-visible:outline-2 focus-visible:outline-marca-rojo"
      >
        + Añadir opción
      </button>
    );
  }

  return (
    <div
      className="relative w-64"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setAbierto(false);
          if (!texto) setBuscando(false);
        }
      }}
    >
      <input
        autoFocus
        type="text"
        value={texto}
        onChange={(e) => { setTexto(e.target.value); setAbierto(true); }}
        onFocus={() => setAbierto(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); setAbierto(false); setBuscando(false); setTexto(""); }
          if (e.key === "Enter") {
            e.preventDefault();
            const exacto = encontrados.find((i) => i.nombre.toLowerCase() === buscado);
            if (exacto) elegir(exacto);
          }
        }}
        placeholder="Buscar o crear ingrediente…"
        aria-label="Añadir opción"
        aria-controls={`${id}-lista`}
        aria-expanded={abierto}
        maxLength={60}
        className="h-9 w-full rounded-full border border-neutro-borde bg-white px-4 texto-normal focus:border-2 focus:border-marca-rojo focus:px-[0.9375rem] focus:outline-none"
      />
      {abierto && (encontrados.length > 0 || (buscado && !existe(buscado))) && (
        <ul id={`${id}-lista`} className="absolute top-full right-0 left-0 z-10 mt-1 max-h-56 overflow-y-auto rounded-[0.625rem] border border-neutro-borde bg-white py-1 shadow-tarjeta">
          {encontrados.slice(0, 30).map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => elegir(i)} className="w-full cursor-pointer px-4 py-2 text-left texto-normal hover:bg-neutro-fondo focus-visible:bg-neutro-fondo focus-visible:outline-none">
                {i.nombre}
              </button>
            </li>
          ))}
          {buscado && !existe(buscado) && (
            <li className="border-t border-neutro-borde">
              <button
                type="button"
                onClick={() => { onCrear(texto.trim()); setTexto(""); setAbierto(false); setBuscando(false); }}
                className="w-full cursor-pointer px-4 py-2 text-left texto-destacado text-marca-rojo hover:bg-neutro-fondo focus-visible:bg-neutro-fondo focus-visible:outline-none"
              >
                + Crear «{texto.trim()}»
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
