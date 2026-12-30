import type { Metadata } from "next";
import { VistaUsuarios } from "@/components/admin/VistaUsuarios";

export const metadata: Metadata = { title: "Usuarios" };

export default function PaginaUsuarios() {
  return <VistaUsuarios />;
}
