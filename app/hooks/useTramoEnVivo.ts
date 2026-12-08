import { useEffect, useRef, useState } from "react";
import { mensajeDeError } from "@nucleo/api/errores";
import { obtenerTramoEnVivo } from "@nucleo/api/lineasApi";
import { USE_MOCKS } from "@nucleo/config";
import { aplicarEvento, claveDe, claveDeEvento, crearSuscripcionTramo, type EventoTramo, type FuenteTramos, type UbicacionEnVivo } from "@nucleo/mapa/tramoEnVivo";
import { crearSimuladorTramos } from "@nucleo/realtime/simuladorTramos";
import { conectarSocket, dejarTramos, escucharTramos } from "@nucleo/realtime/socket";
import type { Tramo, TramoEnVivo, UnidadEnVivo } from "@nucleo/types/lineas";

export interface TramoElegido {
  lineaCodigo: number;
  tramoCodigo: number;
}

interface Opciones {
  /** Token de la sesión: arma el socket real. */
  token: string | null;
  /** false con la pantalla sin foco: deja de escuchar el tramo (y el simulador se detiene). */
  activo: boolean;
}

// Cada cuánto se recalculan «sale en N min» y «sin señal» aunque no llegue nada.
const RELOJ_MS = 30_000;
// Paso del simulador de los mocks.
const PASO_SIMULADOR_MS = 3_000;

/**
 * El tramo abierto en Inicio (plan v3, Etapa 3): `GET /lineas/:l/tramos/:t/en-vivo` al elegirlo y
 * `tramo:escuchar`/`tramo:dejar` al cambiar. Aplica `unidad:ubicacion`, `unidad:estado` y `tramo:actualizado`.
 * Con mocks, los eventos los genera el simulador de la Etapa 1.
 */
export function useTramoEnVivo(elegido: TramoElegido | null, { token, activo }: Opciones) {
  const [vivo, setVivo] = useState<TramoEnVivo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [ahora, setAhora] = useState(() => Date.now());
  const [intento, setIntento] = useState(0);

  const clave = elegido ? claveDe(elegido.lineaCodigo, elegido.tramoCodigo) : null;
  const claveRef = useRef(clave);
  claveRef.current = clave;

  // Los eventos que llegan tarde de un tramo que ya no está abierto se descartan.
  const recibir = useRef((evento: EventoTramo) => {
    setVivo((prev) => {
      if (!prev || claveDeEvento(evento, prev.linea.codigo) !== claveRef.current) return prev;
      return aplicarEvento(prev, evento);
    });
  }).current;

  // Fuente de eventos: el simulador con mocks, el socket real sin ellos. Una por montaje.
  const fuente = useRef<(FuenteTramos & { detener(): void; arrancar(): void }) | null>(null);
  if (!fuente.current) fuente.current = USE_MOCKS ? fuenteSimulada(recibir) : fuenteSocket();
  const suscripcion = useRef(crearSuscripcionTramo(fuente.current)).current;

  // Socket real: escucha los eventos mientras haya sesión.
  useEffect(() => {
    if (USE_MOCKS || !token) return;
    const socket = conectarSocket(token);
    if (!socket) return;
    const ubicacion = (datos: UbicacionEnVivo) => recibir({ nombre: "unidad:ubicacion", datos });
    const estado = (datos: UnidadEnVivo) => recibir({ nombre: "unidad:estado", datos });
    const actualizado = (datos: Tramo) => recibir({ nombre: "tramo:actualizado", datos });
    socket.on("unidad:ubicacion", ubicacion);
    socket.on("unidad:estado", estado);
    socket.on("tramo:actualizado", actualizado);
    return () => {
      socket.off("unidad:ubicacion", ubicacion);
      socket.off("unidad:estado", estado);
      socket.off("tramo:actualizado", actualizado);
    };
  }, [token, recibir]);

  // Al elegir otro tramo: primero se deja el anterior, luego se pide la foto y se escucha el nuevo.
  useEffect(() => {
    const escuchar = activo ? clave : null;
    suscripcion.cambiar(escuchar);
    if (!elegido || !activo) return;

    let vigente = true;
    setCargando(true);
    setError(null);
    obtenerTramoEnVivo(elegido.lineaCodigo, elegido.tramoCodigo)
      .then((datos) => {
        if (!vigente) return;
        setVivo(datos);
        setAhora(Date.now());
      })
      .catch((e) => vigente && setError(mensajeDeError(e, "No se pudo cargar el tramo")))
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
    // `elegido` se identifica por su clave.
  }, [clave, activo, intento, suscripcion]);

  // Simulador y reloj solo con la pantalla enfocada.
  useEffect(() => {
    if (!activo) return;
    fuente.current?.arrancar();
    const reloj = setInterval(() => setAhora(Date.now()), RELOJ_MS);
    return () => {
      clearInterval(reloj);
      fuente.current?.detener();
    };
  }, [activo]);

  // Al desmontar: deja el tramo.
  useEffect(() => () => suscripcion.cambiar(null), [suscripcion]);

  // Al cambiar de tramo, lo del anterior no se muestra ni un render mientras carga el nuevo
  // (el mapa encuadraría sus unidades en vez del recorrido nuevo).
  const actual = vivo && claveDe(vivo.linea.codigo, vivo.tramo.codigo) === clave ? vivo : null;

  return { vivo: actual, error, cargando, ahora, recargar: () => setIntento((n) => n + 1) };
}

function fuenteSocket(): FuenteTramos & { detener(): void; arrancar(): void } {
  return { escuchar: escucharTramos, dejar: dejarTramos, detener() {}, arrancar() {} };
}

function fuenteSimulada(recibir: (e: EventoTramo) => void): FuenteTramos & { detener(): void; arrancar(): void } {
  const simulador = crearSimuladorTramos(recibir);
  let reloj: ReturnType<typeof setInterval> | null = null;
  return {
    escuchar: simulador.escuchar,
    dejar: simulador.dejar,
    arrancar() {
      if (!reloj) reloj = setInterval(() => simulador.avanzar(), PASO_SIMULADOR_MS);
    },
    detener() {
      if (reloj) clearInterval(reloj);
      reloj = null;
    },
  };
}
