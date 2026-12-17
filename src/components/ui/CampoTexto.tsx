import { Children, isValidElement, useId, type InputHTMLAttributes, type OptionHTMLAttributes, type ReactNode } from "react";
import { type OpcionSelector, Selector } from "./Selector";

const caja =
  "h-[3.25rem] w-full rounded-xl border border-neutro-borde bg-white px-4 texto-normal text-neutro-texto placeholder:text-neutro-texto-secundario outline-none focus:border-2 focus:border-marca-rojo focus:px-[0.9375rem] aria-invalid:border-estado-error disabled:bg-neutro-fondo disabled:text-neutro-texto-secundario";

type Comunes = { etiqueta: string; error?: string };

/** Campo con etiqueta ("Campo de texto" de Figma: estados normal, foco y error). */
export function CampoTexto({ etiqueta, error, className = "", ...props }: Comunes & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className={`flex min-w-0 flex-1 flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="texto-etiqueta text-neutro-texto-secundario">{etiqueta}</label>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} className={caja} {...props} />
      {error && <p id={`${id}-error`} className="texto-etiqueta text-estado-error">{error}</p>}
    </div>
  );
}

/**
 * Campo desplegable con etiqueta. Recibe <option> como un <select>, pero se dibuja con el
 * Selector de DeliFast; el valor viaja en un campo oculto con el mismo `name`.
 */
export function CampoSelect({ etiqueta, error, className = "", children, name, defaultValue, value, onChange }: Comunes & {
  children: ReactNode;
  name?: string;
  defaultValue?: string | number;
  value?: string | number;
  onChange?: (valor: string) => void;
  className?: string;
}) {
  const id = useId();
  const opciones: OpcionSelector[] = [];
  let marcador: string | undefined;
  Children.forEach(children, (hijo) => {
    if (!isValidElement<OptionHTMLAttributes<HTMLOptionElement>>(hijo)) return;
    const texto = Children.toArray(hijo.props.children).join("");
    const valor = String(hijo.props.value ?? texto);
    // La opción vacía y deshabilitada ("Elige una categoría") hace de marcador, como en un <select>.
    if (valor === "" && hijo.props.disabled) marcador = texto;
    else opciones.push({ valor, texto, deshabilitada: hijo.props.disabled });
  });
  return (
    <div className={`flex min-w-0 flex-1 flex-col gap-1.5 ${className}`}>
      <span id={`${id}-etiqueta`} className="texto-etiqueta text-neutro-texto-secundario">{etiqueta}</span>
      <Selector
        name={name}
        valor={value === undefined ? undefined : String(value)}
        valorInicial={defaultValue === undefined ? "" : String(defaultValue)}
        onCambiar={onChange}
        opciones={opciones}
        marcador={marcador}
        etiquetadoPor={`${id}-etiqueta`}
        descritoPor={error ? `${id}-error` : undefined}
        invalido={Boolean(error)}
        className={`${caja} aria-expanded:border-2 aria-expanded:border-marca-rojo aria-expanded:px-[0.9375rem]`}
      />
      {error && <p id={`${id}-error`} className="texto-etiqueta text-estado-error">{error}</p>}
    </div>
  );
}
