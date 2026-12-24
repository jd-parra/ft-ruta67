import { API_V3, PAGOS_V2, USE_MOCKS } from "@nucleo/config";
import { unidadesMapaMock } from "@nucleo/mocks/mapa";
import type { UnidadMapa } from "@nucleo/types/mapa";
import { obtenerLineas, obtenerUnidadesEnVivo } from "./lineasApi";
import { api } from "./client";

/** GET /mapa/unidades: las que enviaron ubicación en los últimos 5 minutos. */
export async function obtenerUnidadesMapa(): Promise<UnidadMapa[]> {
  if (USE_MOCKS && PAGOS_V2) return unidadesMapaMock();
  if (API_V3) {
    const [lineas, unidades] = await Promise.all([obtenerLineas(), obtenerUnidadesEnVivo()]);
    return unidades.flatMap(({ unidadCodigo, placa, lineaCodigo, tramoCodigo, sentido, hacia, estado, ubicacion }) => {
      const linea = lineas.find((l) => l.codigo === lineaCodigo);
      return estado === "en_ruta" && ubicacion && linea
        ? [{ unidadCodigo, placa, lineaCodigo, lineaNombre: linea.nombre, tramoCodigo, sentido, hacia, ...ubicacion }]
        : [];
    });
  }
  return (await api.get<UnidadMapa[]>("/mapa/unidades")).data;
}
