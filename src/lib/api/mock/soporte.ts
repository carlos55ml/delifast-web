import type { CarpetaSoporte, ConversacionDetalle, ConversacionResumen, CorreoSoporte } from "../tipos";

/**
 * Buzón soporte@delifast.es simulado (A10, A11): las mismas conversaciones que en Figma. Para ver
 * el error del límite diario de Resend (A11b), escribe "#limite" en el mensaje.
 */

type Respuesta = (cuerpo: unknown, status?: number) => Response;
type RespuestaProblema = (status: number, detail: string, extra?: { errores?: string[] }) => Response;
type Hilo = { id: string; asunto: string; carpeta: CarpetaSoporte; leida: boolean; correos: CorreoSoporte[] };

const SOPORTE = "soporte@delifast.es";
const LIMITE = "Se ha llegado al límite diario de correos de Resend (100 al día, enviados y recibidos). Se reinicia a medianoche UTC (la 1:00 en España en invierno).";

const haceMin = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
let siguienteId = 100;

function recibido(nombre: string, correo: string, min: number, texto: string, extra: Partial<CorreoSoporte> = {}): CorreoSoporte {
  return { id: `c${siguienteId++}`, recibido: true, nombre, correo, para: [SOPORTE], cc: [], fecha: haceMin(min), html: null, texto, adjuntos: [], ...extra };
}

function enviado(para: string, min: number, texto: string): CorreoSoporte {
  return { id: `c${siguienteId++}`, recibido: false, nombre: "Soporte DeliFast", correo: SOPORTE, para: [para], cc: [], fecha: haceMin(min), html: null, texto, adjuntos: [] };
}

const hilos: Hilo[] = [
  {
    id: "h-lucia", asunto: "No me llega el correo de invitación", carpeta: "BANDEJA", leida: true,
    correos: [
      recibido("Lucía Martín", "lucia.martin@gmail.com", 50, "Hola:\n\nMi jefe de Hamburguesería Pepe me dio de alta como repartidora hace dos días, pero no me ha llegado ningún correo para entrar. He mirado en spam y nada. ¿Me lo podéis reenviar?\n\nGracias, Lucía"),
      enviado("lucia.martin@gmail.com", 42, "Hola, Lucía:\n\nLo reviso ahora mismo. ¿Me confirmas que el correo con el que te dieron de alta es lucia.martin@gmail.com?\n\nUn saludo,\nCarlos Moran · DeliFast"),
      recibido("Lucía Martín", "lucia.martin@gmail.com", 30, "Sí, es ese. Gracias."),
    ],
  },
  {
    id: "h-antonio", asunto: "Información sobre DeliFast para mi bar", carpeta: "BANDEJA", leida: false,
    correos: [recibido("Antonio Ruiz · Bar El Rincón", "antonio@barelrincon.es", 120, "Buenas, tenemos reparto propio en Utrera y nos gustaría saber cuánto cuesta DeliFast y si se puede usar con la impresora que ya tenemos.\n\nUn saludo, Antonio")],
  },
  {
    id: "h-marta", asunto: "Pedido #42 llegó frío", carpeta: "BANDEJA", leida: false,
    correos: [recibido("Marta Gil", "marta.gil@hotmail.com", 280, "Hola: ayer pedí en Pizzería Napoli (pedido #42) y la pizza llegó fría, casi una hora tarde. Os adjunto una foto. ¿Podéis hablar con el negocio? Gracias, Marta", {
      html: '<div style="font-family:Arial,sans-serif"><p>Hola: ayer pedí en <b>Pizzería Napoli</b> (pedido #42) y la pizza llegó fría, casi una hora tarde. Os adjunto una foto. ¿Podéis hablar con el negocio?</p><p>Gracias, Marta</p><p><img src="https://images.example.com/firma-marta.png" alt="Firma" width="160"></p><script>alert("esto no debe ejecutarse")</script></div>',
      adjuntos: [{ nombre: "foto-pizza.jpg", tamano: 1_258_291 }],
    })],
  },
  {
    id: "h-pepe", asunto: "Re: Impresora de cocina", carpeta: "BANDEJA", leida: true,
    correos: [
      recibido("Pepe García · Hamburguesería Pepe", "pepe@hamburgueseriapepe.es", 1_600, "Hola, la impresora de la cocina no imprime nada desde esta mañana."),
      enviado("pepe@hamburgueseriapepe.es", 1_560, "Hola, Pepe:\n\n¿Puedes abrir DeliFast Print y decirme qué pone junto a la impresora?\n\nUn saludo,\nCarlos Moran · DeliFast"),
      recibido("Pepe García · Hamburguesería Pepe", "pepe@hamburgueseriapepe.es", 1_500, "Pone «Sin papel». Ya lo he cambiado."),
      recibido("Pepe García · Hamburguesería Pepe", "pepe@hamburgueseriapepe.es", 1_450, "Gracias, ya imprime el ticket parcial en la cocina."),
    ],
  },
  {
    id: "h-javier", asunto: "Eliminar mi cuenta", carpeta: "BANDEJA", leida: true,
    correos: [recibido("Javier López", "javier.lopez@gmail.com", 3 * 1_440, "Quería saber si al borrar la cuenta se borran también mis pedidos antiguos.")],
  },
  {
    id: "h-ana", asunto: "Cambio de horario en Navidad", carpeta: "ARCHIVADOS", leida: true,
    correos: [recibido("Ana Torres · Pizzería Napoli", "ana@pizzerianapoli.es", 8 * 1_440, "¿Cómo pongo el negocio cerrado el día 25?")],
  },
  {
    id: "h-enviado", asunto: "DeliFast para Kebab Estambul", carpeta: "ENVIADOS", leida: true,
    correos: [enviado("hola@kebabestambul.es", 2 * 1_440, "Hola:\n\nTe escribo para contarte cómo funciona DeliFast para negocios con reparto propio.\n\nUn saludo,\nCarlos Moran · DeliFast")],
  },
];

