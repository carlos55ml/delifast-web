"use client";

let contexto: AudioContext | undefined;

/**
 * Avisos sonoros con Web Audio, sin ficheros. El navegador solo deja sonar tras alguna
 * interacción con la página; si aún no la ha habido, el aviso se queda en el visual.
 */
function tocar(notas: { frecuencia: number; inicio: number; duracion: number }[], tipo: OscillatorType = "sine") {
  try {
    contexto ??= new AudioContext();
    if (contexto.state === "suspended") void contexto.resume();
    const ahora = contexto.currentTime;
    for (const { frecuencia, inicio, duracion } of notas) {
      const oscilador = contexto.createOscillator();
      const volumen = contexto.createGain();
      oscilador.type = tipo;
      oscilador.frequency.value = frecuencia;
      const t = ahora + inicio;
      volumen.gain.setValueAtTime(0.0001, t);
      volumen.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      volumen.gain.exponentialRampToValueAtTime(0.0001, t + duracion);
      oscilador.connect(volumen).connect(contexto.destination);
      oscilador.start(t);
      oscilador.stop(t + duracion + 0.01);
    }
  } catch {
    // Sin Web Audio: solo aviso visual.
  }
}

/** Pedido nuevo (RF-14): dos tonos cortos ascendentes. */
export function sonarAvisoPedido() {
  tocar([
    { frecuencia: 880, inicio: 0, duracion: 0.16 },
    { frecuencia: 1175, inicio: 0.18, duracion: 0.16 },
  ]);
}

/**
 * Incidencia nueva (RF-21): tres tonos descendentes, más graves y repetidos dos veces, para que
 * no se confunda con el de pedido nuevo.
 */
export function sonarAvisoIncidencia() {
  const notas = [988, 784, 659];
  tocar(
    [0, 0.75].flatMap((tanda) => notas.map((frecuencia, i) => ({ frecuencia, inicio: tanda + i * 0.16, duracion: 0.14 }))),
    "triangle",
  );
}
