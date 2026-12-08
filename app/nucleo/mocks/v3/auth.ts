import type { Onboarding, SesionGoogle, Usuario } from "../../types/authV3";
import { PERMISOS_MOCK, UNIDAD_MOCK } from "./chofer";
import { idMock } from "./lineas";

export type CuentaMock =
  | "pasajeroNuevo" | "pasajeroCompleto" | "chofer" | "choferSinUnidad" | "recolector" | "recolectorSinUnidad" | "pasajeroConTramos";

const CUENTAS: CuentaMock[] = ["pasajeroNuevo", "pasajeroCompleto", "chofer", "choferSinUnidad", "recolector", "recolectorSinUnidad", "pasajeroConTramos"];

/** Id del usuario de cada cuenta de prueba (el backend simulado del pasajero lo usa para sus tramos guardados). */
export const idCuentaMock = (cuenta: CuentaMock) => idMock(CUENTAS.indexOf(cuenta) + 401);

export function sesionGoogleMock(cuenta: CuentaMock): SesionGoogle {
  const nuevo = cuenta === "pasajeroNuevo";
  const chofer = cuenta === "chofer" || cuenta === "choferSinUnidad";
  const recolector = cuenta === "recolector" || cuenta === "recolectorSinUnidad";
  const codigo = CUENTAS.indexOf(cuenta) + 401;
  const usuario: Usuario = {
    id: idCuentaMock(cuenta), nombre: chofer ? "Luis Chofer" : recolector ? "Pedro Recolector" : "Ana Pasajera",
    correo: cuenta + "@example.com", fotoUrl: null, telefono: nuevo ? null : "04140000" + codigo,
    rol: chofer ? "chofer" : recolector ? "recolector" : "pasajero", categoria: "general",
    ubicacion: null, lineas: [], creadoEn: new Date().toISOString(),
  };
  if (chofer) {
    usuario.unidad = cuenta === "chofer" ? { ...UNIDAD_MOCK } : null;
    usuario.permisos = { ...PERMISOS_MOCK };
  } else if (recolector) {
    // Va en la misma unidad que el chofer de prueba: ve su turno (§8.5).
    usuario.unidad = cuenta === "recolector" ? { ...UNIDAD_MOCK } : null;
  } else {
    const pasos: Onboarding["pasos"] = [
      { id: "telefono", obligatorio: false, estado: nuevo ? "pendiente" : "listo" },
      ...(["ubicacion", "tramos", "categoria"] as const).map((id) => ({
        id, obligatorio: false, estado: nuevo ? "pendiente" : "omitido",
      } as const)),
    ];
    usuario.onboarding = { completo: !pasos.some((p) => p.obligatorio && p.estado === "pendiente"), pasos };
  }
  return { token: "mock-google-" + cuenta, usuario, nuevo };
}
