import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AvisoModo } from "@/components/panel/AvisoModo";
import { BarraLateralAdmin } from "@/components/admin/BarraLateralAdmin";
import { ProveedorUsuario } from "@/components/panel/UsuarioContexto";
import { config } from "@/lib/config";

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
        <BarraLateralAdmin />
        {/* Como en /negocio, la columna hace su propio scroll (el histórico desplaza solo su lista). */}
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-none">
          <AvisoModo />
          {children}
        </div>
      </div>
    </ProveedorUsuario>
  );
}
