import type { Metadata } from "next";
import { Suspense } from "react";
import { VistaImpresoras } from "@/components/negocio/configuracion/impresoras/VistaImpresoras";

export const metadata: Metadata = { title: "Impresoras" };

/**
 * N07 › Impresoras: N15 (sin ordenadores) o N17 (ordenadores e impresoras). DeliFast Print abre
 * esta página con `?vincular=ABCD-2345` para vincular el ordenador (N16).
 */
export default function PaginaImpresoras() {
  // Suspense: la vista lee ?vincular= con useSearchParams.
  return (
    <Suspense>
      <VistaImpresoras />
    </Suspense>
  );
}
