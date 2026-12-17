import type { Metadata } from "next";
import { VistaHistorico } from "@/components/historico/VistaHistorico";

export const metadata: Metadata = { title: "Histórico de pedidos" };

/** A05 Histórico global de pedidos, con A06 (detalle) y A07 (exportar). */
export default function PaginaHistorico() {
  return <VistaHistorico ambito="admin" />;
}
