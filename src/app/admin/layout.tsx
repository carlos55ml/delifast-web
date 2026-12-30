import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AvisoModo } from "@/components/panel/AvisoModo";
import { BarraLateral, type Seccion } from "@/components/panel/BarraLateral";
import { ProveedorUsuario } from "@/components/panel/UsuarioContexto";
import { config } from "@/lib/config";

const secciones: Seccion[] = [
  { href: "/admin", texto: "Resumen", icono: "resumen" },
  { href: "/admin/negocios", texto: "Negocios", icono: "negocios" },
  { href: "/admin/historico", texto: "Histórico", icono: "historico" },
  { href: "/admin/incidencias", texto: "Incidencias", icono: "incidencias" },
  { href: "/admin/usuarios", texto: "Usuarios", icono: "perfil" },
];

export const metadata: Metadata = { title: { default: "Administración", template: "%s · Administración · DeliFast" } };

/**
 * Zona /admin: barra lateral fija y contenido. El proxy ya comprueba que el usuario es ADMINISTRADOR
 * y la cierra en modo demostración; aquí se vuelve a cerrar por si el proxy no pasara.
 */
export default function LayoutAdmin({ children }: LayoutProps<"/admin">) {
  if (config.demo) redirect("/login?error=admin-demo");
  return (
    <ProveedorUsuario>
      <div className="flex min-h-0 flex-1">
        <BarraLateral etiqueta="Administración" secciones={secciones} descripcionUsuario="Administrador" />
        {/* Como en /negocio, la columna hace su propio scroll (el histórico desplaza solo su lista). */}
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-none">
          <AvisoModo />
          {children}
        </div>
      </div>
    </ProveedorUsuario>
  );
}
