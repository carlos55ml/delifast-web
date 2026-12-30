"use client";

import { useState, type ReactNode } from "react";
import { useUsuario } from "@/components/panel/UsuarioContexto";
import { Boton } from "@/components/ui/Boton";
import { Icono } from "@/components/ui/Icono";
import { Interruptor } from "@/components/ui/Interruptor";
import { EstadoTabla, Tarjeta } from "@/components/ui/Tarjeta";
import { api, datos } from "@/lib/api/client";
import type { EmpleadoNegocio, RepartidorNegocio } from "@/lib/api/tipos";
import { useConsulta } from "@/lib/useConsulta";
import { CabeceraNegocio } from "../CabeceraNegocio";
import { FormularioMiembro, type TipoMiembro } from "./FormularioMiembro";
import { Aviso } from "@/components/ui/Aviso";
import { ModalConfirmar } from "@/components/ui/ModalConfirmar";

const celda = "py-3 pr-4";
const cabecera = "py-2 pr-4 text-left texto-etiqueta font-medium text-neutro-texto-secundario";

/**
 * N04 Equipo (RF-19): empleados y repartidores. Todo el negocio los edita y activa o
 * desactiva; solo el dueño crea y elimina cuentas (N04c, N19; lo vuelve a comprobar la API).
 */
