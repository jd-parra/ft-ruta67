import { USE_MOCKS } from "@nucleo/config";
import { actualizarPerfilMock } from "@nucleo/mocks/v3/pasajero";
import type { DatosPerfil, Onboarding, PasoOnboarding, Usuario } from "@nucleo/types/authV3";
import { api } from "./client";

export async function obtenerPerfil(token: string): Promise<Usuario> {
  return (await api.get<Usuario>("/me", { headers: { Authorization: `Bearer ${token}` } })).data;
}

export { guardarTramos } from "./tramosApi";

export async function obtenerOnboarding(): Promise<Onboarding> {
  return (await api.get<Onboarding>("/me/onboarding")).data;
}

/** PATCH /me (§8.1). Teléfono repetido → `409 CONFLICTO`. */
export async function actualizarPerfil(datos: DatosPerfil): Promise<Usuario> {
  if (USE_MOCKS) return actualizarPerfilMock(datos);
  return (await api.patch<Usuario>("/me", datos)).data;
}

export async function omitirPaso(paso: PasoOnboarding): Promise<Onboarding> {
  return (await api.post<Onboarding>("/me/onboarding/omitir", { paso })).data;
}
