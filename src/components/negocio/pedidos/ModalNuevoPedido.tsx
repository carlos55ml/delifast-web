"use client";

import { useState, type FormEvent } from "react";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { Chip } from "@/components/ui/Chip";
import { EtiquetaOrigen } from "@/components/ui/EtiquetaOrigen";
import { Icono } from "@/components/ui/Icono";
import { Modal } from "@/components/ui/Modal";
import { SelectorCantidad } from "@/components/ui/SelectorCantidad";
import { api, datos, erroresPorCampo } from "@/lib/api/client";
import type { MetodoPago, MiNegocio, PedidoNegocio, ProductoCarta } from "@/lib/api/tipos";
import { euros } from "@/lib/formato";
import { useConsulta } from "@/lib/useConsulta";
import { useNegocio } from "../NegocioContexto";

type Campo = "nombreCliente" | "telefono" | "calle" | "codigoPostal";
type Errores = Partial<Record<Campo | "lineas", string>>;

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
  const [cantidades, setCantidades] = useState<Map<number, number>>(new Map());
  const [nota, setNota] = useState("");
  const [pago, setPago] = useState<MetodoPago>("EFECTIVO");
  const [errores, setErrores] = useState<Errores>({});
  const [errorGeneral, setErrorGeneral] = useState<string>();
  const [enviando, setEnviando] = useState(false);

  const productos = (carta ?? []).flatMap((c) => c.productos);
  const elegidos = productos.filter((p) => cantidades.has(p.id));
  const subtotal = redondear(elegidos.reduce((s, p) => s + p.precio * cantidades.get(p.id)!, 0));
  const gastosEnvio = negocio?.gastosEnvio ?? 0;
  const faltaParaMinimo = negocio ? redondear(negocio.pedidoMinimo - subtotal) : 0;

  function cambiarCantidad(id: number, cantidad: number) {
    setCantidades((actual) => {
      const copia = new Map(actual);
      if (cantidad <= 0) copia.delete(id);
      else copia.set(id, cantidad);
      return copia;
    });
    setErrores((e) => ({ ...e, lineas: undefined }));
  }

  async function crear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const texto = (campo: string) => String(form.get(campo) ?? "").trim();
    const cuerpo = {
      nombreCliente: texto("nombreCliente"),
      telefono: texto("telefono"),
      calle: texto("calle"),
      codigoPostal: texto("codigoPostal"),
      metodoPago: pago,
      nota: nota.trim() || null,
      lineas: elegidos.map((p) => ({ productoId: p.id, cantidad: cantidades.get(p.id)! })),
    };

    const nuevos: Errores = {};
    if (!cuerpo.nombreCliente) nuevos.nombreCliente = "Escribe el nombre del cliente";
    if (!/^[0-9+ ]{9,20}$/.test(cuerpo.telefono)) nuevos.telefono = "Escribe un teléfono de al menos 9 cifras";
    if (!cuerpo.calle) nuevos.calle = "Escribe la calle y el número";
    if (!/^\d{5}$/.test(cuerpo.codigoPostal)) nuevos.codigoPostal = "5 dígitos";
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
      className="grid grid-cols-[minmax(0,1fr)_360px] gap-7">
      <div className="flex min-w-0 flex-col gap-4">
        <h3 className="texto-subtitulo">Datos del cliente</h3>
        <div className="flex gap-4">
          <CampoTexto etiqueta="Nombre del cliente" name="nombreCliente" placeholder="Laura Gómez" maxLength={100} autoComplete="off" error={errores.nombreCliente} />
          <CampoTexto etiqueta="Teléfono" name="telefono" type="tel" placeholder="611 222 333" maxLength={20} autoComplete="off" error={errores.telefono} />
        </div>
        <div className="flex gap-4">
          <CampoTexto etiqueta="Calle y número" name="calle" placeholder="C/ San Pedro 14, 1º A" maxLength={200} autoComplete="off" error={errores.calle} className="flex-[2]" />
          <CampoTexto etiqueta="Código postal" name="codigoPostal" inputMode="numeric" placeholder="41640" maxLength={5} autoComplete="off" error={errores.codigoPostal} />
          <CampoTexto etiqueta="Localidad" value={negocio?.localidad.nombre ?? ""} disabled readOnly />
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
            <ul className="flex max-h-[264px] flex-col overflow-y-auto">
              {visibles.flatMap((c) => c.productos).map((p) => (
                <FilaProducto key={p.id} producto={p} cantidad={cantidades.get(p.id) ?? 0} onCambiar={(n) => cambiarCantidad(p.id, n)} />
              ))}
            </ul>
          </>
        )}
        {errores.lineas && <p role="alert" className="texto-etiqueta text-estado-error">{errores.lineas}</p>}
      </div>

      <aside aria-labelledby="resumen-titulo" className="flex flex-col gap-3 rounded-2xl bg-neutro-fondo p-5">
        <h3 id="resumen-titulo" className="texto-subtitulo">Resumen del pedido</h3>
        {elegidos.length === 0 && <p className="texto-pequeno text-neutro-texto-secundario">Todavía no hay productos.</p>}
        {elegidos.map((p) => (
          <Fila key={p.id} izquierda={`${cantidades.get(p.id)}× ${p.nombre}`} derecha={euros(p.precio * cantidades.get(p.id)!)} />
        ))}

        <label className="flex flex-col gap-1.5">
          <span className="texto-etiqueta text-neutro-texto-secundario">Nota (opcional)</span>
          <input
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            maxLength={500}
            placeholder="Sin cebolla en un menú"
            className="h-[52px] w-full rounded-xl border border-neutro-borde bg-white px-4 texto-normal outline-none placeholder:text-neutro-texto-secundario focus:border-2 focus:border-marca-rojo focus:px-[15px]"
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
        {elegidos.length > 0 && faltaParaMinimo > 0 && (
          <p className="texto-pequeno text-estado-aviso-texto">Faltan {euros(faltaParaMinimo)} para el pedido mínimo ({euros(negocio!.pedidoMinimo)}).</p>
        )}
        {errorGeneral && <p role="alert" className="rounded-[10px] bg-marca-rojo-claro px-3 py-2 texto-pequeno text-estado-error">{errorGeneral}</p>}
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

function FilaProducto({ producto: p, cantidad, onCambiar }: { producto: ProductoCarta; cantidad: number; onCambiar: (n: number) => void }) {
  return (
    <li className="flex items-center justify-between gap-4 border-b border-neutro-borde py-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="truncate texto-destacado">{p.nombre}</p>
        {p.descripcion && <p className="truncate texto-pequeno text-neutro-texto-secundario">{p.descripcion}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-4">
        <p className="texto-destacado">{euros(p.precio)}</p>
        {!p.disponible ? (
          <span className="w-[80px] text-center texto-etiqueta text-neutro-texto-secundario">Agotado</span>
        ) : cantidad > 0 ? (
          <SelectorCantidad cantidad={cantidad} onCambiar={onCambiar} nombre={p.nombre} />
        ) : (
          <Boton tipo="secundario" onClick={() => onCambiar(1)} aria-label={`Añadir ${p.nombre}`}>Añadir</Boton>
        )}
      </div>
    </li>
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
      className={`flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-[10px] texto-destacado focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-rojo ${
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
