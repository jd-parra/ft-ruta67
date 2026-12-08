import type { Onboarding, SesionGoogle, Usuario } from "../../types/authV3";
import { PERMISOS_MOCK, UNIDAD_MOCK } from "./chofer";
import { idMock } from "./lineas";

export type CuentaMock = "pasajeroNuevo" | "pasajeroCompleto" | "chofer" | "choferSinUnidad";

export function sesionGoogleMock(cuenta: CuentaMock): SesionGoogle {
  const nuevo = cuenta === "pasajeroNuevo";
  const chofer = cuenta === "chofer" || cuenta === "choferSinUnidad";
  const codigo = ["pasajeroNuevo", "pasajeroCompleto", "chofer", "choferSinUnidad"].indexOf(cuenta) + 401;
  const usuario: Usuario = {
    id: idMock(codigo), nombre: chofer ? "Luis Chofer" : "Ana Pasajera",
    correo: cuenta + "@example.com", fotoUrl: null, telefono: nuevo ? null : "04140000" + codigo,
    rol: chofer ? "chofer" : "pasajero", categoria: "general",
    ubicacion: null, lineas: [], creadoEn: new Date().toISOString(),
  };
  if (chofer) {
    usuario.unidad = cuenta === "chofer" ? { ...UNIDAD_MOCK } : null;
    usuario.permisos = { ...PERMISOS_MOCK };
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
