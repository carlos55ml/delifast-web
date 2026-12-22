"use client";

import { useState, type FormEvent } from "react";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { Icono } from "@/components/ui/Icono";
import { Interruptor } from "@/components/ui/Interruptor";
import { Modal } from "@/components/ui/Modal";
import { ModalConfirmar } from "@/components/ui/ModalConfirmar";
import { api, datos, erroresPorCampo } from "@/lib/api/client";
import type { DatosIngrediente, IngredienteNegocio } from "@/lib/api/tipos";
import { euros, importeEditable, leerImporte, plural } from "@/lib/formato";

const botonIcono = "cursor-pointer rounded-md p-0.5 hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo";

/** "De base en 4 · extra en 2" (columna "Usado en" de N03c). */
function usos(i: IngredienteNegocio): string {
  const partes = [];
  if (i.productosBase) partes.push(`de base en ${i.productosBase}`);
  if (i.productosExtra) partes.push(`extra en ${i.productosExtra}`);
  const texto = partes.join(" · ") || "sin usar";
  return texto[0].toUpperCase() + texto.slice(1);
}

/**
 * N03c Carta › Ingredientes y extras (v0.19.0): el catálogo común del negocio. Un ingrediente
 * sin precio solo se puede quitar; con precio, los productos lo pueden ofrecer como extra.
 * El interruptor lo agota como extra en todos los productos a la vez.
 */
