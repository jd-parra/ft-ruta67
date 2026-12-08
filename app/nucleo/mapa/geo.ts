import type { Punto } from "../types/mapa";

// Cuentas de distancia sobre el mapa. En el backend viven en `shared/geo.js` (contrato §9.2); la app las
// usa para el destino simulado de los mocks y para saber si una unidad en vivo ya pasó por el destino.

const RADIO_TIERRA_M = 6_371_000;
const rad = (g: number) => (g * Math.PI) / 180;

/** Distancia en metros entre dos puntos (haversine). */
export function distanciaM(a: Punto, b: Punto): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * RADIO_TIERRA_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Dónde cae un punto sobre un trazo (`[lat, lng][]`, en el orden de su sentido): a cuántos metros
 * queda del trazo y cuántos metros de recorrido hay desde el inicio hasta ese lugar.
 * En distancias de una ciudad, proyectar en un plano local alcanza.
 */
export function proyectarEnTrazo(p: Punto, trazo: [number, number][]): { distanciaM: number; avanceM: number } {
  if (trazo.length === 0) return { distanciaM: Infinity, avanceM: 0 };
  const escalaLng = Math.cos(rad(p.lat));
  const aXY = ([lat, lng]: [number, number]) => [rad(lng) * escalaLng * RADIO_TIERRA_M, rad(lat) * RADIO_TIERRA_M] as const;
  const [px, py] = aXY([p.lat, p.lng]);
  let mejor = { distanciaM: Infinity, avanceM: 0 };
  let recorrido = 0;
  for (let i = 0; i < trazo.length; i++) {
    const [x1, y1] = aXY(trazo[i]);
    const [x2, y2] = aXY(trazo[i + 1] ?? trazo[i]);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const largo = Math.hypot(dx, dy);
    const t = largo ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (largo * largo))) : 0;
    const d = Math.hypot(x1 + t * dx - px, y1 + t * dy - py);
    if (d < mejor.distanciaM) mejor = { distanciaM: d, avanceM: recorrido + t * largo };
    recorrido += largo;
  }
  return mejor;
}
