import * as SecureStore from "expo-secure-store";
import { API_V3, AUTH_GOOGLE, USE_MOCKS } from "@nucleo/config";
import type { Sesion } from "@nucleo/types/auth";
import type { SesionV3 } from "@nucleo/types/authV3";

export type SesionApp = Sesion | SesionV3;

const KEY = AUTH_GOOGLE
  ? (USE_MOCKS ? "ruta67.sesion.google.mock" : "ruta67.sesion.google")
  : API_V3 ? "ruta67.sesion.v3.telefono" : "ruta67.sesion";

export async function guardarSesion(sesion: SesionApp) {
  await SecureStore.setItemAsync(KEY, JSON.stringify(sesion));
}

export async function leerSesion(): Promise<SesionApp | null> {
  const raw = await SecureStore.getItemAsync(KEY);
  return raw ? (JSON.parse(raw) as SesionApp) : null;
}

export async function borrarSesion() {
  await SecureStore.deleteItemAsync(KEY);
}
