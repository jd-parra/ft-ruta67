import { useCallback, useEffect, useRef, useState } from "react";
import { USE_MOCKS } from "@nucleo/config";
import { aplicarEventoDestino, trazoDe, tramosDelResultado } from "@nucleo/mapa/destino";
import type { EventoTramo, UbicacionEnVivo } from "@nucleo/mapa/tramoEnVivo";
import { crearSimuladorTramos } from "@nucleo/realtime/simuladorTramos";
import { conectarSocket, dejarTramos, escucharTramos } from "@nucleo/realtime/socket";
import type { Linea, UnidadEnVivo } from "@nucleo/types/lineas";
import type { Punto } from "@nucleo/types/mapa";
import type { ResultadoDestino } from "@nucleo/types/pasajero";

interface Opciones {
  token: string | null;
  /** false con la pantalla sin foco: deja los tramos (y el simulador se detiene). */
  activo: boolean;
}

const PASO_SIMULADOR_MS = 3_000;

/**
 * Las unidades del resultado de `GET /destino`, en vivo (plan v3, Etapa 6): `tramo:escuchar` con los
 * tramos del resultado y `unidad:ubicacion`/`unidad:estado` aplicados a cada opción. Una unidad sale
 * cuando pasa el destino. Con mocks, los eventos los genera el simulador.
 */
export function useDestinoEnVivo(inicial: ResultadoDestino | null, destino: Punto | null, lineas: Linea[] | null, { token, activo }: Opciones) {
  const [vivo, setVivo] = useState(inicial);
  useEffect(() => setVivo(inicial), [inicial]);

  const contexto = useRef({ destino, lineas });
  contexto.current = { destino, lineas };

  const recibir = useCallback((evento: EventoTramo) => {
    setVivo((prev) => {
      const { destino: d, lineas: ls } = contexto.current;
      if (!prev || !d) return prev;
      return aplicarEventoDestino(prev, evento, d, (l, t, s) => (ls ? trazoDe(ls, l, t, s) : null));
    });
  }, []);

  const claves = inicial ? tramosDelResultado(inicial).join(",") : "";

  useEffect(() => {
    if (!activo || !claves) return;
    const lista = claves.split(",");
    if (USE_MOCKS) {
      const simulador = crearSimuladorTramos(recibir);
      simulador.escuchar(lista);
      const reloj = setInterval(() => simulador.avanzar(), PASO_SIMULADOR_MS);
      return () => {
        clearInterval(reloj);
        simulador.dejar(lista);
      };
    }
    const socket = token ? conectarSocket(token) : null;
    if (!socket) return;
    const ubicacion = (datos: UbicacionEnVivo) => recibir({ nombre: "unidad:ubicacion", datos });
    const estado = (datos: UnidadEnVivo) => recibir({ nombre: "unidad:estado", datos });
    socket.on("unidad:ubicacion", ubicacion);
    socket.on("unidad:estado", estado);
    escucharTramos(lista);
    return () => {
      dejarTramos(lista);
      socket.off("unidad:ubicacion", ubicacion);
      socket.off("unidad:estado", estado);
    };
  }, [activo, claves, token, recibir]);

  return vivo;
}
