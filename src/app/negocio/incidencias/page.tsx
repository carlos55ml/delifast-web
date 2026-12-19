import type { Metadata } from "next";
import { Suspense } from "react";
import { VistaIncidenciasNegocio } from "@/components/negocio/incidencias/VistaIncidenciasNegocio";

export const metadata: Metadata = { title: "Incidencias" };

/** N05 Incidencias del negocio. `?incidencia=` llega con una ya elegida. */
export default function PaginaIncidencias() {
  return (
    // useSearchParams necesita un Suspense con Cache Components
    <Suspense>
      <VistaIncidenciasNegocio />
    </Suspense>
  );
}
