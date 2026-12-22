import type { Metadata, Viewport } from "next";
import { AvisoModo } from "@/components/panel/AvisoModo";
import { ProveedorUsuario } from "@/components/panel/UsuarioContexto";
import { ProveedorPerfilRepartidor } from "@/components/repartidor/PerfilContexto";

export const metadata: Metadata = {
  title: { default: "Repartidor", template: "%s · Repartidor · DeliFast" },
  appleWebApp: { capable: true, title: "DeliFast", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#d63031" };

/**
 * Zona /repartidor: vista móvil (PWA). En pantallas grandes se centra con el ancho de un móvil.
 * Ocupa justo el alto de la pantalla (bajo la franja de la barra de estado): cabecera y barra inferior quietas y solo el <main> de cada
 * pantalla hace scroll. El proxy ya comprueba que el usuario es REPARTIDOR.
 */
export default function LayoutRepartidor({ children }: LayoutProps<"/repartidor">) {
  return (
    <ProveedorUsuario>
      <ProveedorPerfilRepartidor>
      <div className="mx-auto flex min-h-0 w-full flex-1 overflow-hidden max-w-[26.875rem] flex-col bg-neutro-fondo shadow-tarjeta">
        <AvisoModo />
        {children}
      </div>
      </ProveedorPerfilRepartidor>
    </ProveedorUsuario>
  );
}
