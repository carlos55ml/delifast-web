import type { Metadata } from "next";
import { Suspense } from "react";
import { VistaHistoricoAdmin } from "@/components/historico/VistaHistoricoAdmin";

export const metadata: Metadata = { title: "Histórico de pedidos" };

/** A05 Histórico global de pedidos, con A06 (detalle) y A07 (exportar). `?negocio=` llega filtrado. */
export default function PaginaHistorico() {
  return (
    // useSearchParams necesita un Suspense con Cache Components
    <Suspense>
      <VistaHistoricoAdmin />
    </Suspense>
  );
}
