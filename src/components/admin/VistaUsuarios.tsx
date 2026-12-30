"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Boton } from "@/components/ui/Boton";
import { Chip } from "@/components/ui/Chip";
import { Icono } from "@/components/ui/Icono";
import { Modal } from "@/components/ui/Modal";
import { Paginacion } from "@/components/ui/Paginacion";
import { EstadoTabla, Tarjeta } from "@/components/ui/Tarjeta";
import { Aviso } from "@/components/ui/Aviso";
import { Cabecera } from "@/components/panel/Cabecera";
import { useUsuario } from "@/components/panel/UsuarioContexto";
import { api, datos } from "@/lib/api/client";
import type { Rol, UsuarioAdmin } from "@/lib/api/tipos";
import { plural } from "@/lib/formato";
import { useConsulta } from "@/lib/useConsulta";

const TAMANO = 20;

const filtros: { texto: string; rol?: Rol }[] = [
  { texto: "Todos" },
  { texto: "Clientes", rol: "CLIENTE" },
  { texto: "Negocios", rol: "NEGOCIO" },
  { texto: "Repartidores", rol: "REPARTIDOR" },
];

const fecha = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });

function textoRol(u: UsuarioAdmin): string {
  if (u.rol === "NEGOCIO") return u.esDueno ? "Dueño" : "Empleado";
  return { CLIENTE: "Cliente", REPARTIDOR: "Repartidor", ADMINISTRADOR: "Administrador" }[u.rol];
}

/** Por qué no se puede eliminar una cuenta desde la tabla (la papelera sale desactivada). */
function motivoBloqueo(u: UsuarioAdmin, propia: boolean): string | undefined {
  if (propia) return "No puedes eliminar tu propia cuenta";
  if (u.rol === "ADMINISTRADOR") return "Las cuentas de administrador no se eliminan desde aquí";
  if (u.eliminacionPendiente) return "Se está eliminando";
  return undefined;
}

