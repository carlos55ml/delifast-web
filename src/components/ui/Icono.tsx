/**
 * Iconos de línea de 24 px exportados de Figma (public/iconos). max-w-none: el `max-width: 100%`
 * que Tailwind pone a las imágenes los estrechaba (pero no los bajaba de alto) en huecos estrechos.
 */
export type NombreIcono =
  | "campana" | "cerrar" | "cerrar-sesion" | "editar" | "incidencia" | "ojo"
  | "resumen" | "resumen-activo" | "negocios" | "negocios-activo" | "incidencias" | "incidencias-activo"
  | "pedidos" | "pedidos-activo" | "carta" | "carta-activo" | "estadisticas" | "estadisticas-activo"
  | "equipo" | "equipo-activo" | "configuracion" | "configuracion-activo"
  | "telefono" | "ubicacion" | "nota" | "papelera" | "moto" | "moto-activo"
  | "historico" | "historico-activo"
  | "reloj" | "efectivo" | "efectivo-activo" | "tarjeta" | "tarjeta-activo" | "perfil" | "perfil-activo" | "atras" | "negocio"
  | "chevron-izquierda" | "chevron-derecha" | "chevron-abajo"
  | "imprimir" | "imprimir-activo" | "check" | "descargar"
  | "correo" | "correo-activo" | "archivar" | "adjunto" | "enviar" | "imagen" | "no-leido";

export function Icono({ nombre, className = "" }: { nombre: NombreIcono; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- icono SVG estático de Figma
    <img src={`/iconos/${nombre}.svg`} alt="" width={24} height={24} aria-hidden className={`block size-6 max-w-none shrink-0 ${className}`} />
  );
}
