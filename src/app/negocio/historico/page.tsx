import type { Metadata } from "next";
import { VistaHistorico } from "@/components/historico/VistaHistorico";

export const metadata: Metadata = { title: "Histórico de pedidos" };

/** N11 Histórico de pedidos del negocio, con N12 (detalle) y N13 (exportar). */
export default function PaginaHistorico() {
  return <VistaHistorico ambito="negocio" />;
}