/** A08 Admin · Usuarios: buscar cuentas y eliminarlas (A09, A09b). */
export function VistaUsuarios() {
  const yo = useUsuario();
  const [texto, setTexto] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [rol, setRol] = useState<Rol>();
  const [pagina, setPagina] = useState(0);
  const [aEliminar, setAEliminar] = useState<UsuarioAdmin>();
  const [aviso, setAviso] = useState<string>();

  // Se busca 300 ms después de dejar de escribir.
  useEffect(() => {
    const t = setTimeout(() => { setBusqueda(texto.trim()); setPagina(0); }, 300);
    return () => clearTimeout(t);
  }, [texto]);

  const { datos: resultado, error, cargando, recargar } = useConsulta(
    () => datos(api.GET("/admin/usuarios", { params: { query: { texto: busqueda || undefined, rol, pagina, tamano: TAMANO } } })),
    [busqueda, rol, pagina],
  );
  const usuarios = resultado?.contenido ?? [];

  function papelera(u: UsuarioAdmin) {
    const motivo = motivoBloqueo(u, u.id === yo?.id);
    return (
      <button type="button" onClick={() => setAEliminar(u)} disabled={!!motivo} title={motivo} aria-label={`Eliminar la cuenta de ${u.nombre}`}
        className="cursor-pointer rounded-md p-0.5 hover:bg-neutro-fondo focus-visible:outline-2 focus-visible:outline-marca-rojo disabled:cursor-not-allowed disabled:opacity-30">
        <Icono nombre="papelera" />
      </button>
    );
  }

  const nombre = (u: UsuarioAdmin) => (
    <span className="inline-flex items-center gap-2">
      <span className="truncate">{u.nombre}</span>
      {u.id === yo?.id && <span className="rounded-full bg-neutro-gris px-2 py-0.5 texto-etiqueta text-neutro-texto-secundario">Tú</span>}
      {u.eliminacionPendiente && <span className="rounded-full bg-marca-rojo-claro px-2 py-0.5 texto-etiqueta text-estado-error">Eliminándose</span>}
    </span>
  );

  return (
    <>
      <Cabecera titulo="Usuarios" subtitulo={resultado && plural(resultado.totalElementos, "cuenta")} />
      <main className="flex flex-1 flex-col gap-6 px-4 py-5 md:px-8 md:py-7">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex h-11 w-full items-center gap-2 rounded-[0.625rem] border border-neutro-borde bg-white px-3 focus-within:border-marca-rojo sm:w-[20rem]">
            {/* eslint-disable-next-line @next/next/no-img-element -- icono SVG de Figma */}
            <img src="/iconos/buscar.svg" alt="" width={18} height={18} aria-hidden className="size-[1.125rem]" />
            <span className="sr-only">Buscar</span>
            <input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={100} placeholder="Buscar por nombre o email"
              className="min-w-0 flex-1 bg-transparent texto-pequeno outline-none placeholder:text-neutro-texto-secundario" />
          </label>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar por tipo de cuenta">
            {filtros.map((f) => (
              <Chip key={f.texto} texto={f.texto} seleccionado={rol === f.rol} onClick={() => { setRol(f.rol); setPagina(0); }} />
            ))}
          </div>
        </div>

        {aviso && <Aviso onCerrar={() => setAviso(undefined)}>{aviso}</Aviso>}

        <Tarjeta titulo="Cuentas" subtitulo="Al eliminar una cuenta, sus pedidos se conservan sin datos personales">
          {resultado && (
            <>
              <ul className="flex flex-col md:hidden">
                {usuarios.map((u) => (
                  <li key={u.id} className="flex items-start gap-3 border-b border-neutro-borde py-3 last:border-b-0">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <p className="texto-destacado">{nombre(u)}</p>
                      <p className="texto-pequeno break-all text-neutro-texto-secundario">{u.email}</p>
                      <p className="texto-pequeno text-neutro-texto-secundario">
                        {[textoRol(u), u.negocio?.nombre, `alta ${fecha(u.fechaAlta)}`].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    {papelera(u)}
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[60rem] table-fixed border-collapse text-left">
                  <thead>
                    <tr className="border-b border-neutro-borde texto-etiqueta text-neutro-texto-secundario">
                      <th className="w-[13.125rem] py-2 pr-4 font-medium">Nombre</th>
                      <th className="py-2 pr-4 font-medium">Email</th>
                      <th className="w-[8.125rem] py-2 pr-4 font-medium">Rol</th>
                      <th className="w-[11.875rem] py-2 pr-4 font-medium">Negocio</th>
                      <th className="w-[6.875rem] py-2 pr-4 font-medium">Alta</th>
                      <th className="w-10 py-2"><span className="sr-only">Acciones</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {usuarios.map((u) => (
                      <tr key={u.id} className="border-b border-neutro-borde texto-normal">
                        <td className="py-3 pr-4 font-semibold">{nombre(u)}</td>
                        <td className="truncate py-3 pr-4" title={u.email}>{u.email}</td>
                        <td className="py-3 pr-4">{textoRol(u)}</td>
                        <td className="truncate py-3 pr-4">{u.negocio?.nombre ?? "—"}</td>
                        <td className="py-3 pr-4 tabular-nums">{fecha(u.fechaAlta)}</td>
                        <td className="py-3 text-right">{papelera(u)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {resultado.totalPaginas > 1 && (
                <Paginacion etiqueta="Páginas de usuarios" pagina={resultado.pagina} totalPaginas={resultado.totalPaginas}
                  tamano={resultado.tamano} total={resultado.totalElementos} onIr={setPagina} />
              )}
            </>
          )}
          {cargando && !resultado && <EstadoTabla>Cargando cuentas…</EstadoTabla>}
          {error && <EstadoTabla error onReintentar={recargar}>{error.message}</EstadoTabla>}
          {resultado && usuarios.length === 0 && <EstadoTabla>No hay cuentas con esos filtros.</EstadoTabla>}
        </Tarjeta>
      </main>

      <ModalEliminarUsuario
        usuario={aEliminar}
        onCerrar={() => setAEliminar(undefined)}
        onEliminado={(u) => {
          setAEliminar(undefined);
          setAviso(`Cuenta de ${u.nombre} eliminada.`);
          recargar();
        }}
      />
    </>
  );
}

/** A09 (escribir el email para confirmar) o A09b (dueño de un negocio activo: suspender antes). */
function ModalEliminarUsuario({ usuario, onCerrar, onEliminado }: {
  usuario?: UsuarioAdmin;
  onCerrar: () => void;
  onEliminado: (u: UsuarioAdmin) => void;
}) {
  const router = useRouter();
  const [confirmacion, setConfirmacion] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string>();

  const cerrar = () => { setConfirmacion(""); setError(undefined); onCerrar(); };

  const dueno = usuario?.esDueno && usuario.negocio?.activo;
  if (usuario && dueno) {
    return (
      <Modal tamano="compacto" abierto titulo={`${usuario.nombre} es el dueño de ${usuario.negocio!.nombre}`} onCerrar={cerrar}>
        <p className="texto-normal text-neutro-texto-secundario">
          Para eliminar su cuenta, suspende antes el negocio en Negocios. Al eliminarla, el negocio queda suspendido y sin
          dueño, y su carta, sus pedidos y su histórico se conservan. Sus empleados y repartidores no se borran.
        </p>
        <div className="flex justify-end gap-3 pt-2">
          <Boton tipo="fantasma" onClick={cerrar}>Cancelar</Boton>
          <Boton onClick={() => router.push("/admin/negocios")}>Ir a Negocios</Boton>
        </div>
      </Modal>
    );
  }

  const coincide = !!usuario && confirmacion.trim().toLowerCase() === usuario.email.toLowerCase();
  const detalle = usuario && [
    usuario.email,
    `${textoRol(usuario)} desde el ${fecha(usuario.fechaAlta)}`,
    usuario.rol === "CLIENTE" && plural(usuario.pedidos, "pedido"),
    usuario.negocio?.nombre,
  ].filter(Boolean).join(" · ");
  const puntos = !usuario ? [] : usuario.rol === "CLIENTE"
    ? ["Se borran su acceso, su perfil y sus direcciones.",
      `${usuario.pedidos === 1 ? "Su pedido se queda" : `Sus ${usuario.pedidos} pedidos se quedan`} en los negocios sin nombre, teléfono ni dirección.`]
    : usuario.rol === "REPARTIDOR"
      ? ["Se borran su acceso y su perfil.", "Sus repartos se quedan en el histórico como «Repartidor eliminado»."]
      : ["Se borran su acceso y su perfil.", "Lo que hizo en el negocio (pedidos, respuestas a incidencias) se conserva."];

  async function eliminar() {
    if (!usuario) return;
    setEnviando(true);
    setError(undefined);
    try {
      await datos(api.DELETE("/admin/usuarios/{id}", { params: { path: { id: usuario.id } } }));
      setConfirmacion("");
      onEliminado(usuario);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal tamano="compacto" abierto={!!usuario} titulo={`¿Eliminar la cuenta de ${usuario?.nombre ?? ""}?`} onCerrar={cerrar}>
      <p className="texto-pequeno break-all text-neutro-texto-secundario">{detalle}</p>
      <ul className="list-disc pl-5 texto-normal text-neutro-texto-secundario">
        {[...puntos, "Se hace al momento y no se puede deshacer."].map((p) => <li key={p}>{p}</li>)}
      </ul>
      {usuario?.enCurso ? (
        <p role="alert" className="texto-pequeno text-estado-error">
          {usuario.rol === "REPARTIDOR"
            ? "Tiene un reparto en curso. Podrás eliminar la cuenta cuando lo entregue."
            : "Tiene un pedido en curso. Podrás eliminar la cuenta cuando se entregue o se cancele."}
        </p>
      ) : (
        <label className="flex flex-col gap-1.5">
          <span className="texto-etiqueta text-neutro-texto-secundario">Escribe su email para confirmar</span>
          <input type="email" value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} autoComplete="off" placeholder={usuario?.email}
            className="h-11 rounded-[0.625rem] border border-neutro-borde bg-white px-3 texto-normal outline-none placeholder:text-neutro-texto-secundario/60 focus:border-marca-rojo" />
        </label>
      )}
      {error && <p role="alert" className="texto-pequeno text-estado-error">{error}</p>}
      <div className="flex justify-end gap-3 pt-2">
        <Boton tipo="fantasma" onClick={cerrar}>Cancelar</Boton>
        <Boton tipo="peligro" onClick={eliminar} disabled={!coincide || enviando || usuario?.enCurso}>
          {enviando ? "Eliminando…" : "Eliminar cuenta"}
        </Boton>
      </div>
    </Modal>
  );
}
