import type { Metadata } from "next";
import { VistaSoporte } from "@/components/admin/soporte/VistaSoporte";

export const metadata: Metadata = { title: "Soporte" };

export default function PaginaSoporte() {
  return <VistaSoporte />;
}
