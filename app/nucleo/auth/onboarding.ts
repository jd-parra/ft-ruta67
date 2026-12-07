import type { DatosPerfil, Onboarding, PasoOnboarding, SesionV3 } from "../types/authV3";
import type { Linea, TramoGuardado } from "../types/lineas";

export const siguientePaso = (onboarding?: Onboarding) =>
  onboarding?.pasos.find((paso): paso is typeof paso & { id: Exclude<PasoOnboarding, "telefono"> } =>
    paso.estado === "pendiente" && paso.id !== "telefono",
  );

export function resolverPasoMock(
  sesion: SesionV3,
  id: PasoOnboarding,
  estado: "listo" | "omitido",
  perfil?: DatosPerfil,
  tramos?: TramoGuardado[],
): SesionV3 {
  const paso = sesion.usuario.onboarding?.pasos.find((p) => p.id === id);
  if (!paso || paso.estado !== "pendiente" || (paso.obligatorio && estado === "omitido")) {
    throw new Error("Este paso no se puede completar de esa forma.");
  }
  const pasos = sesion.usuario.onboarding!.pasos.map((p) => p.id === id ? { ...p, estado } : p);
  const ubicacion = perfil?.ubicacion;
  const redondear = (n: number) => Number(n.toFixed(3));
  return {
    ...sesion,
    tramosMock: tramos ?? sesion.tramosMock,
    usuario: {
      ...sesion.usuario,
      ...perfil,
      ...(ubicacion && { ubicacion: { lat: redondear(ubicacion.lat), lng: redondear(ubicacion.lng) } }),
      onboarding: { completo: !pasos.some((p) => p.obligatorio && p.estado === "pendiente"), pasos },
    },
  };
}

export function sugerirTramos(lineas: Linea[], ubicacion: SesionV3["usuario"]["ubicacion"]) {
  return lineas.flatMap((linea) => linea.tramos.map((tramo) => ({ linea, tramo }))).map((opcion) => {
    let distancia = Infinity;
    if (ubicacion) {
      const escalaLng = Math.cos(ubicacion.lat * Math.PI / 180);
      for (const { trazo, paradas } of Object.values(opcion.tramo.recorridos)) {
        const puntos = trazo ?? paradas.map(({ lat, lng }): [number, number] => [lat, lng]);
        for (let i = 0; i < puntos.length; i++) {
          const [lat1, lng1] = puntos[i];
          const [lat2, lng2] = puntos[i + 1] ?? puntos[i];
          const x = (lng1 - ubicacion.lng) * escalaLng;
          const y = lat1 - ubicacion.lat;
          const dx = (lng2 - lng1) * escalaLng;
          const dy = lat2 - lat1;
          const largo2 = dx * dx + dy * dy;
          const t = largo2 ? Math.max(0, Math.min(1, -(x * dx + y * dy) / largo2)) : 0;
          distancia = Math.min(distancia, Math.hypot(x + t * dx, y + t * dy));
        }
      }
    }
    return { ...opcion, distancia };
  }).sort((a, b) => (a.distancia === b.distancia ? 0 : a.distancia - b.distancia));
}
