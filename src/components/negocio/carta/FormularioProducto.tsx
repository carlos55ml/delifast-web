"use client";

import { useId, useState, type FormEvent } from "react";
import { Boton } from "@/components/ui/Boton";
import { CampoSelect, CampoTexto } from "@/components/ui/CampoTexto";
import { Interruptor } from "@/components/ui/Interruptor";
import { Modal } from "@/components/ui/Modal";
import { SelectorImagen } from "@/components/ui/SelectorImagen";
import { api, datos, erroresPorCampo, formulario } from "@/lib/api/client";
import type { CategoriaCarta, DatosProducto, GrupoOpcionesNegocio, IngredienteNegocio, ProductoCarta, TipoIngrediente } from "@/lib/api/tipos";
import { euros, importeEditable, leerImporte } from "@/lib/formato";
import { textoRegla } from "@/lib/opciones";
import { FormularioGrupo } from "./VistaGrupos";
import { FormularioIngrediente } from "./VistaIngredientes";
import { FotoProducto } from "./VistaCarta";

type Errores = Partial<Record<"nombre" | "precio" | "categoriaId" | "descripcion" | "foto" | "ingredientes" | "grupos", string>>;
type Elegido = { ingredienteId: number; tipo: TipoIngrediente };


/** Alta y edición de un producto con su foto (RF-17). */
export function FormularioProducto({ abierto, producto, categorias, categoriaInicial, ingredientes, onIngredienteCreado, grupos, onGrupoCreado, onCerrar, onGuardado }: {
  abierto: boolean;
  producto?: ProductoCarta;
  categorias: CategoriaCarta[];
  categoriaInicial?: number;
  /** Catálogo del negocio (v0.19.0). */
  ingredientes: IngredienteNegocio[];
  onIngredienteCreado: (i: IngredienteNegocio) => void;
  /** Grupos de opciones del negocio (v0.20.0). */
  grupos: GrupoOpcionesNegocio[];
  onGrupoCreado: (g: GrupoOpcionesNegocio) => void;
  onCerrar: () => void;
  onGuardado: (producto: ProductoCarta) => void;
}) {
  return (
    <Modal titulo={producto ? "Editar producto" : "Nuevo producto"} abierto={abierto} onCerrar={onCerrar}>
      {abierto && (
        <Contenido
          key={producto?.id ?? "nuevo"}
          producto={producto}
          categorias={categorias}
          categoriaInicial={categoriaInicial}
          ingredientes={ingredientes}
          onIngredienteCreado={onIngredienteCreado}
          grupos={grupos}
          onGrupoCreado={onGrupoCreado}
          onCerrar={onCerrar}
          onGuardado={onGuardado}
        />
      )}
    </Modal>
  );
}

