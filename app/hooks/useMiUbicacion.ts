import { useCallback, useState } from "react";
import { requireOptionalNativeModule } from "expo";
import { useFocusEffect } from "@react-navigation/native";

// Igual que useTurno: un APK sin expo-location no trae el GPS y la librería no se debe importar.
const gpsDisponible = requireOptionalNativeModule("ExpoLocation") != null;
const cargarLocation = (): typeof import("expo-location") => require("expo-location");

/** Ubicación del teléfono mientras la pantalla está enfocada (para el punto azul del mapa). null si no hay permiso. */
export function useMiUbicacion() {
  return useEstadoMiUbicacion(false).ubicacion;
}

export function useEstadoMiUbicacion(mostrarEstado = true, pedirAlTocar = false) {
  const [ubicacion, setUbicacion] = useState<{ lat: number; lng: number } | null>(null);
  const [estado, setEstado] = useState<"buscando" | "sinPermiso" | "sinPosicion" | "lista" | "noDisponible">(
    gpsDisponible ? "buscando" : "noDisponible",
  );
  const [intento, setIntento] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (!gpsDisponible) return;
      const Location = cargarLocation();
      let cancelado = false;
      let sub: { remove(): void } | null = null;
      let espera: ReturnType<typeof setTimeout> | undefined;

      if (mostrarEstado) {
        setUbicacion(null);
        setEstado("buscando");
      }
      (async () => {
        const { granted } = pedirAlTocar && !intento
          ? await Location.getForegroundPermissionsAsync()
          : await Location.requestForegroundPermissionsAsync();
        if (cancelado) return;
        if (!granted) {
          if (mostrarEstado) setEstado("sinPermiso");
          return;
        }
        if (mostrarEstado) {
          espera = setTimeout(() => {
            if (!cancelado) setEstado("sinPosicion");
          }, 10000);
        }
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 10, timeInterval: 5000 },
          (p) => {
            if (cancelado) return;
            clearTimeout(espera);
            setUbicacion({ lat: p.coords.latitude, lng: p.coords.longitude });
            if (mostrarEstado) setEstado("lista");
          }
        );
        if (cancelado) sub.remove();
      })().catch(() => {
        if (cancelado || !mostrarEstado) return;
        clearTimeout(espera);
        setUbicacion(null);
        setEstado("sinPosicion");
      });

      return () => {
        cancelado = true;
        clearTimeout(espera);
        sub?.remove();
      };
    }, [intento, mostrarEstado, pedirAlTocar])
  );

  return { ubicacion, estado, reintentar: () => setIntento((n) => n + 1) };
}
