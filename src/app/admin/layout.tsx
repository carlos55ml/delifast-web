import type { Metadata } from "next";
import { AvisoModo } from "@/components/panel/AvisoModo";
import { BarraLateral, type Seccion } from "@/components/panel/BarraLateral";
import { ProveedorUsuario } from "@/components/panel/UsuarioContexto";

const secciones: Seccion[] = [
  { href: "/admin", texto: "Resumen", icono: "resumen" },
  { href: "/admin/negocios", texto: "Negocios", icono: "negocios" },
  { href: "/admin/historico", texto: "Histórico", icono: "historico" },
  { href: "/admin/incidencias", texto: "Incidencias", icono: "incidencias" },
];

export const metadata: Metadata = { title: { default: "Administración", template: "%s · Administración · DeliFast" } };

/** Zona /admin: barra lateral fija y contenido. El proxy ya comprueba que el usuario es ADMINISTRADOR. */
export default function LayoutAdmin({ children }: LayoutProps<"/admin">) {
  return (
    <ProveedorUsuario>
      <div className="flex h-dvh">
        <BarraLateral etiqueta="Administración" secciones={secciones} descripcionUsuario="Administrador" />
        {/* Como en /negocio, la columna hace su propio scroll (el histórico desplaza solo su lista). */}
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
          <AvisoModo />
          {children}
        </div>
      </div>
    </ProveedorUsuario>
  );
}
