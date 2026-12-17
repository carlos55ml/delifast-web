import { ErrorApi } from "./client";
import type { Problema } from "./tipos";

type Resultado = { data?: Blob; error?: unknown; response: Response };

/**
 * Descarga un fichero que devuelve la API (exportaciones del histórico). Va con fetch y no con un
 * enlace porque la petición lleva el token en la cabecera Authorization. El nombre sale de
 * Content-Disposition; si el navegador no puede leerla (CORS), se usa `nombrePorDefecto`.
 * Uso: `await descargar(api.GET("/negocio/historico/exportar", { params, parseAs: "blob" }), "pedidos.csv")`.
 */
export async function descargar(peticion: Promise<Resultado>, nombrePorDefecto: string): Promise<string> {
  let resultado: Resultado;
  try {
    resultado = await peticion;
  } catch {
    throw new ErrorApi(503, { status: 503, detail: "No se puede conectar con la API. ¿Está arrancado el backend?" });
  }
  const { data, error, response } = resultado;
  if (error !== undefined || !response.ok || !data) throw new ErrorApi(response.status, (error ?? undefined) as Problema | undefined);

  const nombre = nombreDeArchivo(response.headers.get("Content-Disposition")) ?? nombrePorDefecto;
  const url = URL.createObjectURL(data);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  // Se libera después: algunos navegadores empiezan la descarga de forma asíncrona.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return nombre;
}

/** `attachment; filename="a.csv"; filename*=UTF-8''a%C3%B1.csv` → "añ.csv" (gana filename*, RFC 6266). */
export function nombreDeArchivo(cabecera: string | null): string | undefined {
  if (!cabecera) return undefined;
  const extendido = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(cabecera);
  if (extendido) {
    try {
      return decodeURIComponent(extendido[1]!.trim());
    } catch {
      /* sigue con filename */
    }
  }
  const simple = /filename\s*=\s*"?([^";]+)"?/.exec(cabecera);
  return simple?.[1]?.trim() || undefined;
}
