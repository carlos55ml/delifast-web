"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PantallaAcceso } from "@/components/acceso/PantallaAcceso";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { api, datos, ErrorApi } from "@/lib/api/client";
import type { Perfil } from "@/lib/api/tipos";
import { config } from "@/lib/config";
import { createClient } from "@/lib/supabase/client";

const MARCA = {
  titulo: "Eliminar tu cuenta de DeliFast",
  texto: "Sirve para cuentas de la app y de la web. Se borra al momento: tu acceso, tus datos y tus direcciones. Los pedidos ya hechos se quedan en el negocio sin tus datos.",
};

/** Enlace con el aspecto del botón primario grande. */
const ENLACE_BOTON = "inline-flex h-[3.25rem] w-full items-center justify-center rounded-[0.875rem] px-6 font-display text-base leading-6 font-semibold degradado-marca text-white hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-rojo";

const CORREO_PRIVACIDAD = "privacidad@delifast.es";

type Paso =
  | { paso: "acceso"; error?: string }
  | { paso: "confirmar"; perfil: Perfil }
  | { paso: "dueno"; perfil: Perfil; negocio?: string }
  | { paso: "hecho" };

/** W10 (iniciar sesión) → W11 (confirmar) o W11b (dueño o administrador) → W12 (eliminada). */
export function FlujoEliminarCuenta() {
  const [estado, setEstado] = useState<Paso>({ paso: "acceso" });

  async function cerrarSesion() {
    // Solo en este navegador: tras eliminar la cuenta, Supabase ya no la conoce.
    if (!config.authMock) await createClient().auth.signOut({ scope: "local" });
  }

  switch (estado.paso) {
    case "acceso":
      return (
        <PantallaAcceso marca={MARCA} titulo="Elimina tu cuenta"
          descripcion="Inicia sesión con la cuenta que quieres eliminar. Te enseñamos qué se borra antes de confirmar.">
          <FormularioAcceso errorInicial={estado.error} onEntrar={(perfil, negocio) =>
            setEstado(perfil.rol === "ADMINISTRADOR" || perfil.esDueno ? { paso: "dueno", perfil, negocio } : { paso: "confirmar", perfil })} />
        </PantallaAcceso>
      );
    case "confirmar":
      return (
        <Confirmar perfil={estado.perfil}
          onEliminada={async () => { await cerrarSesion(); setEstado({ paso: "hecho" }); }}
          onCancelar={async () => { await cerrarSesion(); setEstado({ paso: "acceso" }); }}
          onReautenticar={async (error) => { await cerrarSesion(); setEstado({ paso: "acceso", error }); }}
          onEsDueno={(perfil) => setEstado({ paso: "dueno", perfil })} />
      );
    case "dueno":
      return (
        <PantallaAcceso marca={MARCA} titulo="Esta cuenta no se elimina desde aquí"
          descripcion={estado.perfil.rol === "ADMINISTRADOR"
            ? "Es una cuenta de administración de DeliFast y no se puede eliminar desde la web."
            : `Eres el dueño de ${estado.negocio ?? "tu negocio"} y el negocio depende de tu cuenta. Escríbenos a ${CORREO_PRIVACIDAD} desde este correo y daremos de baja el negocio y tu cuenta.`}>
          <a href={`mailto:${CORREO_PRIVACIDAD}?subject=${encodeURIComponent("Baja del negocio y de mi cuenta")}`}
            className={ENLACE_BOTON}>
            Escribir a {CORREO_PRIVACIDAD}
          </a>
          <Boton tipo="fantasma" tamano="grande" onClick={async () => { await cerrarSesion(); setEstado({ paso: "acceso" }); }}>
            Cerrar sesión
          </Boton>
        </PantallaAcceso>
      );
    case "hecho":
      return (
        <PantallaAcceso marca={MARCA} titulo="Tu cuenta se ha eliminado"
          descripcion="Hemos borrado tu acceso, tus datos y tus direcciones. Gracias por usar DeliFast.">
          <a href="https://delifast.es" className={ENLACE_BOTON}>
            Ir a delifast.es
          </a>
        </PantallaAcceso>
      );
  }
}

