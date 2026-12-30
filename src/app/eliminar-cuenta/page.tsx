import type { Metadata } from "next";
import { FlujoEliminarCuenta } from "./FlujoEliminarCuenta";

export const metadata: Metadata = { title: "Eliminar tu cuenta" };

/**
 * W10-W12 Eliminar cuenta. Es la página que enlazan Google Play y delifast.es/eliminar-cuenta,
 * y la única de la web que admite cuentas de cliente. Es pública para el proxy: la sesión se
 * pide aquí mismo con la contraseña, así el token es reciente (DELETE /me lo exige).
 */
export default function PaginaEliminarCuenta() {
  return <FlujoEliminarCuenta />;
}
