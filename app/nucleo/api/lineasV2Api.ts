import { USE_MOCKS } from "@nucleo/config";
import { LINEAS_MOCK } from "@nucleo/mocks/lineasV2";
import type { Linea } from "@nucleo/types/paquete";
import { api } from "./client";

/** GET /lineas: para mostrar el nombre de la línea y del tramo en el historial. */
export async function obtenerLineas(): Promise<Linea[]> {
  if (USE_MOCKS) return LINEAS_MOCK;
  return (await api.get<Linea[]>("/lineas")).data;
}