function Contenido({ producto, categorias, categoriaInicial, ingredientes, onIngredienteCreado, grupos, onGrupoCreado, onCerrar, onGuardado }: Omit<Parameters<typeof FormularioProducto>[0], "abierto">) {
  const [disponible, setDisponible] = useState(producto?.disponible ?? true);
  // Primero los de base y después los extras, en el orden en que se eligen.
  const [elegidos, setElegidos] = useState<Elegido[]>(() => (producto?.ingredientes ?? []).map(({ ingredienteId, tipo }) => ({ ingredienteId, tipo })));
  const [crear, setCrear] = useState<{ nombre: string; tipo: TipoIngrediente }>();
  // Grupos de opciones del producto, en orden (v0.20.0).
  const [gruposElegidos, setGruposElegidos] = useState<number[]>(() => (producto?.grupos ?? []).map((g) => g.id));
  const [crearGrupo, setCrearGrupo] = useState(false);
  const [foto, setFoto] = useState<{ archivo?: File; quitar: boolean }>({ quitar: false });
  const [errores, setErrores] = useState<Errores>({});
  const [errorGeneral, setErrorGeneral] = useState<string>();
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const f = new FormData(evento.currentTarget);
    const texto = (campo: string) => String(f.get(campo) ?? "").trim();
    const datosProducto: DatosProducto = {
      categoriaId: Number(f.get("categoriaId")),
      nombre: texto("nombre"),
      descripcion: texto("descripcion") || null,
      precio: leerImporte(texto("precio")),
      disponible,
      quitarFoto: foto.quitar,
      ingredientes: [...elegidos.filter((e) => e.tipo === "BASE"), ...elegidos.filter((e) => e.tipo === "EXTRA")],
      grupos: gruposElegidos,
    };
    const nuevos: Errores = {};
    if (!datosProducto.nombre) nuevos.nombre = "Escribe el nombre del producto";
    if (Number.isNaN(datosProducto.precio) || datosProducto.precio > 999.99) nuevos.precio = "Escribe un precio como 6,50";
    if (!datosProducto.categoriaId) nuevos.categoriaId = "Elige la categoría";
    setErrores(nuevos);
    setErrorGeneral(undefined);
    if (Object.keys(nuevos).length) return;

    setEnviando(true);
    // openapi-typescript tipa los ficheros (format: binary) como string; viajan como Blob.
    const body = { datos: datosProducto, foto: foto.archivo as unknown as string };
    try {
      onGuardado(
        producto
          ? await datos(api.PUT("/negocio/productos/{id}", { params: { path: { id: producto.id } }, body, bodySerializer: formulario }))
          : await datos(api.POST("/negocio/productos", { body, bodySerializer: formulario })),
      );
    } catch (e) {
      const porCampo = erroresPorCampo(e);
      if (porCampo) setErrores(porCampo);
      else setErrorGeneral((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
    <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
      <SelectorImagen
        actual={producto?.fotoUrl}
        texto={producto?.fotoUrl ? "Cambiar foto" : "Añadir foto"}
        permitirQuitar
        onCambio={setFoto}
        error={errores.foto}
        vista={(url) => <FotoProducto producto={{ fotoUrl: url ?? null, nombre: producto?.nombre ?? "" }} tamano={72} />}
      />
      <div className="flex flex-col gap-4 sm:flex-row">
        <CampoTexto etiqueta="Nombre" name="nombre" defaultValue={producto?.nombre} placeholder="Hamburguesa clásica" maxLength={100} error={errores.nombre} autoFocus />
        <CampoTexto
          etiqueta="Precio (€)"
          name="precio"
          inputMode="decimal"
          defaultValue={producto ? importeEditable(producto.precio) : ""}
          placeholder="6,50"
          error={errores.precio}
          className="sm:max-w-[10rem]"
        />
      </div>
      <CampoTexto etiqueta="Descripción (opcional)" name="descripcion" defaultValue={producto?.descripcion ?? ""} placeholder="Ternera, queso, lechuga y tomate" maxLength={300} error={errores.descripcion} />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <CampoSelect etiqueta="Categoría" name="categoriaId" defaultValue={producto?.categoriaId ?? categoriaInicial ?? ""} error={errores.categoriaId}>
          <option value="" disabled>Elige una categoría</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>{c.nombre}</option>
          ))}
        </CampoSelect>
        <div className="flex h-[3.25rem] flex-1 items-center gap-2">
          <Interruptor activado={disponible} onChange={setDisponible} etiqueta="Disponible" />
          <span className={`texto-normal ${disponible ? "" : "text-estado-error"}`}>{disponible ? "Disponible" : "Agotado"}</span>
        </div>
      </div>

      <SelectorIngredientes
        titulo="Ingredientes de base"
        ayuda="Los lleva el producto. El cliente puede quitarlos gratis."
        tipo="BASE"
        elegidos={elegidos}
        catalogo={ingredientes}
        onCambio={setElegidos}
        onCrear={(nombre) => setCrear({ nombre, tipo: "BASE" })}
      />
      <SelectorGrupos
        elegidos={gruposElegidos}
        grupos={grupos}
        anteriores={producto?.grupos ?? []}
        onCambio={setGruposElegidos}
        onCrear={() => setCrearGrupo(true)}
      />
      {errores.grupos && <p role="alert" className="texto-pequeno text-estado-error">{errores.grupos}</p>}

      <SelectorIngredientes
        titulo="Extras"
        ayuda="Se añaden pagando su precio. Solo los ingredientes con precio pueden ser extra."
        tipo="EXTRA"
        elegidos={elegidos}
        catalogo={ingredientes}
        onCambio={setElegidos}
        onCrear={(nombre) => setCrear({ nombre, tipo: "EXTRA" })}
      />
      {errores.ingredientes && <p role="alert" className="texto-pequeno text-estado-error">{errores.ingredientes}</p>}

      {errorGeneral && <p role="alert" className="texto-pequeno text-estado-error">{errorGeneral}</p>}

      <div className="flex justify-end gap-3">
        <Boton tipo="fantasma" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" disabled={enviando}>{enviando ? "Guardando…" : producto ? "Guardar cambios" : "Añadir a la carta"}</Boton>
      </div>
    </form>
    {/* Fuera del <form>: el alta de un ingrediente tiene su propio formulario. */}
    <FormularioIngrediente
      abierto={!!crear}
      nombreInicial={crear?.nombre}
      onCerrar={() => setCrear(undefined)}
      onGuardado={(i) => {
        onIngredienteCreado(i);
        // Un extra necesita precio: si se creó sin él, queda en el catálogo pero no se añade.
        if (crear && (crear.tipo === "BASE" || i.precioExtra != null)) setElegidos((l) => [...l, { ingredienteId: i.id, tipo: crear.tipo }]);
        else setErrores((e) => ({ ...e, ingredientes: `${i.nombre} se ha creado sin precio: solo puede ir de base.` }));
        setCrear(undefined);
      }}
    />
    <FormularioGrupo
      abierto={crearGrupo}
      ingredientes={ingredientes}
      onIngredienteCreado={onIngredienteCreado}
      onCerrar={() => setCrearGrupo(false)}
      onGuardado={(g) => {
        onGrupoCreado(g);
        setGruposElegidos((l) => [...l, g.id]);
        setCrearGrupo(false);
      }}
    />
    </>
  );
}

