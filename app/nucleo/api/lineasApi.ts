import { USE_MOCKS } from "@nucleo/config";
import { lineasMock, tarifasMock, tramoEnVivoMock, unidadesEnVivoMock } from "@nucleo/mocks/v3/lineas";
import type { Linea, TramoEnVivo, UnidadEnVivo } from "@nucleo/types/lineas";
import type { Tabulador } from "@nucleo/types/paquete";
import { api } from "./client";

export async function obtenerLineas(): Promise<Linea[]> {
  return USE_MOCKS ? lineasMock() : (await api.get<Linea[]>("/lineas")).data;
}

export async function obtenerTarifas(): Promise<{ tabulador: Tabulador; proximo: Tabulador | null }> {
  if (USE_MOCKS) return tarifasMock();
  return (await api.get<{ tabulador: Tabulador; proximo: Tabulador | null }>("/publico/tarifas")).data;
}

export async function obtenerTramoEnVivo(linea: number, tramo: number): Promise<TramoEnVivo> {
  if (!USE_MOCKS) return (await api.get<TramoEnVivo>(`/lineas/${linea}/tramos/${tramo}/en-vivo`)).data;
  const resultado = tramoEnVivoMock(linea, tramo);
  if (resultado) return resultado;
  throw { response: { status: 404, data: { error: { codigo: "NO_ENCONTRADO", mensaje: "No se encontr? el tramo." } } } };
}

export async function obtenerUnidadesEnVivo(tramos?: string[]): Promise<UnidadEnVivo[]> {
  const filtro = tramos?.length ? tramos : undefined;
  if (USE_MOCKS) return unidadesEnVivoMock().filter((u) => !filtro || filtro.includes(`${u.lineaCodigo}-${u.tramoCodigo}`));
  return (await api.get<UnidadEnVivo[]>("/mapa/unidades", { params: { tramos: filtro?.join(",") } })).data;
}
