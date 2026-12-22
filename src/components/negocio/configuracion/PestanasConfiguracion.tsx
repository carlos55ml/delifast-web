import Link from "next/link";

const PESTANAS = [
  { clave: "datos", texto: "Datos y horario", href: "/negocio/configuracion" },
  { clave: "impresoras", texto: "Impresoras", href: "/negocio/configuracion/impresoras" },
] as const;

/** "Pestañas configuración" de Figma (N07, N15, N17): cada pestaña es una página con su URL. */
export function PestanasConfiguracion({ activa }: { activa: (typeof PESTANAS)[number]["clave"] }) {
  return (
    <nav aria-label="Secciones de la configuración" className="flex gap-6 border-b border-neutro-borde">
      {PESTANAS.map((p) => {
        const actual = p.clave === activa;
        return (
          <Link
            key={p.clave}
            href={p.href}
            aria-current={actual ? "page" : undefined}
            className={`-mb-px border-b-2 pb-2.5 texto-destacado focus-visible:outline-2 focus-visible:outline-marca-rojo ${
              actual ? "border-marca-rojo text-marca-rojo" : "border-transparent text-neutro-texto-secundario hover:text-neutro-texto"
            }`}
          >
            {p.texto}
          </Link>
        );
      })}
    </nav>
  );
}
