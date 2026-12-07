import { USE_MOCKS } from "@nucleo/config";
import { api } from "./client";

/** POST /ubicaciones (cada 30 s mientras está «En turno»). */
export async function enviarUbicacion(lat: number, lng: number): Promise<void> {
  if (USE_MOCKS) return;
  await api.post("/ubicaciones", { lat, lng });
}