/**
 * Chips de los ingredientes de un tipo con un buscador "Buscar o crear ingrediente…" (N19).
 * Un ingrediente solo puede estar una vez en el producto: los ya elegidos no se ofrecen.
 */
function SelectorIngredientes({ titulo, ayuda, tipo, elegidos, catalogo, onCambio, onCrear }: {
  titulo: string;
  ayuda: string;
  tipo: TipoIngrediente;
  elegidos: Elegido[];
  catalogo: IngredienteNegocio[];
  onCambio: (l: Elegido[]) => void;
  onCrear: (nombre: string) => void;
}) {
  const id = useId();
  const [texto, setTexto] = useState("");
  const [abierto, setAbierto] = useState(false);
  const porId = new Map(catalogo.map((i) => [i.id, i]));
  const deEsteTipo = elegidos.filter((e) => e.tipo === tipo);
  const buscado = texto.trim().toLowerCase();
  const opciones = catalogo.filter((i) => !elegidos.some((e) => e.ingredienteId === i.id) && i.nombre.toLowerCase().includes(buscado));
  const existe = catalogo.some((i) => i.nombre.toLowerCase() === buscado);

  const anadir = (i: IngredienteNegocio) => {
    onCambio([...elegidos, { ingredienteId: i.id, tipo }]);
    setTexto("");
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="texto-subtitulo">{titulo}</legend>
      <p className="texto-pequeno text-neutro-texto-secundario">{ayuda}</p>
      {deEsteTipo.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {deEsteTipo.map((e) => {
            const i = porId.get(e.ingredienteId);
            const nombre = i?.nombre ?? "Ingrediente";
            return (
              <li key={e.ingredienteId} className="flex items-center gap-1 rounded-full border border-neutro-borde bg-neutro-fondo py-1 pr-1 pl-3 texto-pequeno">
                {nombre}
                {tipo === "EXTRA" && i?.precioExtra != null && <span className="text-neutro-texto-secundario">+{euros(i.precioExtra)}</span>}
                <button
                  type="button"
                  aria-label={`Quitar ${nombre}`}
                  onClick={() => onCambio(elegidos.filter((x) => x.ingredienteId !== e.ingredienteId))}
                  className="flex size-6 cursor-pointer items-center justify-center rounded-full hover:bg-white focus-visible:outline-2 focus-visible:outline-marca-rojo"
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div
        className="relative"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setAbierto(false);
        }}
      >
        <input
          type="text"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAbierto(true);
          }}
          onFocus={() => setAbierto(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && abierto) {
              e.stopPropagation();
              e.preventDefault();
              setAbierto(false);
            }
            if (e.key === "Enter") {
              e.preventDefault(); // no enviar el formulario del producto
              const exacta = opciones.find((i) => i.nombre.toLowerCase() === buscado);
              if (exacta && (tipo === "BASE" || exacta.precioExtra != null)) anadir(exacta);
            }
          }}
          placeholder="Buscar o crear ingrediente…"
          aria-label={`Añadir a ${titulo.toLowerCase()}`}
          aria-controls={`${id}-lista`}
          aria-expanded={abierto}
          maxLength={60}
          className="h-11 w-full rounded-[0.625rem] border border-neutro-borde bg-white px-4 texto-normal focus:border-2 focus:border-marca-rojo focus:px-[0.9375rem] focus:outline-none"
        />
        {abierto && (opciones.length > 0 || (buscado && !existe)) && (
          <ul id={`${id}-lista`} className="absolute top-full right-0 left-0 z-10 mt-1 max-h-56 overflow-y-auto rounded-[0.625rem] border border-neutro-borde bg-white py-1 shadow-tarjeta">
            {opciones.slice(0, 30).map((i) => {
              const sinPrecio = tipo === "EXTRA" && i.precioExtra == null;
              return (
                <li key={i.id}>
                  <button
                    type="button"
                    disabled={sinPrecio}
                    onClick={() => anadir(i)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2 text-left texto-normal hover:bg-neutro-fondo focus-visible:bg-neutro-fondo focus-visible:outline-none disabled:cursor-not-allowed disabled:text-neutro-texto-secundario"
                  >
                    {i.nombre}
                    <span className="texto-pequeno text-neutro-texto-secundario">
                      {sinPrecio ? "sin precio" : i.precioExtra != null && tipo === "EXTRA" ? `+${euros(i.precioExtra)}` : ""}
                    </span>
                  </button>
                </li>
              );
            })}
            {buscado && !existe && (
              <li className="border-t border-neutro-borde">
                <button
                  type="button"
                  onClick={() => {
                    onCrear(texto.trim());
                    setTexto("");
                    setAbierto(false);
                  }}
                  className="w-full cursor-pointer px-3.5 py-2.5 text-left texto-pequeno text-marca-rojo hover:bg-neutro-fondo focus-visible:bg-neutro-fondo focus-visible:outline-none"
                >
                  + Crear «{texto.trim()}»
                </button>
              </li>
            )}
          </ul>
        )}
      </div>
    </fieldset>
  );
}

/**
 * N19c Grupos de opciones del producto: chips "Carne · Elige 1 · obligatorio" en el orden en que
 * se muestran al cliente y un desplegable "+ Añadir grupo" con «Crear grupo nuevo» al final.
 */
function SelectorGrupos({ elegidos, grupos, anteriores, onCambio, onCrear }: {
  elegidos: number[];
  grupos: GrupoOpcionesNegocio[];
  /** Los que ya tenía el producto, por si el listado de grupos aún no ha llegado. */
  anteriores: { id: number; nombre: string; minimo: number; maximo: number; gratis: number }[];
  onCambio: (l: number[]) => void;
  onCrear: () => void;
}) {
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const porId = new Map<number, (typeof anteriores)[number]>([...anteriores, ...grupos].map((g) => [g.id, g]));
  const libres = grupos.filter((g) => !elegidos.includes(g.id));

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="texto-subtitulo">Grupos de opciones</legend>
      <p className="texto-pequeno text-neutro-texto-secundario">
        El cliente tiene que elegir dentro de cada grupo. Se crean en Carta › Grupos de opciones y se reutilizan.
      </p>
      <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAbierto(false); }}>
        <ul className="flex flex-wrap items-center gap-2">
          {elegidos.map((gid) => {
            const g = porId.get(gid);
            const nombre = g?.nombre ?? "Grupo";
            return (
              <li key={gid} className="flex items-center gap-1 rounded-full border border-neutro-borde bg-neutro-fondo py-1 pr-1 pl-3 texto-pequeno">
                {nombre}
                {g && <span className="text-neutro-texto-secundario">{textoRegla(g)}</span>}
                <button
                  type="button"
                  aria-label={`Quitar ${nombre}`}
                  onClick={() => onCambio(elegidos.filter((x) => x !== gid))}
                  className="flex size-6 cursor-pointer items-center justify-center rounded-full hover:bg-white focus-visible:outline-2 focus-visible:outline-marca-rojo"
                >
                  ×
                </button>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setAbierto((a) => !a)}
              aria-expanded={abierto}
              aria-controls={`${id}-lista`}
              onKeyDown={(e) => {
                if (e.key === "Escape" && abierto) { e.stopPropagation(); e.preventDefault(); setAbierto(false); }
              }}
              className="cursor-pointer rounded-full border border-dashed border-marca-rojo px-3 py-1 texto-pequeno text-marca-rojo hover:bg-marca-rojo-claro focus-visible:outline-2 focus-visible:outline-marca-rojo"
            >
              + Añadir grupo
            </button>
          </li>
        </ul>
        {abierto && (
          <ul id={`${id}-lista`} className="absolute top-full left-0 z-10 mt-1 max-h-56 w-full max-w-[20rem] overflow-y-auto rounded-[0.625rem] border border-neutro-borde bg-white py-1 shadow-tarjeta">
            {libres.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  onClick={() => { onCambio([...elegidos, g.id]); setAbierto(false); }}
                  className="w-full cursor-pointer px-3.5 py-2.5 text-left texto-pequeno hover:bg-neutro-fondo focus-visible:bg-neutro-fondo focus-visible:outline-none"
                >
                  {g.nombre} · {textoRegla(g, { conObligatorio: false }).replace(" · ", ", ")}
                </button>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => { setAbierto(false); onCrear(); }}
                className="w-full cursor-pointer px-4 py-2 text-left texto-destacado text-marca-rojo hover:bg-neutro-fondo focus-visible:bg-neutro-fondo focus-visible:outline-none"
              >
                + Crear grupo nuevo
              </button>
            </li>
          </ul>
        )}
      </div>
    </fieldset>
  );
}
