"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { Chip } from "@/components/ui/Chip";
import { EtiquetaOrigen } from "@/components/ui/EtiquetaOrigen";
import { Icono } from "@/components/ui/Icono";
import { Modal } from "@/components/ui/Modal";
import { SelectorCantidad } from "@/components/ui/SelectorCantidad";
import { api, datos, erroresPorCampo } from "@/lib/api/client";
import type { MetodoPago, MiNegocio, PedidoNegocio, ProductoCarta } from "@/lib/api/tipos";
import { euros, textoCambios } from "@/lib/formato";
import { alternarOpcion, claveElecciones, grupoSinElegir, opcionesElegidas, opcionesParaPedido, precioOpciones, textoRegla, tieneObligatorios, type Elecciones } from "@/lib/opciones";
import { useConsulta } from "@/lib/useConsulta";
import { useNegocio } from "../NegocioContexto";

type Campo = "nombreCliente" | "telefono" | "calle";
type Errores = Partial<Record<Campo | "lineas", string>>;

/**
 * Una línea del pedido (v0.19.0): el mismo producto con cambios distintos son líneas distintas.
 * opciones (v0.20.0): lo elegido en cada grupo de opciones.
 */
type Linea = { productoId: number; cantidad: number; sin: number[]; extras: number[]; opciones: Elecciones };

const clave = (l: Pick<Linea, "productoId" | "sin" | "extras" | "opciones">) =>
  `${l.productoId}|${[...l.sin].sort((a, b) => a - b).join(",")}|${[...l.extras].sort((a, b) => a - b).join(",")}|${claveElecciones(l.opciones)}`;
const sinCambios = (l: Linea) => !l.sin.length && !l.extras.length && !claveElecciones(l.opciones);

/** Añade la línea sumándola a otra igual si ya existe. */
function juntar(lineas: Linea[], nueva: Linea): Linea[] {
  const k = clave(nueva);
  return lineas.some((l) => clave(l) === k)
    ? lineas.map((l) => (clave(l) === k ? { ...l, cantidad: l.cantidad + nueva.cantidad } : l))
    : [...lineas, nueva];
}

const base = (p: ProductoCarta) => (p.ingredientes ?? []).filter((i) => i.tipo === "BASE");
const extras = (p: ProductoCarta) => (p.ingredientes ?? []).filter((i) => i.tipo === "EXTRA");
const personalizable = (p: ProductoCarta) => (p.ingredientes ?? []).length > 0 || (p.grupos ?? []).length > 0;

/**
 * Precio de una unidad: el del producto más los extras y los suplementos de las opciones
 * elegidas (lo mismo que calcula el backend).
 */
function precioUnidad(p: ProductoCarta, l: Pick<Linea, "extras" | "opciones">): number {
  return redondear(
    p.precio
    + extras(p).filter((i) => l.extras.includes(i.ingredienteId)).reduce((s, i) => s + (i.precioExtra ?? 0), 0)
    + precioOpciones(p.grupos, l.opciones),
  );
}

/** Los cambios de una línea con el formato del resto de la web ("Carne: Pollo · Sin cebolla · + Bacon (1,00 €)"). */
function cambiosDe(p: ProductoCarta, l: Linea): string {
  return textoCambios([
    ...opcionesElegidas(p.grupos, l.opciones),
    ...base(p).filter((i) => l.sin.includes(i.ingredienteId)).map((i) => ({ tipo: "SIN" as const, nombre: i.nombre })),
    ...extras(p).filter((i) => l.extras.includes(i.ingredienteId)).map((i) => ({ tipo: "EXTRA" as const, nombre: i.nombre, precio: i.precioExtra })),
  ]);
}

/**
 * N09 Nuevo pedido (RF-32, CU-07): pedido por teléfono o en mostrador, sin cuenta de cliente.
 * Datos del cliente, productos de la carta con − / + y, a la derecha, el resumen con la nota, la
 * forma de pago y los totales. Lo ha validado quien lo crea, así que entra ya en Preparando.
 */
export function ModalNuevoPedido({ abierto, onCerrar, onCreado }: {
  abierto: boolean;
  onCerrar: () => void;
  onCreado: (pedido: PedidoNegocio) => void;
}) {
  return (
    <Modal
      titulo="Nuevo pedido"
      junto={<EtiquetaOrigen />}
      subtitulo="Pedido por teléfono o en mostrador, sin cuenta de cliente. Lo creas ya validado, así que entra directamente en Preparando."
      abierto={abierto}
      onCerrar={onCerrar}
      tamano="ancho"
    >
      {/* Solo montado mientras está abierto: cada pedido nuevo empieza vacío. */}
      {abierto && <Formulario onCerrar={onCerrar} onCreado={onCreado} />}
    </Modal>
  );
}

