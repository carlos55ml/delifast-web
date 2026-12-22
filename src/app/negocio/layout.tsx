import type { Metadata } from "next";
import { BarraLateralNegocio } from "@/components/negocio/BarraLateralNegocio";
import { ProveedorIncidencias } from "@/components/negocio/IncidenciasContexto";
import { ProveedorNegocio } from "@/components/negocio/NegocioContexto";
import { AvisoModo } from "@/components/panel/AvisoModo";
import { ProveedorUsuario } from "@/components/panel/UsuarioContexto";

export const metadata: Metadata = { title: { default: "Negocio", template: "%s · Negocio · DeliFast" } };

/** Zona /negocio (dueño y empleados). El proxy ya comprueba que el usuario es NEGOCIO. */
export default function LayoutNegocio({ children }: LayoutProps<"/negocio">) {
  return (
    <ProveedorUsuario>
      <ProveedorNegocio>
        <ProveedorIncidencias>
          <div className="flex min-h-0 flex-1">
            <BarraLateralNegocio />
            {/* La columna hace su propio scroll: así el tablero de pedidos ocupa el alto de la pantalla y cada columna se desplaza por separado. */}
            <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-none">
              <AvisoModo />
              {children}
            </div>
          </div>
        </ProveedorIncidencias>
      </ProveedorNegocio>
    </ProveedorUsuario>
  );
}
