import { Platform } from "react-native";
import { GOOGLE_WEB_CLIENT_ID } from "@nucleo/config";

const cargarGoogle = (): typeof import("@react-native-google-signin/google-signin") =>
  require("@react-native-google-signin/google-signin");

let configurado = false;

export class ErrorAccesoGoogle extends Error {}

export async function obtenerIdTokenGoogle(): Promise<string | null> {
  if (Platform.OS !== "android") throw new ErrorAccesoGoogle("La prueba de Google está disponible en Android.");
  if (!GOOGLE_WEB_CLIENT_ID) throw new ErrorAccesoGoogle("Falta configurar el client ID web de Google.");

  let google: ReturnType<typeof cargarGoogle>;
  try {
    google = cargarGoogle();
  } catch {
    throw new ErrorAccesoGoogle("Instala el dev build de Android con Google Sign-In.");
  }
  const { GoogleSignin, isSuccessResponse } = google;
  if (!configurado) {
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
    configurado = true;
  }
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const respuesta = await GoogleSignin.signIn();
  if (!isSuccessResponse(respuesta)) return null;
  if (!respuesta.data.idToken) throw new ErrorAccesoGoogle("Google no devolvió el token de identidad.");
  return respuesta.data.idToken;
}

export async function salirDeGoogle() {
  if (Platform.OS === "android") await cargarGoogle().GoogleSignin.signOut();
}
