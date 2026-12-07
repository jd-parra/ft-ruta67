import type { DatosPerfil, Onboarding, PasoOnboarding, Usuario } from "@nucleo/types/authV3";
import type { TramoGuardado } from "@nucleo/types/lineas";
import { api } from "./client";

export async function obtenerOnboarding(): Promise<Onboarding> {
  return (await api.get<Onboarding>("/me/onboarding")).data;
}

export async function actualizarPerfil(datos: DatosPerfil): Promise<Usuario> {
  return (await api.patch<Usuario>("/me", datos)).data;
}

export async function omitirPaso(paso: PasoOnboarding): Promise<Onboarding> {
  return (await api.post<Onboarding>("/me/onboarding/omitir", { paso })).data;
}

export async function guardarTramos(tramos: TramoGuardado[]): Promise<void> {
  await api.put("/me/tramos", { tramos });
}