export function VistaIngredientes({ ingredientes, onCambio, onRecargarCarta }: {
  ingredientes: IngredienteNegocio[] | undefined;
  onCambio: (lista: IngredienteNegocio[]) => void;
  /** Al borrar o renombrar cambia lo que muestran los productos: se recarga la carta. */
  onRecargarCarta: () => void;
}) {
  const [form, setForm] = useState<{ ingrediente?: IngredienteNegocio }>();
  const [borrar, setBorrar] = useState<IngredienteNegocio>();
  const [error, setError] = useState<string>();

  const lista = ingredientes ?? [];
  const guardar = (i: IngredienteNegocio) =>
    onCambio(
      (lista.some((x) => x.id === i.id) ? lista.map((x) => (x.id === i.id ? i : x)) : [...lista, i])
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    );

  async function cambiarDisponible(i: IngredienteNegocio, disponible: boolean) {
    setError(undefined);
    guardar({ ...i, disponible });
    try {
      guardar(await datos(api.PATCH("/negocio/ingredientes/{id}/disponible", { params: { path: { id: i.id } }, body: { disponible } })));
      onRecargarCarta();
    } catch (e) {
      guardar(i);
      setError(`No se ha podido cambiar ${i.nombre}: ${(e as Error).message}`);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
        <h2 id="titulo-productos" className="texto-subtitulo">Ingredientes y extras</h2>
        <Boton onClick={() => setForm({})}>+ Nuevo ingrediente</Boton>
      </div>
      <p className="pb-4 texto-pequeno text-neutro-texto-secundario">
        Comunes a toda la carta. Sin precio solo se pueden quitar; con precio, un producto puede ofrecerlos como extra.
      </p>
      {error && <p role="alert" className="pb-2 texto-pequeno text-estado-error">{error}</p>}
      {!ingredientes && <p className="texto-pequeno text-neutro-texto-secundario">Cargando…</p>}

      {/* Móvil: una ficha por ingrediente. */}
      <ul className="flex flex-col md:hidden">
        {lista.map((i) => (
          <li key={i.id} className="flex flex-col gap-2 border-b border-neutro-borde py-3 last:border-b-0">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="texto-destacado">{i.nombre}</span>
                <span className="texto-pequeno text-neutro-texto-secundario">{usos(i)}</span>
              </div>
              <span className="texto-destacado whitespace-nowrap">{i.precioExtra == null ? "—" : `+${euros(i.precioExtra)}`}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <InterruptorDisponible ingrediente={i} onChange={(v) => cambiarDisponible(i, v)} />
              <Acciones ingrediente={i} onEditar={() => setForm({ ingrediente: i })} onBorrar={() => setBorrar(i)} />
            </div>
          </li>
        ))}
      </ul>
      <div className="overflow-x-auto">
        <table className="hidden w-full min-w-[38.75rem] border-collapse md:table">
          <thead>
            <tr className="border-b border-neutro-borde text-left texto-etiqueta text-neutro-texto-secundario">
              <th scope="col" className="py-2 pr-4 font-medium">Ingrediente</th>
              <th scope="col" className="w-[9rem] py-2 pr-4 font-medium">Precio como extra</th>
              <th scope="col" className="w-[9.375rem] py-2 pr-4 font-medium">Disponible</th>
              <th scope="col" className="w-[12rem] py-2 pr-4 font-medium">Usado en</th>
              <th scope="col" className="w-[5rem] py-2"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {lista.map((i) => (
              <tr key={i.id} className="border-b border-neutro-borde">
                <td className="py-3 pr-4 texto-destacado">{i.nombre}</td>
                <td className="py-3 pr-4 texto-normal whitespace-nowrap">{i.precioExtra == null ? <span className="text-neutro-texto-secundario">—</span> : euros(i.precioExtra)}</td>
                <td className="py-3 pr-4"><InterruptorDisponible ingrediente={i} onChange={(v) => cambiarDisponible(i, v)} /></td>
                <td className="py-3 pr-4 texto-pequeno text-neutro-texto-secundario">{usos(i)}</td>
                <td className="py-3"><Acciones ingrediente={i} onEditar={() => setForm({ ingrediente: i })} onBorrar={() => setBorrar(i)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {ingredientes?.length === 0 && (
          <p className="py-6 texto-normal text-neutro-texto-secundario">
            Aún no hay ingredientes. Créalos aquí o desde el formulario de un producto.
          </p>
        )}
      </div>

      <FormularioIngrediente
        abierto={!!form}
        ingrediente={form?.ingrediente}
        onCerrar={() => setForm(undefined)}
        onGuardado={(i) => {
          guardar(i);
          setForm(undefined);
          onRecargarCarta();
        }}
      />
      <ModalConfirmar
        titulo="Borrar ingrediente"
        abierto={!!borrar}
        onCerrar={() => setBorrar(undefined)}
        onConfirmar={async () => {
          const i = borrar!;
          await datos(api.DELETE("/negocio/ingredientes/{id}", { params: { path: { id: i.id } } }));
          onCambio(lista.filter((x) => x.id !== i.id));
          onRecargarCarta();
        }}
      >
        ¿Borrar «{borrar?.nombre}»?{" "}
        {borrar && borrar.productosBase + borrar.productosExtra > 0
          ? `Se quitará de ${plural(borrar.productosBase + borrar.productosExtra, "producto")}. `
          : ""}
        Los pedidos ya hechos lo conservan.
      </ModalConfirmar>
    </>
  );
}

function InterruptorDisponible({ ingrediente: i, onChange }: { ingrediente: IngredienteNegocio; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-2">
      <Interruptor activado={i.disponible} onChange={onChange} etiqueta={i.disponible ? `Marcar ${i.nombre} como agotado` : `Marcar ${i.nombre} como disponible`} />
      <span className={`texto-pequeno ${i.disponible ? "text-neutro-texto-secundario" : "text-estado-error"}`}>{i.disponible ? "Sí" : "Agotado"}</span>
    </div>
  );
}

function Acciones({ ingrediente: i, onEditar, onBorrar }: { ingrediente: IngredienteNegocio; onEditar: () => void; onBorrar: () => void }) {
  return (
    <div className="flex justify-end gap-3">
      <button type="button" className={botonIcono} aria-label={`Editar ${i.nombre}`} onClick={onEditar}>
        <Icono nombre="editar" />
      </button>
      <button type="button" className={botonIcono} aria-label={`Borrar ${i.nombre}`} onClick={onBorrar}>
        <Icono nombre="papelera" />
      </button>
    </div>
  );
}

type Errores = Partial<Record<"nombre" | "precioExtra", string>>;

/** Alta y edición de un ingrediente del catálogo. También lo usa el buscador de N19 para "crear". */
export function FormularioIngrediente({ abierto, ingrediente, nombreInicial, onCerrar, onGuardado }: {
  abierto: boolean;
  ingrediente?: IngredienteNegocio;
  nombreInicial?: string;
  onCerrar: () => void;
  onGuardado: (i: IngredienteNegocio) => void;
}) {
  return (
    <Modal titulo={ingrediente ? "Editar ingrediente" : "Nuevo ingrediente"} abierto={abierto} onCerrar={onCerrar} tamano="compacto">
      {abierto && <ContenidoIngrediente key={ingrediente?.id ?? "nuevo"} ingrediente={ingrediente} nombreInicial={nombreInicial} onCerrar={onCerrar} onGuardado={onGuardado} />}
    </Modal>
  );
}

function ContenidoIngrediente({ ingrediente, nombreInicial, onCerrar, onGuardado }: Omit<Parameters<typeof FormularioIngrediente>[0], "abierto">) {
  const [errores, setErrores] = useState<Errores>({});
  const [errorGeneral, setErrorGeneral] = useState<string>();
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    evento.stopPropagation(); // puede abrirse encima del formulario de producto
    const f = new FormData(evento.currentTarget);
    const nombre = String(f.get("nombre") ?? "").trim();
    const textoPrecio = String(f.get("precioExtra") ?? "").trim();
    const precioExtra = textoPrecio ? leerImporte(textoPrecio) : null;
    const nuevos: Errores = {};
    if (!nombre) nuevos.nombre = "Escribe el nombre del ingrediente";
    if (precioExtra != null && (Number.isNaN(precioExtra) || precioExtra > 99.99)) nuevos.precioExtra = "Escribe un precio como 1,00 o déjalo vacío";
    setErrores(nuevos);
    setErrorGeneral(undefined);
    if (Object.keys(nuevos).length) return;

    const body: DatosIngrediente = { nombre, precioExtra, disponible: ingrediente?.disponible ?? true };
    setEnviando(true);
    try {
      onGuardado(
        ingrediente
          ? await datos(api.PUT("/negocio/ingredientes/{id}", { params: { path: { id: ingrediente.id } }, body }))
          : await datos(api.POST("/negocio/ingredientes", { body })),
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
    <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
      <CampoTexto etiqueta="Nombre" name="nombre" defaultValue={ingrediente?.nombre ?? nombreInicial} placeholder="Bacon" maxLength={60} error={errores.nombre} autoFocus />
      <CampoTexto
        etiqueta="Precio como extra (€, opcional)"
        name="precioExtra"
        inputMode="decimal"
        defaultValue={ingrediente?.precioExtra != null ? importeEditable(ingrediente.precioExtra) : ""}
        placeholder="1,00"
        error={errores.precioExtra}
      />
      <p className="texto-pequeno text-neutro-texto-secundario">
        Sin precio, el cliente solo puede quitarlo. Con precio (también 0,00), lo puedes ofrecer como extra.
      </p>
      {errorGeneral && <p role="alert" className="texto-pequeno text-estado-error">{errorGeneral}</p>}
      <div className="flex justify-end gap-3">
        <Boton tipo="fantasma" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" disabled={enviando}>{enviando ? "Guardando…" : ingrediente ? "Guardar cambios" : "Crear ingrediente"}</Boton>
      </div>
    </form>
  );
}