/** W10: inicio de sesión con contraseña. Admite cualquier rol, también clientes. */
function FormularioAcceso({ errorInicial, onEntrar }: { errorInicial?: string; onEntrar: (perfil: Perfil, negocio?: string) => void }) {
  const [error, setError] = useState(errorInicial);
  const [enviando, setEnviando] = useState(false);

  async function entrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const f = new FormData(evento.currentTarget);
    const email = String(f.get("email")).trim();
    setEnviando(true);
    setError(undefined);
    try {
      if (config.authMock) {
        // Demostración: una cuenta de cliente de ejemplo con el email escrito.
        onEntrar({ id: "00000000-0000-0000-0000-00000000c001", nombre: "Carmen Ruiz", email, rol: "CLIENTE", esDueno: false });
        return;
      }
      if (!config.supabaseUrl) throw new Error("Falta configurar Supabase en .env.local.");
      const supabase = createClient();
      // Siempre se pide la contraseña, aunque ya hubiera sesión: el token tiene que ser reciente.
      await supabase.auth.signOut({ scope: "local" });
      const { error: errorLogin } = await supabase.auth.signInWithPassword({ email, password: String(f.get("password")) });
      if (errorLogin) {
        throw new Error(errorLogin.status === 403
          ? "Esta cuenta está desactivada. Escríbenos a " + CORREO_PRIVACIDAD + " para eliminarla."
          : "El email o la contraseña no son correctos.");
      }
      const perfil = await datos(api.GET("/me"));
      let negocio: string | undefined;
      if (perfil.esDueno) negocio = (await datos(api.GET("/negocio")).catch(() => undefined))?.nombre;
      onEntrar(perfil, negocio);
    } catch (e) {
      setError((e as Error).message);
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={entrar} className="flex flex-col gap-5">
      <CampoTexto etiqueta="Email" name="email" type="email" required autoComplete="email" placeholder="tu@email.com" />
      <div className="flex flex-col gap-2">
        <CampoTexto etiqueta="Contraseña" name="password" type="password" required={!config.authMock} autoComplete="current-password" placeholder="••••••••" />
        <Link href="/recuperar" className="self-end texto-pequeno font-semibold text-marca-rojo hover:underline">¿Olvidaste la contraseña? Recupérala</Link>
      </div>
      {error && <p role="alert" className="texto-pequeno text-estado-error">{error}</p>}
      <Boton type="submit" tamano="grande" disabled={enviando}>{enviando ? "Comprobando…" : "Continuar"}</Boton>
    </form>
  );
}

/** W11: qué se borra y qué se queda, y el botón que llama a DELETE /me. */
function Confirmar({ perfil, onEliminada, onCancelar, onReautenticar, onEsDueno }: {
  perfil: Perfil;
  onEliminada: () => void;
  onCancelar: () => void;
  onReautenticar: (error: string) => void;
  onEsDueno: (perfil: Perfil) => void;
}) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string>();

  async function eliminar() {
    setEnviando(true);
    setError(undefined);
    try {
      await datos(api.DELETE("/me"));
      onEliminada();
    } catch (e) {
      const status = e instanceof ErrorApi ? e.status : 0;
      if (status === 401) return onReautenticar("Han pasado más de 10 minutos. Vuelve a escribir tu contraseña para eliminar la cuenta.");
      if (status === 403) return onEsDueno(perfil);
      // 409: pedido o reparto en curso (el mensaje lo da la API).
      setError((e as Error).message);
      setEnviando(false);
    }
  }

  return (
    <PantallaAcceso marca={MARCA} titulo="¿Eliminar tu cuenta?"
      descripcion={`Has iniciado sesión como ${perfil.email}. Se borra al momento y no se puede deshacer.`}>
      <div className="flex flex-col gap-3">
        <Lista titulo="Se borra" elementos={["Tu acceso: correo y contraseña", "Tu nombre y tu teléfono", "Tus direcciones guardadas"]} />
        <Lista titulo="Se queda en los negocios" elementos={["Los pedidos que ya hiciste, sin tu nombre, teléfono ni dirección"]} />
      </div>
      {error && <p role="alert" className="texto-pequeno text-estado-error">{error}</p>}
      <Boton tipo="peligro" tamano="grande" onClick={eliminar} disabled={enviando}>{enviando ? "Eliminando…" : "Eliminar mi cuenta"}</Boton>
      <Boton tipo="fantasma" tamano="grande" onClick={onCancelar} disabled={enviando}>Cancelar y cerrar sesión</Boton>
    </PantallaAcceso>
  );
}

function Lista({ titulo, elementos }: { titulo: string; elementos: string[] }) {
  return (
    <section className="flex flex-col gap-1.5 rounded-xl border border-neutro-borde px-4 py-3">
      <h2 className="texto-destacado">{titulo}</h2>
      <ul className="list-disc pl-5 texto-normal text-neutro-texto-secundario">
        {elementos.map((e) => <li key={e}>{e}</li>)}
      </ul>
    </section>
  );
}
