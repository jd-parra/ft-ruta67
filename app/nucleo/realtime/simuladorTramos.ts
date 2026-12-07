import { lineasMock, unidadesEnVivoMock } from "../mocks/v3/lineas";
import type { UnidadEnVivo } from "../types/lineas";

type UbicacionSimulada = Pick<UnidadEnVivo, "unidadCodigo" | "placa" | "lineaCodigo"> & {
  tramoCodigo: number;
  sentido: "ida" | "vuelta";
  hacia: string;
  estado: "en_ruta";
  lat: number;
  lng: number;
  actualizadoEn: string;
};

export type EventoTramoSimulado =
  | { nombre: "unidad:ubicacion"; datos: UbicacionSimulada }
  | { nombre: "unidad:estado"; datos: UnidadEnVivo };

export function crearSimuladorTramos(
  enviar: (evento: EventoTramoSimulado) => void,
  ahora = Date.now(),
  unidades = unidadesEnVivoMock(ahora),
) {
  const tramos = new Set<string>();
  const lineas = lineasMock(ahora);
  const pendientes = new Set<string>();
  let paso = 0;

  return {
    escuchar(claves: string[]) {
      for (const clave of claves) {
        if (tramos.size >= 20) break;
        if (tramos.has(clave)) continue;
        tramos.add(clave);
        pendientes.add(clave);
      }
    },
    dejar(claves: string[]) {
      for (const clave of claves) {
        tramos.delete(clave);
        pendientes.delete(clave);
      }
    },
    avanzar(tiempo = Date.now()) {
      paso += 1;
      for (const unidad of unidades) {
        const { unidadCodigo, placa, lineaCodigo, tramoCodigo, sentido, ubicacion } = unidad;
        const clave = `${lineaCodigo}-${tramoCodigo}`;
        if (tramoCodigo === null || sentido === null || !tramos.has(clave)) continue;

        // El primer paso tambi?n entrega el estado inicial a quien se acaba de suscribir.
        if (pendientes.has(clave)) enviar({ nombre: "unidad:estado", datos: unidad });
        if (!ubicacion || unidad.estado !== "en_ruta") continue;
        const linea = lineas.find((l) => l.codigo === lineaCodigo);
        const recorrido = linea?.tramos.find((t) => t.codigo === tramoCodigo)?.recorridos[sentido];
        const trazo = recorrido?.trazo;
        if (!trazo || trazo.length < 2) continue;

        const cursor = (paso / 8) % (trazo.length - 1);
        const indice = Math.floor(cursor);
        const fraccion = cursor - indice;
        const [lat1, lng1] = trazo[indice];
        const [lat2, lng2] = trazo[indice + 1];
        enviar({
          nombre: "unidad:ubicacion",
          datos: {
            unidadCodigo, placa, lineaCodigo, tramoCodigo, sentido, hacia: recorrido.hasta, estado: "en_ruta",
            lat: lat1 + (lat2 - lat1) * fraccion, lng: lng1 + (lng2 - lng1) * fraccion,
            actualizadoEn: new Date(tiempo).toISOString(),
          },
        });
      }
      pendientes.clear();
    },
  };
}