function Formulario({ onCerrar, onCreado }: { onCerrar: () => void; onCreado: (pedido: PedidoNegocio) => void }) {
  const { negocio } = useNegocio();
  const { datos: carta, error: errorCarta, recargar } = useConsulta(() => datos(api.GET("/negocio/carta")), []);
  const [categoria, setCategoria] = useState<number>();
  const [lineas, setLineas] = useState<Linea[]>([]);
  /** Panel "Personalizar" (N09b): producto y, al editar, la línea que se sustituye. */
  const [personalizando, setPersonalizando] = useState<{ productoId: number; indice?: number }>();
  const [nota, setNota] = useState("");
  const [pago, setPago] = useState<MetodoPago>("EFECTIVO");
  const [errores, setErrores] = useState<Errores>({});
  const [errorGeneral, setErrorGeneral] = useState<string>();
  const [enviando, setEnviando] = useState(false);

  const productos = new Map((carta ?? []).flatMap((c) => c.productos).map((p) => [p.id, p]));
  const subtotal = redondear(lineas.reduce((s, l) => {
    const p = productos.get(l.productoId);
    return p ? s + precioUnidad(p, l) * l.cantidad : s;
  }, 0));
  const gastosEnvio = negocio?.gastosEnvio ?? 0;
  const faltaParaMinimo = negocio ? redondear(negocio.pedidoMinimo - subtotal) : 0;

  /** − / + de la fila del producto: cambia la línea sin cambios de ese producto. */
  function cambiarCantidad(id: number, cantidad: number) {
    const k = clave({ productoId: id, sin: [], extras: [], opciones: {} });
    setLineas((actual) => {
      if (cantidad <= 0) return actual.filter((l) => clave(l) !== k);
      return actual.some((l) => clave(l) === k)
        ? actual.map((l) => (clave(l) === k ? { ...l, cantidad } : l))
        : [...actual, { productoId: id, cantidad, sin: [], extras: [], opciones: {} }];
    });
    setErrores((e) => ({ ...e, lineas: undefined }));
  }

  function guardarPersonalizada(nueva: Linea) {
    const indice = personalizando?.indice;
    setLineas((actual) => juntar(indice === undefined ? actual : actual.filter((_, i) => i !== indice), nueva));
    setPersonalizando(undefined);
    setErrores((e) => ({ ...e, lineas: undefined }));
  }

  const cantidadSinCambios = (id: number) => lineas.find((l) => l.productoId === id && sinCambios(l))?.cantidad ?? 0;
  const enPanel = personalizando && productos.get(personalizando.productoId);

  async function crear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const texto = (campo: string) => String(form.get(campo) ?? "").trim();
    const cuerpo = {
      nombreCliente: texto("nombreCliente"),
      telefono: texto("telefono"),
      calle: texto("calle"),
      metodoPago: pago,
      nota: nota.trim() || null,
      lineas: lineas.map((l) => ({
        productoId: l.productoId,
        cantidad: l.cantidad,
        ...(l.sin.length ? { sin: l.sin } : {}),
        ...(l.extras.length ? { extras: l.extras } : {}),
        ...(claveElecciones(l.opciones) ? { opciones: opcionesParaPedido(l.opciones) } : {}),
      })),
    };

    const nuevos: Errores = {};
    if (!cuerpo.nombreCliente) nuevos.nombreCliente = "Escribe el nombre del cliente";
    if (!/^[0-9+ ]{9,20}$/.test(cuerpo.telefono)) nuevos.telefono = "Escribe un teléfono de al menos 9 cifras";
    if (!cuerpo.calle) nuevos.calle = "Escribe la calle y el número";
    if (cuerpo.lineas.length === 0) nuevos.lineas = "Añade al menos un producto";
    setErrores(nuevos);
    setErrorGeneral(undefined);
    if (Object.keys(nuevos).length) return;

    setEnviando(true);
    try {
      onCreado(await datos(api.POST("/negocio/pedidos", { body: cuerpo })));
    } catch (error) {
      const porCampo = erroresPorCampo(error);
      if (porCampo) setErrores(porCampo);
      else setErrorGeneral((error as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  const visibles = (carta ?? []).filter((c) => categoria === undefined || c.id === categoria);

  return (
    <form
      onSubmit={crear}
      // Al corregir un campo desaparece su error.
      onInput={(e) => {
        const campo = (e.target as HTMLInputElement).name as Campo;
        if (errores[campo]) setErrores((actual) => ({ ...actual, [campo]: undefined }));
      }}
      noValidate
      className="grid gap-5 md:grid-cols-[minmax(0,1fr)_360px] md:gap-7">
      <div className="flex min-w-0 flex-col gap-4">
        <h3 className="texto-subtitulo">Datos del cliente</h3>
        <div className="flex flex-col gap-4 sm:flex-row">
          <CampoTexto etiqueta="Nombre del cliente" name="nombreCliente" placeholder="Laura Gómez" maxLength={100} autoComplete="off" error={errores.nombreCliente} />
          <CampoTexto etiqueta="Teléfono" name="telefono" type="tel" placeholder="611 222 333" maxLength={20} autoComplete="off" error={errores.telefono} />
        </div>
        <div className="flex flex-col gap-4 sm:flex-row">
          {/* El código postal y la localidad se asumen: el negocio solo reparte en su localidad. */}
          <CampoTexto etiqueta="Calle y número" name="calle" placeholder="C/ San Pedro 14, 1º A" maxLength={200} autoComplete="off" error={errores.calle} />
        </div>
        {negocio && <AvisoZona negocio={negocio} />}

        <div className="h-px w-full bg-neutro-borde" />

        <h3 className="texto-subtitulo">Productos</h3>
        {errorCarta && !carta ? (
          <p role="alert" className="texto-pequeno text-estado-error">
            No se ha podido cargar la carta. {errorCarta.message}{" "}
            <button type="button" onClick={recargar} className="cursor-pointer underline">Reintentar</button>
          </p>
        ) : !carta ? (
          <p className="texto-pequeno text-neutro-texto-secundario">Cargando la carta…</p>
        ) : (
          <>
            <div role="group" aria-label="Filtrar por categoría" className="flex flex-wrap gap-2">
              <Chip texto="Todos" seleccionado={categoria === undefined} onClick={() => setCategoria(undefined)} />
              {carta.map((c) => (
                <Chip key={c.id} texto={c.nombre} seleccionado={categoria === c.id} onClick={() => setCategoria(c.id)} />
              ))}
            </div>
            {/* N09d: el panel de personalizar flota encima de la lista de productos. */}
            <div className="relative">
            <ul className="flex max-h-[16.5rem] flex-col overflow-y-auto">
              {visibles.flatMap((c) => c.productos).map((p) => (
                <FilaProducto
                  key={p.id}
                  producto={p}
                  cantidad={cantidadSinCambios(p.id)}
                  onCambiar={(n) => cambiarCantidad(p.id, n)}
                  onPersonalizar={personalizable(p) ? () => setPersonalizando({ productoId: p.id }) : undefined}
                />
              ))}
            </ul>
            {enPanel && (
              <PanelPersonalizar
                key={`${enPanel.id}-${personalizando.indice ?? "nueva"}`}
                producto={enPanel}
                inicial={personalizando.indice === undefined ? undefined : lineas[personalizando.indice]}
                onAceptar={guardarPersonalizada}
                onCancelar={() => setPersonalizando(undefined)}
              />
            )}
            </div>
          </>
        )}
        {errores.lineas && <p role="alert" className="texto-etiqueta text-estado-error">{errores.lineas}</p>}
      </div>

      <aside aria-labelledby="resumen-titulo" className="flex flex-col gap-3 rounded-2xl bg-neutro-fondo p-4 md:p-5">
        <h3 id="resumen-titulo" className="texto-subtitulo">Resumen del pedido</h3>
        {lineas.length === 0 && <p className="texto-pequeno text-neutro-texto-secundario">Todavía no hay productos.</p>}
        {lineas.map((l, indice) => {
          const p = productos.get(l.productoId);
          if (!p) return null;
          const cambios = cambiosDe(p, l);
          return (
            <div key={clave(l)} className="flex flex-col gap-0.5">
              <Fila izquierda={`${l.cantidad}× ${p.nombre}`} derecha={euros(precioUnidad(p, l) * l.cantidad)} />
              {cambios && <p className="texto-pequeno text-neutro-texto-secundario">{cambios}</p>}
              <div className="flex gap-3 texto-pequeno">
                {personalizable(p) && (
                  <button type="button" onClick={() => setPersonalizando({ productoId: p.id, indice })} className="cursor-pointer text-marca-rojo underline-offset-2 hover:underline">
                    Editar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setLineas((actual) => actual.filter((_, i) => i !== indice));
                    setPersonalizando(undefined);
                  }}
                  className="cursor-pointer text-neutro-texto-secundario underline-offset-2 hover:underline"
                >
                  Quitar
                </button>
              </div>
            </div>
          );
        })}

        <label className="flex flex-col gap-1.5">
          <span className="texto-etiqueta text-neutro-texto-secundario">Nota (opcional)</span>
          <input
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            maxLength={500}
            placeholder="Ej.: llamar al timbre"
            className="h-[3.25rem] w-full rounded-xl border border-neutro-borde bg-white px-4 texto-normal outline-none placeholder:text-neutro-texto-secundario focus:border-2 focus:border-marca-rojo focus:px-[0.9375rem]"
          />
        </label>

        <h4 id="pago-titulo" className="texto-destacado">Forma de pago</h4>
        <div role="radiogroup" aria-labelledby="pago-titulo" className="flex gap-2.5">
          <OpcionPago metodo="EFECTIVO" texto="Efectivo" elegido={pago} onElegir={setPago} />
          <OpcionPago metodo="TARJETA" texto="Tarjeta" elegido={pago} onElegir={setPago} />
        </div>
        <p className="texto-pequeno text-neutro-texto-secundario">Se cobra al entregar, como en los pedidos de la app.</p>

        <div className="flex-1" />
        <div className="h-px w-full bg-neutro-borde" />
        <Fila izquierda="Subtotal" derecha={euros(subtotal)} />
        <Fila izquierda="Gastos de envío" derecha={euros(gastosEnvio)} />
        <Fila izquierda="Total" derecha={euros(redondear(subtotal + gastosEnvio))} destacada />
        {lineas.length > 0 && faltaParaMinimo > 0 && (
          <p className="texto-pequeno text-estado-aviso-texto">Faltan {euros(faltaParaMinimo)} para el pedido mínimo ({euros(negocio!.pedidoMinimo)}).</p>
        )}
        {errorGeneral && <p role="alert" className="rounded-[0.625rem] bg-marca-rojo-claro px-3 py-2 texto-pequeno text-estado-error">{errorGeneral}</p>}
        <Boton type="submit" disabled={enviando || !negocio?.abierto} className="w-full">{enviando ? "Creando…" : "Crear pedido"}</Boton>
        <Boton tipo="fantasma" className="w-full" onClick={onCerrar}>Cancelar</Boton>
      </aside>
    </form>
  );
}

/** Aviso de zona y horario: el negocio solo reparte en su localidad y debe estar abierto. */
function AvisoZona({ negocio }: { negocio: MiNegocio }) {
  const hoy = ((new Date().getDay() + 6) % 7) + 1;
  const franjas = negocio.horarios.filter((f) => f.dia === hoy).map((f) => `${f.apertura} – ${f.cierre}`).join(", ");
  const zona = `Solo se reparte en ${negocio.localidad.nombre}, la localidad del negocio.`;
  return negocio.abierto ? (
    <p className="flex items-center gap-2 texto-pequeno text-estado-exito-texto">
      <span aria-hidden className="size-2 rounded-full bg-current" />
      {zona} Abierto ahora{franjas && ` (${franjas})`}.
    </p>
  ) : (
    <p role="alert" className="flex items-center gap-2 texto-pequeno text-estado-error">
      <span aria-hidden className="size-2 rounded-full bg-current" />
      {zona} Ahora está cerrado: ábrelo desde la cabecera para crear el pedido.
    </p>
  );
}

function FilaProducto({ producto: p, cantidad, onCambiar, onPersonalizar }: {
  producto: ProductoCarta;
  /** Unidades sin cambios (las personalizadas van en su propia línea del resumen). */
  cantidad: number;
  onCambiar: (n: number) => void;
  onPersonalizar?: () => void;
}) {
  return (
    <li className="flex items-center justify-between gap-4 border-b border-neutro-borde py-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="truncate texto-destacado">{p.nombre}</p>
        {p.descripcion && <p className="truncate texto-pequeno text-neutro-texto-secundario">{p.descripcion}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-4">
        <p className="texto-destacado">{euros(p.precio)}</p>
        {p.disponible && onPersonalizar && (
          // Con un grupo obligatorio (elegir la carne, la salsa…) solo se añade desde el panel.
          <Boton tipo={tieneObligatorios(p.grupos) ? "secundario" : "fantasma"} onClick={onPersonalizar} aria-label={`Personalizar ${p.nombre}`}>Personalizar</Boton>
        )}
        {!p.disponible ? (
          <span className="w-[5rem] text-center texto-etiqueta text-neutro-texto-secundario">Agotado</span>
        ) : tieneObligatorios(p.grupos) ? null : cantidad > 0 ? (
          <SelectorCantidad cantidad={cantidad} onCambiar={onCambiar} nombre={p.nombre} />
        ) : (
          <Boton tipo="secundario" onClick={() => onCambiar(1)} aria-label={`Añadir ${p.nombre}`}>Añadir</Boton>
        )}
      </div>
    </li>
  );
}

/**
 * N09b/N09d Personalizar: arriba los grupos de opciones (v0.20.0; círculos si se elige una,
 * casillas si varias), luego las casillas de los ingredientes (marcados; desmarcar = quitar) y de los
 * extras (con su precio; agotados visibles pero sin poder marcarlos), cantidad y botón con
 * el importe. Se dibuja debajo de la lista de productos.
 */
function PanelPersonalizar({ producto: p, inicial, onAceptar, onCancelar }: {
  producto: ProductoCarta;
  inicial?: Linea;
  onAceptar: (l: Linea) => void;
  onCancelar: () => void;
}) {
  const [sin, setSin] = useState<number[]>(inicial?.sin ?? []);
  const [conExtras, setConExtras] = useState<number[]>(inicial?.extras ?? []);
  const [elecciones, setElecciones] = useState<Elecciones>(inicial?.opciones ?? {});
  const [cantidad, setCantidad] = useState(inicial?.cantidad ?? 1);
  const alternar = (lista: number[], id: number) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]);
  const importe = precioUnidad(p, { extras: conExtras, opciones: elecciones }) * cantidad;
  const falta = grupoSinElegir(p.grupos, elecciones);
  const panel = useRef<HTMLElement>(null);
  // Al abrirse flotando sobre la lista, el foco entra en el panel y se ve entero.
  useEffect(() => {
    panel.current?.focus();
    panel.current?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    <section
      ref={panel}
      tabIndex={-1}
      role="dialog"
      aria-labelledby="personalizar-titulo"
      onKeyDown={(e) => {
        // Escape cierra solo el panel, no la ventana del pedido.
        if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); onCancelar(); }
      }}
      className="absolute inset-x-0 -top-2 z-20 flex flex-col gap-3 rounded-2xl border-2 border-marca-rojo bg-white p-4 shadow-[0_12px_32px_rgba(0,0,0,0.18)] focus:outline-none"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h4 id="personalizar-titulo" className="texto-subtitulo">{p.nombre}</h4>
        <span className="texto-destacado">{euros(p.precio)}</span>
      </div>
      {(p.grupos ?? []).map((g) => {
        const uno = g.maximo === 1;
        const elegidas = elecciones[g.id] ?? [];
        return (
          <fieldset key={g.id} className="flex flex-col gap-1">
            <legend className="pb-1 texto-pequeno text-neutro-texto-secundario">
              <span className="uppercase">{g.nombre}</span>{" "}
              <span className={g.minimo > 0 ? "text-marca-rojo" : ""}>· {textoRegla(g).toLowerCase()}</span>
            </legend>
            {g.opciones.map((o) => {
              const marcada = elegidas.includes(o.ingredienteId);
              const lleno = !uno && !marcada && elegidas.length >= g.maximo;
              const bloqueada = !o.disponible || lleno;
              return (
                <label key={o.ingredienteId} className={`flex min-h-12 items-center gap-3 texto-normal ${bloqueada ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>
                  <input
                    type={uno ? "radio" : "checkbox"}
                    name={`grupo-${g.id}`}
                    disabled={bloqueada}
                    checked={marcada}
                    onChange={() => setElecciones((e) => alternarOpcion(g, e, o.ingredienteId))}
                    onClick={() => {
                      // Un círculo de un grupo opcional se puede desmarcar volviendo a pulsarlo.
                      if (uno && marcada && g.minimo === 0) setElecciones((e) => ({ ...e, [g.id]: [] }));
                    }}
                    className="size-5 accent-marca-rojo"
                  />
                  <span className="flex-1">{o.nombre}</span>
                  {!o.disponible
                    ? <span className="texto-pequeno text-neutro-texto-secundario">Agotado</span>
                    : o.suplemento > 0 && <span className="texto-destacado">+{euros(o.suplemento)}</span>}
                </label>
              );
            })}
          </fieldset>
        );
      })}
      {base(p).length > 0 && (
        <fieldset className="flex flex-col gap-1">
          <legend className="pb-1 texto-pequeno text-neutro-texto-secundario">INGREDIENTES · desmarca lo que no quieras</legend>
          {base(p).map((i) => {
            const quitado = sin.includes(i.ingredienteId);
            return (
              <label key={i.ingredienteId} className="flex min-h-12 cursor-pointer items-center gap-3 texto-normal">
                <input type="checkbox" checked={!quitado} onChange={() => setSin((l) => alternar(l, i.ingredienteId))} className="size-5 accent-marca-rojo" />
                <span className={quitado ? "text-neutro-texto-secundario line-through" : ""}>{i.nombre}</span>
              </label>
            );
          })}
        </fieldset>
      )}
      {extras(p).length > 0 && (
        <fieldset className="flex flex-col gap-1">
          <legend className="pb-1 texto-pequeno text-neutro-texto-secundario">EXTRAS</legend>
          {extras(p).map((i) => (
            <label key={i.ingredienteId} className={`flex min-h-12 items-center gap-3 texto-normal ${i.disponible ? "cursor-pointer" : "cursor-not-allowed opacity-50"}`}>
              <input
                type="checkbox"
                disabled={!i.disponible}
                checked={conExtras.includes(i.ingredienteId)}
                onChange={() => setConExtras((l) => alternar(l, i.ingredienteId))}
                className="size-5 accent-marca-rojo"
              />
              <span className="flex-1">{i.nombre}</span>
              {i.disponible
                ? <span className="texto-destacado">+{euros(i.precioExtra ?? 0)}</span>
                : <span className="texto-pequeno text-neutro-texto-secundario">Agotado</span>}
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SelectorCantidad cantidad={cantidad} onCambiar={(n) => setCantidad(Math.min(50, Math.max(1, n)))} nombre={p.nombre} />
        <div className="flex gap-2">
          <Boton tipo="fantasma" onClick={onCancelar}>Cancelar</Boton>
          <Boton
            disabled={!!falta}
            title={falta ? `Elige ${falta.nombre.toLowerCase()} para añadirlo` : undefined}
            onClick={() =>
              onAceptar({
                productoId: p.id,
                cantidad,
                // En el orden del producto, como los devuelve el backend.
                sin: base(p).map((i) => i.ingredienteId).filter((id) => sin.includes(id)),
                extras: extras(p).map((i) => i.ingredienteId).filter((id) => conExtras.includes(id)),
                opciones: Object.fromEntries((p.grupos ?? []).map((g) => [g.id, g.opciones.map((o) => o.ingredienteId).filter((id) => (elecciones[g.id] ?? []).includes(id))])),
              })
            }
          >
            {inicial ? "Guardar" : "Añadir"} · {euros(importe)}
          </Boton>
        </div>
      </div>
    </section>
  );
}

function OpcionPago({ metodo, texto, elegido, onElegir }: { metodo: MetodoPago; texto: string; elegido: MetodoPago; onElegir: (m: MetodoPago) => void }) {
  const activo = metodo === elegido;
  const icono = metodo === "EFECTIVO" ? "efectivo" : "tarjeta";
  return (
    <button
      type="button"
      role="radio"
      aria-checked={activo}
      onClick={() => onElegir(metodo)}
      className={`flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-[0.625rem] texto-destacado focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-rojo ${
        activo ? "border-2 border-marca-rojo bg-marca-rojo-claro text-marca-rojo" : "border border-neutro-borde bg-white"
      }`}
    >
      <Icono nombre={activo ? `${icono}-activo` : icono} />
      {texto}
    </button>
  );
}

function Fila({ izquierda, derecha, destacada }: { izquierda: string; derecha: string; destacada?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-4 ${destacada ? "texto-subtitulo" : "texto-normal"}`}>
      <span>{izquierda}</span>
      <span className="shrink-0">{derecha}</span>
    </div>
  );
}

const redondear = (n: number) => Math.round(n * 100) / 100;
