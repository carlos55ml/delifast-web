"use client";

import { BarraLateral, type Seccion } from "@/components/panel/BarraLateral";
import { useEscucharNoLeidas, useNoLeidas } from "./soporte/noLeidas";

/** "Barra lateral/Admin" de Figma; Soporte lleva el globo de conversaciones sin leer (A10). */
export function BarraLateralAdmin() {
  useEscucharNoLeidas();
  const noLeidas = useNoLeidas();
  const secciones: Seccion[] = [
    { href: "/admin", texto: "Resumen", icono: "resumen" },
    { href: "/admin/negocios", texto: "Negocios", icono: "negocios" },
    { href: "/admin/historico", texto: "Histórico", icono: "historico" },
    { href: "/admin/incidencias", texto: "Incidencias", icono: "incidencias" },
    { href: "/admin/usuarios", texto: "Usuarios", icono: "perfil" },
    { href: "/admin/soporte", texto: "Soporte", icono: "correo", globo: noLeidas },
  ];
  return <BarraLateral etiqueta="Administración" secciones={secciones} descripcionUsuario="Administrador" />;
}