export function VistaEquipo() {
  const usuario = useUsuario();
  const esDueno = !!usuario?.esDueno;
  const empleados = useConsulta(() => datos(api.GET("/negocio/empleados")), []);
  const repartidores = useConsulta(() => datos(api.GET("/negocio/repartidores")), []);
  const [formulario, setFormulario] = useState<{ tipo: TipoMiembro; miembro?: EmpleadoNegocio | RepartidorNegocio }>();
  const [errorActivo, setErrorActivo] = useState<string>();
  const [aEliminar, setAEliminar] = useState<{ tipo: TipoMiembro; miembro: EmpleadoNegocio | RepartidorNegocio }>();

  async function eliminar(tipo: TipoMiembro, id: string) {
    const ruta = { params: { path: { id } } };
    if (tipo === "empleado") {
      await datos(api.DELETE("/negocio/empleados/{id}", ruta));
      empleados.fijar((l = []) => l.filter((x) => x.id !== id));
    } else {
      await datos(api.DELETE("/negocio/repartidores/{id}", ruta));
      repartidores.fijar((l = []) => l.filter((x) => x.id !== id));
    }
  }

  /** Editar y, para el dueño, eliminar (nunca su propia fila). */
  const acciones = (tipo: TipoMiembro, m: EmpleadoNegocio | RepartidorNegocio, enReparto = false) => (
    <span className="inline-flex items-center gap-1">
      <BotonEditar nombre={m.nombre} onClick={() => setFormulario({ tipo, miembro: m })} />
      {esDueno && (
        <BotonEliminar nombre={m.nombre} onClick={() => setAEliminar({ tipo, miembro: m })}
          motivo={enReparto ? "Tiene un reparto en curso. Podrás eliminarlo cuando lo entregue" : undefined} />
      )}
    </span>
  );

  async function cambiarActivo(tipo: TipoMiembro, id: string, activo: boolean) {
    setErrorActivo(undefined);
    const ruta = { params: { path: { id } }, body: { activo } };
    try {
      if (tipo === "empleado") {
        const e = await datos(api.PATCH("/negocio/empleados/{id}/activo", ruta));
        empleados.fijar((l = []) => l.map((x) => (x.id === e.id ? e : x)));
      } else {
        const r = await datos(api.PATCH("/negocio/repartidores/{id}/activo", ruta));
        repartidores.fijar((l = []) => l.map((x) => (x.id === r.id ? r : x)));
      }
    } catch (e) {
      setErrorActivo((e as Error).message);
    }
  }

  const botonAlta = (tipo: TipoMiembro, texto: string) => (
    <Boton
      onClick={() => setFormulario({ tipo })}
      disabled={!esDueno}
      title={esDueno ? undefined : "Solo el dueño del negocio puede crear cuentas"}
    >
      {texto}
    </Boton>
  );

  return (
    <>
      <CabeceraNegocio titulo="Equipo" subtitulo="Solo el dueño puede crear cuentas de empleados y repartidores" />
      <main className="flex flex-col gap-6 px-4 py-5 md:px-8 md:py-7">
        {errorActivo && <Aviso tono="error" onCerrar={() => setErrorActivo(undefined)}>{errorActivo}</Aviso>}

        <Tarjeta titulo="Empleados" subtitulo="Tienen acceso a todo el panel" accion={botonAlta("empleado", "+ Añadir empleado")}>
          <Tabla columnas={["Nombre", "Email", "Rol", "Estado"]} anchos={["", "w-[17.5rem]", "w-[8.75rem]", "w-[8.75rem]"]} consulta={empleados}
            movil={empleados.datos?.map((e) => (
              <FichaMiembro
                key={e.id}
                nombre={e.nombre}
                detalle={`${e.esDueno ? "Dueño" : "Empleado"} · ${e.email}`}
                estado={e.esDueno
                  ? <span className="inline-flex rounded-full bg-neutro-gris px-2.5 py-1 texto-etiqueta text-neutro-texto-secundario">Siempre activo</span>
                  : <EstadoActivo activo={e.activo} nombre={e.nombre} onCambio={(v) => cambiarActivo("empleado", e.id, v)} />}
                editar={!e.esDueno && acciones("empleado", e)}
              />
            ))}>
            {empleados.datos?.map((e) => (
              <tr key={e.id} className="border-b border-neutro-borde">
                <td className={`${celda} texto-destacado`}>{e.nombre}</td>
                <td className={`${celda} texto-normal break-all`}>{e.email}</td>
                <td className={`${celda} texto-normal`}>{e.esDueno ? "Dueño" : "Empleado"}</td>
                <td className={celda}>
                  {e.esDueno ? (
                    <span className="inline-flex w-[8.75rem] rounded-full bg-neutro-gris px-2.5 py-1 texto-etiqueta text-neutro-texto-secundario">Siempre activo</span>
                  ) : (
                    <EstadoActivo activo={e.activo} nombre={e.nombre} onCambio={(v) => cambiarActivo("empleado", e.id, v)} />
                  )}
                </td>
                <td className="py-3 text-right">
                  {/* Como en N04, la fila del dueño no se edita desde aquí. */}
                  {!e.esDueno && acciones("empleado", e)}
                </td>
              </tr>
            ))}
          </Tabla>
        </Tarjeta>

        <Tarjeta titulo="Repartidores" subtitulo="Una cuenta desactivada no puede iniciar sesión" accion={botonAlta("repartidor", "+ Añadir repartidor")}>
          <Tabla columnas={["Nombre", "Teléfono", "Repartos hoy", "Estado"]} anchos={["", "w-[11.25rem]", "w-[8.75rem]", "w-[8.75rem]"]} consulta={repartidores}
            movil={repartidores.datos?.map((r) => (
              <FichaMiembro
                key={r.id}
                nombre={r.nombre}
                detalle={[r.telefono ?? "Sin teléfono", `${r.repartosHoy} ${r.repartosHoy === 1 ? "reparto" : "repartos"} hoy`, r.activo && !r.disponible && "No disponible ahora"].filter(Boolean).join(" · ")}
                estado={<EstadoActivo activo={r.activo} nombre={r.nombre} onCambio={(v) => cambiarActivo("repartidor", r.id, v)} />}
                editar={acciones("repartidor", r, r.pedidosEnReparto > 0)}
              />
            ))}>
            {repartidores.datos?.map((r) => (
              <tr key={r.id} className="border-b border-neutro-borde">
                <td className={celda}>
                  <span className="texto-destacado">{r.nombre}</span>
                  {r.activo && !r.disponible && <span className="block texto-pequeno text-neutro-texto-secundario">No disponible ahora</span>}
                </td>
                <td className={`${celda} texto-normal`}>{r.telefono ?? "—"}</td>
                <td className={`${celda} texto-normal`}>{r.repartosHoy}</td>
                <td className={celda}>
                  <EstadoActivo activo={r.activo} nombre={r.nombre} onCambio={(v) => cambiarActivo("repartidor", r.id, v)} />
                </td>
                <td className="py-3 text-right">
                  {acciones("repartidor", r, r.pedidosEnReparto > 0)}
                </td>
              </tr>
            ))}
          </Tabla>
        </Tarjeta>
      </main>

      <ModalConfirmar
        abierto={!!aEliminar}
        titulo={`¿Eliminar a ${aEliminar?.miembro.nombre ?? ""}?`}
        textoConfirmar={aEliminar?.tipo === "repartidor" ? "Eliminar repartidor" : "Eliminar empleado"}
        textoEnviando="Eliminando…"
        onCerrar={() => setAEliminar(undefined)}
        onConfirmar={() => eliminar(aEliminar!.tipo, aEliminar!.miembro.id)}
      >
        Se borra su cuenta ({aEliminar?.miembro.email}) y ya no podrá entrar.
        {aEliminar?.tipo === "repartidor" && " Sus repartos se quedan en el histórico como «Repartidor eliminado»."}
        {" "}Si solo quieres que no entre por un tiempo, desactívalo.
      </ModalConfirmar>

      <FormularioMiembro
        abierto={!!formulario}
        tipo={formulario?.tipo ?? "empleado"}
        miembro={formulario?.miembro}
        onCerrar={() => setFormulario(undefined)}
        onGuardado={(tipo, m) => {
          if (tipo === "empleado") empleados.fijar((l = []) => poner(l, m as EmpleadoNegocio));
          else repartidores.fijar((l = []) => poner(l, m as RepartidorNegocio).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")));
          setFormulario(undefined);
        }}
      />
    </>
  );
}

/** Sustituye el elemento con el mismo id o lo añade al final. */
function poner<T extends { id: string }>(lista: T[], elemento: T): T[] {
  return lista.some((x) => x.id === elemento.id) ? lista.map((x) => (x.id === elemento.id ? elemento : x)) : [...lista, elemento];
}

function Tabla({ columnas, anchos, consulta, movil, children }: {
  columnas: string[];
  /** Fichas que sustituyen a la tabla en el móvil. */
  movil?: ReactNode;
  anchos: string[];
  consulta: { datos?: unknown[]; error?: Error; recargar: () => void };
  children: ReactNode;
}) {
  if (consulta.error && !consulta.datos) return <EstadoTabla error onReintentar={consulta.recargar}>No se ha podido cargar. {consulta.error.message}</EstadoTabla>;
  if (!consulta.datos) return <EstadoTabla>Cargando…</EstadoTabla>;
  return (
    <>
    <ul className="flex flex-col md:hidden">{movil}</ul>
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[45rem] border-collapse">
        <thead>
          <tr className="border-b border-neutro-borde">
            {columnas.map((c, i) => <th key={c} scope="col" className={`${cabecera} ${anchos[i]}`}>{c}</th>)}
            <th scope="col" className="w-[5.5rem] py-2"><span className="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
    </>
  );
}

/** Una persona del equipo en el móvil: nombre y datos arriba, estado y editar abajo. */
function FichaMiembro({ nombre, detalle, estado, editar }: { nombre: string; detalle: string; estado: ReactNode; editar?: ReactNode }) {
  return (
    <li className="flex flex-col gap-2 border-b border-neutro-borde py-3 last:border-b-0">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="truncate texto-destacado">{nombre}</p>
        <p className="texto-pequeno break-all text-neutro-texto-secundario">{detalle}</p>
      </div>
      <div className="flex min-h-8 items-center justify-between gap-3">
        {estado}
        {editar}
      </div>
    </li>
  );
}

function EstadoActivo({ activo, nombre, onCambio }: { activo: boolean; nombre: string; onCambio: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-2">
      <Interruptor activado={activo} onChange={onCambio} etiqueta={activo ? `Desactivar a ${nombre}` : `Activar a ${nombre}`} />
      <span className={`texto-pequeno ${activo ? "text-neutro-texto-secundario" : "text-estado-error"}`}>{activo ? "Activo" : "Desactivado"}</span>
    </div>
  );
}

function BotonEditar({ nombre, onClick }: { nombre: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={`Editar a ${nombre}`} className="cursor-pointer rounded-md p-0.5 hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo">
      <Icono nombre="editar" />
    </button>
  );
}

function BotonEliminar({ nombre, motivo, onClick }: { nombre: string; motivo?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={!!motivo} title={motivo} aria-label={`Eliminar a ${nombre}`}
      className="cursor-pointer rounded-md p-0.5 hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo disabled:cursor-not-allowed disabled:opacity-40">
      <Icono nombre="papelera" />
    </button>
  );
}
