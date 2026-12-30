"use client";

import { config } from "@/lib/config";

/**
 * Escucha los cambios en los pedidos de un negocio (RF-14). Con Supabase usa Realtime
 * (`postgres_changes` sobre `public.pedidos`, filtrado por `negocio_id`; RLS solo deja pasar
 * las filas del negocio del token). Solo avisa: quien escucha vuelve a pedir los datos a la API,
 * que es la única que da el pedido completo.
 * Con NEXT_PUBLIC_API_MOCK=true usa el Realtime simulado.
 * Devuelve la función para dejar de escuchar.
 */
export function escucharPedidosNegocio(
  negocioId: number,
  alCambiar: (evento: { tipo: "INSERT" | "UPDATE" | "DELETE"; pedidoId?: number }) => void,
): () => void {
  let cancelado = false;
  let cancelar = () => {};

  if (config.apiMock) {
    import("@/lib/api/mock/tiempoReal").then(({ escucharPedidosSimulados }) => {
      if (!cancelado) cancelar = escucharPedidosSimulados(() => alCambiar({ tipo: "INSERT" }));
    });
  } else if (config.supabaseUrl) {
    void suscribir(
      `pedidos-negocio-${negocioId}`,
      { event: "*", schema: "public", table: "pedidos", filter: `negocio_id=eq.${negocioId}` },
      (payload) => {
        const fila = (payload.new ?? payload.old) as { id?: number } | undefined;
        alCambiar({ tipo: payload.eventType, pedidoId: fila?.id });
      },
      // Al (re)conectar puede haberse perdido algún cambio: se recarga igualmente.
      () => alCambiar({ tipo: "UPDATE" }),
      () => cancelado,
    ).then((c) => (cancelado ? c() : (cancelar = c)));
  }

  return () => {
    cancelado = true;
    cancelar();
  };
}

/**
 * Escucha las incidencias del negocio (Realtime sobre `public.incidencias`, desde V9 del backend).
 * La tabla no tiene negocio_id, así que no se filtra en el canal: RLS solo deja pasar las de los
 * pedidos del negocio del token. En modo simulado no avisa (no hay otros usuarios).
 */
export function escucharIncidenciasNegocio(negocioId: number, alCambiar: () => void): () => void {
  if (config.apiMock || !config.supabaseUrl) return () => {};
  let cancelado = false;
  let cancelar = () => {};
  void suscribir(
    `incidencias-negocio-${negocioId}`,
    { event: "*", schema: "public", table: "incidencias" },
    () => alCambiar(),
    () => alCambiar(),
    () => cancelado,
  ).then((c) => (cancelado ? c() : (cancelar = c)));
  return () => {
    cancelado = true;
    cancelar();
  };
}

/**
 * Escucha los repartos de un repartidor (Realtime sobre `public.repartos`) para ver al momento
 * lo que le asigna el negocio (RF-20). En modo simulado no hay otros usuarios, así que no avisa.
 */
export function escucharRepartos(repartidorId: string, alCambiar: () => void): () => void {
  if (config.apiMock || !config.supabaseUrl) return () => {};
  let cancelado = false;
  let cancelar = () => {};
  void suscribir(
    `repartos-${repartidorId}`,
    { event: "*", schema: "public", table: "repartos", filter: `repartidor_id=eq.${repartidorId}` },
    () => alCambiar(),
    () => alCambiar(),
    () => cancelado,
  ).then((c) => (cancelado ? c() : (cancelar = c)));
  return () => {
    cancelado = true;
    cancelar();
  };
}

/**
 * Escucha el contador de correos de soporte sin leer (Realtime sobre `public.soporte_estado`,
 * desde V13 del backend: una sola fila que solo puede leer el ADMINISTRADOR). El backend la
 * actualiza con el webhook de Resend. Avisa con el total nuevo; al reconectar, sin total (hay que
 * volver a pedirlo). En modo simulado no avisa.
 */
export function escucharSoporte(alCambiar: (total?: number) => void): () => void {
  if (config.apiMock || !config.supabaseUrl) return () => {};
  let cancelado = false;
  let cancelar = () => {};
  void suscribir(
    "soporte-no-leidas",
    { event: "*", schema: "public", table: "soporte_estado" },
    (payload) => {
      const fila = payload.new as { no_leidas?: number } | undefined;
      alCambiar(typeof fila?.no_leidas === "number" ? fila.no_leidas : undefined);
    },
    () => alCambiar(),
    () => cancelado,
  ).then((c) => (cancelado ? c() : (cancelar = c)));
  return () => {
    cancelado = true;
    cancelar();
  };
}

type Filtro = { event: "*"; schema: string; table: string; filter?: string };

/** Cambios seguidos (p. ej. varios pedidos a la vez) se agrupan en un solo aviso para no recargar de más. */
const AGRUPAR_MS = 300;
type Cambio = { eventType: "INSERT" | "UPDATE" | "DELETE"; new: unknown; old: unknown };

/**
 * Se une a un canal de `postgres_changes` con el token de la sesión ya puesto. Realtime aplica
 * RLS con el JWT que llega al unirse: si el canal se une antes de que el cliente haya leído la
 * sesión de las cookies, entra como `anon` y las políticas no dejan pasar ningún cambio (el tablero
 * solo se actualizaba con la recarga periódica). Por eso se espera a `realtime.setAuth()`.
 * `alConectar` se llama cada vez que el canal queda suscrito (también tras una reconexión).
 * Devuelve la función para salir del canal.
 */
async function suscribir(
  nombre: string,
  filtro: Filtro,
  alCambiar: (payload: Cambio) => void,
  alConectar: () => void,
  cancelado: () => boolean,
): Promise<() => void> {
  const { createClient } = await import("@/lib/supabase/client");
  const supabase = createClient();
  await supabase.auth.getSession();
  await supabase.realtime.setAuth();
  if (cancelado()) return () => {};
  let conectadoAntes = false;
  let espera: ReturnType<typeof setTimeout> | undefined;
  const canal = supabase
    .channel(nombre)
    .on("postgres_changes", filtro, (payload) => {
      clearTimeout(espera);
      espera = setTimeout(() => alCambiar(payload as Cambio), AGRUPAR_MS);
    })
    .subscribe((estado, error) => {
      if (estado === "SUBSCRIBED") {
        if (conectadoAntes) alConectar();
        conectadoAntes = true;
      } else if (estado === "CHANNEL_ERROR" || estado === "TIMED_OUT") {
        console.warn(`Realtime ${nombre}: ${estado}`, error);
      }
    });
  return () => {
    clearTimeout(espera);
    void supabase.removeChannel(canal);
  };
}
