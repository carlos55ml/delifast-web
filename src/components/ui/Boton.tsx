import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Primario = degradado de marca; Secundario = borde rojo; Fantasma = blanco con borde gris; Peligro = rojo claro ("Botón web"). */
  tipo?: "primario" | "secundario" | "fantasma" | "peligro";
  /** "web" = 40 px (Botón web); "grande" = 52 px a todo el ancho (Botón, usado en el login). */
  tamano?: "web" | "grande";
};

export function Boton({ tipo = "primario", tamano = "web", className = "", type = "button", ...props }: Props) {
  const base =
    tamano === "grande"
      ? "h-[3.25rem] w-full rounded-[0.875rem] px-6 font-display text-base leading-6 font-semibold"
      : "rounded-[0.625rem] px-[1.125rem] py-2.5 texto-destacado";
  const estilo = {
    primario: "degradado-marca text-white hover:brightness-105",
    secundario: "border-[1.5px] border-marca-rojo bg-white text-marca-rojo hover:bg-marca-rojo-claro",
    fantasma: "border-[1.5px] border-neutro-borde bg-white text-neutro-texto hover:bg-neutro-fondo",
    peligro: "bg-marca-rojo-claro text-estado-error hover:brightness-95",
  }[tipo];
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-rojo disabled:cursor-not-allowed disabled:opacity-60 ${base} ${estilo} ${className}`}
      {...props}
    />
  );
}
