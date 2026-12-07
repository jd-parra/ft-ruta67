import { AUTH_GOOGLE, PAGOS_V2, USE_MOCKS } from "@nucleo/config";
import { unidadesMapaMock } from "@nucleo/mocks/mapa";
import type { UnidadMapa } from "@nucleo/types/mapa";
import { obtenerLineas, obtenerUnidadesEnVivo } from "./lineasApi";
import { api } from "./client";

/** GET /mapa/unidades: las que enviaron ubicación en los últimos 5 minutos. */
export async function obtenerUnidadesMapa(): Promise<UnidadMapa[]> {
  if (USE_MOCKS && PAGOS_V2) return unidadesMapaMock();
  if (AUTH_GOOGLE) {
    const [lineas, unidades] = await Promise.all([obtenerLineas(), obtenerUnidadesEnVivo()]);
    return unidades.flatMap(({ unidadCodigo, placa, lineaCodigo, estado, ubicacion }) => {
      const linea = lineas.find((l) => l.codigo === lineaCodigo);
      return estado === "en_ruta" && ubicacion && linea
        ? [{ unidadCodigo, placa, lineaNombre: linea.nombre, ...ubicacion }]
        : [];
    });
  }
  return (await api.get<UnidadMapa[]>("/mapa/unidades")).data;
}
