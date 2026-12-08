import { requireOptionalNativeModule } from "expo";
import { USE_MOCKS } from "@nucleo/config";
import type { Punto } from "@nucleo/types/mapa";

/** Con mocks no se pide el GPS: la ubicación de prueba es el centro de Mérida (el mismo de MapaUnidades). */
export const UBICACION_PRUEBA: Punto = { lat: 8.5897, lng: -71.1561 };

/**
 * La ubicación del teléfono una vez (Perfil, «desde mi ubicación»). Lanza un `Error` con un mensaje
 * para el usuario si no hay GPS en este build o no dio el permiso.
 */
export async function ubicacionActual(): Promise<Punto> {
  if (USE_MOCKS) return UBICACION_PRUEBA;
  if (!requireOptionalNativeModule("ExpoLocation")) throw new Error("El GPS no está disponible en esta versión.");
  const gps: typeof import("expo-location") = require("expo-location");
  const permiso = await gps.requestForegroundPermissionsAsync();
  if (!permiso.granted) throw new Error("Sin permiso de ubicación. Puedes poner el pin en el mapa.");
  const { coords } = await gps.getCurrentPositionAsync({ accuracy: gps.Accuracy.Balanced });
  return { lat: coords.latitude, lng: coords.longitude };
}