/** La otra persona de la conversación: el último remitente o, si solo hay enviados, el destinatario. */
function otraPersona(h: Hilo): { nombre: string; correo: string } {
  const ultimoRecibido = [...h.correos].reverse().find((c) => c.recibido);
  if (ultimoRecibido) return { nombre: ultimoRecibido.nombre, correo: ultimoRecibido.correo };
  const para = h.correos[0]!.para[0]!;
  return { nombre: para, correo: para };
}

function resumen(h: Hilo): ConversacionResumen {
  const ultimo = h.correos.at(-1)!;
  return {
    id: h.id, asunto: h.asunto, ...otraPersona(h), numeroCorreos: h.correos.length, leida: h.leida,
    tieneAdjuntos: ultimo.adjuntos.length > 0, carpeta: h.carpeta, ultimaActividad: ultimo.fecha,
  };
}

const porActividad = (a: Hilo, b: Hilo) => b.correos.at(-1)!.fecha.localeCompare(a.correos.at(-1)!.fecha);
const noLeidas = () => hilos.filter((h) => h.carpeta === "BANDEJA" && !h.leida).length;

/** El texto que llega al backend se convierte en el correo enviado (sin la plantilla HTML). */
function textoEnviado(cuerpo: { saludo?: string | null; mensaje: string; firma: string }): string {
  return [cuerpo.saludo?.trim(), cuerpo.mensaje.trim(), `Un saludo,\n${cuerpo.firma.trim()} · DeliFast`].filter(Boolean).join("\n\n");
}

function validar(cuerpo: { mensaje?: string; firma?: string }, extra: string[] = []): string[] {
  const errores = [...extra];
  if (!cuerpo.mensaje?.trim()) errores.push("mensaje: no puede estar vacío");
  if (!cuerpo.firma?.trim()) errores.push("firma: no puede estar vacía");
  return errores;
}

export async function responderSoporte(request: Request, ruta: string, url: URL, json: Respuesta, problema: RespuestaProblema): Promise<Response | undefined> {
  const id = decodeURIComponent(url.pathname.split("/")[4] ?? "");
  const hilo = hilos.find((h) => h.id === id);

  switch (ruta) {
    case "GET /admin/soporte/no-leidas":
      return json({ total: noLeidas(), actualizadoEn: new Date().toISOString() });

    case "GET /admin/soporte/conversaciones": {
      const texto = url.searchParams.get("texto")?.trim().toLowerCase();
      const carpeta = (url.searchParams.get("carpeta") ?? "BANDEJA") as CarpetaSoporte;
      const lista = texto
        ? hilos.filter((h) => [h.asunto, ...h.correos.flatMap((c) => [c.nombre, c.correo, c.texto ?? ""])].some((t) => t.toLowerCase().includes(texto)))
        : hilos.filter((h) => h.carpeta === carpeta);
      return json({ contenido: [...lista].sort(porActividad).map(resumen), siguiente: null });
    }

    case "GET /admin/soporte/conversaciones/{id}": {
      if (!hilo) return problema(404, "No existe esa conversación");
      return json({ id: hilo.id, asunto: hilo.asunto, carpeta: hilo.carpeta, leida: hilo.leida, correos: hilo.correos } satisfies ConversacionDetalle);
    }

    case "PATCH /admin/soporte/conversaciones/{id}": {
      if (!hilo) return problema(404, "No existe esa conversación");
      const cambio = (await request.json()) as { leida?: boolean | null; carpeta?: CarpetaSoporte | null };
      if (cambio.carpeta && cambio.carpeta !== "BANDEJA" && cambio.carpeta !== "ARCHIVADOS")
        return problema(422, "Solo se puede mover a la bandeja o a archivados.");
      if (cambio.leida != null) hilo.leida = cambio.leida;
      if (cambio.carpeta) hilo.carpeta = cambio.carpeta;
      return new Response(null, { status: 204 });
    }

    case "POST /admin/soporte/conversaciones/{id}/respuestas": {
      if (!hilo) return problema(404, "No existe esa conversación");
      const cuerpo = (await request.json()) as { saludo?: string | null; mensaje: string; firma: string };
      const errores = validar(cuerpo);
      if (errores.length) return problema(400, "Datos de entrada no válidos", { errores });
      if (cuerpo.mensaje.includes("#limite")) return problema(429, LIMITE);
      const correo = enviado(otraPersona(hilo).correo, 0, textoEnviado(cuerpo));
      hilo.correos.push(correo);
      hilo.leida = true;
      return json({ correoId: correo.id }, 201);
    }

    case "POST /admin/soporte/correos": {
      const cuerpo = (await request.json()) as { para?: string; asunto?: string; saludo?: string | null; mensaje: string; firma: string };
      const extra: string[] = [];
      if (!cuerpo.para || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cuerpo.para)) extra.push("para: debe ser un correo válido");
      if (!cuerpo.asunto?.trim()) extra.push("asunto: no puede estar vacío");
      const errores = validar(cuerpo, extra);
      if (errores.length) return problema(400, "Datos de entrada no válidos", { errores });
      if (cuerpo.mensaje.includes("#limite")) return problema(429, LIMITE);
      const correo = enviado(cuerpo.para!, 0, textoEnviado(cuerpo));
      hilos.push({ id: `h-${siguienteId++}`, asunto: cuerpo.asunto!.trim(), carpeta: "ENVIADOS", leida: true, correos: [correo] });
      return json({ correoId: correo.id }, 201);
    }
  }
  return undefined;
}
