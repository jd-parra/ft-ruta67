import { ordenarOpciones, vaHaciaDestino } from "../../mapa/destino";
import { distanciaM, proyectarEnTrazo } from "../../mapa/geo";
import type { Linea } from "../../types/lineas";
import type { Punto } from "../../types/mapa";
import type { LugarBuscado, OpcionDestino, ResultadoDestino } from "../../types/pasajero";
import { lineasMock, unidadesEnVivoMock } from "./lineas";

// ---- Backend simulado de «¿A dónde vas?» (contrato v3 §8.3 y §9) ----
// Las direcciones de Nominatim las resuelve el backend (§9.1): aquí van unas pocas fijas, y la app nunca
// llama a Nominatim. El destino sigue las reglas de §9.2 sobre las líneas y unidades de los mocks.

/** «Exactos»: tramos que pasan a menos de 400 m del destino (§9.2). */
export const RADIO_EXACTO_M = 400;
const MAX_CERCANOS = 5;

// Lo que devolvería Nominatim (fuente "mapa"). «Hospital» cae sobre los tramos de la línea 3 (exactos, con
// unidades); «La Pedregosa» no tiene ningún tramo a menos de 400 m (solo cercanos).
const DIRECCIONES: Omit<LugarBuscado, "fuente">[] = [
  { nombre: "Hospital Universitario de Los Andes", direccion: "Av. 16 de Septiembre, Mérida", lat: 8.5845, lng: -71.1575 },
  { nombre: "Plaza Bolívar de Ejido", direccion: "Ejido, Campo Elías", lat: 8.5465, lng: -71.2395 },
  { nombre: "Aeropuerto Alberto Carnevalli", direccion: "Av. Urdaneta, Mérida", lat: 8.582, lng: -71.161 },
  { nombre: "Teleférico Mukumbarí", direccion: "Plaza Las Heroínas, Mérida", lat: 8.5925, lng: -71.1505 },
  { nombre: "Mirador de La Pedregosa", direccion: "La Pedregosa Alta, Mérida", lat: 8.592, lng: -71.192 },
];

const normal = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** GET /lugares/buscar?q=: primero las paradas (por nombre), luego las direcciones. */
export function buscarLugaresMock(q: string, ahora = Date.now()): LugarBuscado[] {
  const consulta = normal(q);
  if (consulta.length < 2) return [];
  const paradas = new Map<string, LugarBuscado>();
  for (const linea of lineasMock(ahora)) {
    for (const tramo of linea.tramos) {
      for (const p of [...tramo.recorridos.ida.paradas, ...tramo.recorridos.vuelta.paradas]) {
        if (p.tipo !== "fija" || paradas.has(normal(p.nombre)) || !normal(p.nombre).includes(consulta)) continue;
        paradas.set(normal(p.nombre), { nombre: p.nombre, direccion: `Parada · ${linea.nombre}`, lat: p.lat, lng: p.lng, fuente: "parada" });
      }
    }
  }
  const direcciones = DIRECCIONES
    .filter((d) => normal(`${d.nombre} ${d.direccion}`).includes(consulta))
    .map((d): LugarBuscado => ({ ...d, fuente: "mapa" }));
  return [...paradas.values(), ...direcciones].slice(0, 10);
}

interface Candidata {
  opcion: OpcionDestino;
  distanciaTrazoM: number;
}

/**
 * GET /destino (§9.2). Para cada tramo y sentido: qué tan cerca pasa del destino, la parada más cercana
 * (`bajarseEn`) y las unidades que van en ese sentido y todavía no pasaron. Con origen, el tramo tiene que
 * pasar también cerca del origen y el origen tiene que quedar antes del destino.
 */
export function destinoMock(destino: Punto, origen: Punto | null = null, ahora = Date.now(), lineas: Linea[] = lineasMock(ahora)): ResultadoDestino {
  const unidades = unidadesEnVivoMock(ahora);
  const candidatas: Candidata[] = [];
  for (const linea of lineas) {
    for (const tramo of linea.tramos) {
      for (const sentido of ["ida", "vuelta"] as const) {
        const recorrido = tramo.recorridos[sentido];
        const trazo = recorrido.trazo;
        if (!trazo || trazo.length < 2) continue;
        const enDestino = proyectarEnTrazo(destino, trazo);
        if (origen) {
          const enOrigen = proyectarEnTrazo(origen, trazo);
          if (enOrigen.distanciaM > RADIO_EXACTO_M || enOrigen.avanceM >= enDestino.avanceM) continue;
        }
        // Las paradas de hoy: una fija suspendida no sirve para bajarse.
        const bajarseEn = recorrido.paradas
          .filter((p) => !p.suspendida)
          .reduce<(typeof recorrido.paradas)[number] | null>((mejor, p) => (!mejor || distanciaM(p, destino) < distanciaM(mejor, destino) ? p : mejor), null);
        candidatas.push({
          distanciaTrazoM: enDestino.distanciaM,
          opcion: {
            linea: { codigo: linea.codigo, nombre: linea.nombre, color: linea.color },
            tramo: { codigo: tramo.codigo, nombre: tramo.nombre, precios: { ...tramo.precios } },
            sentido,
            hacia: recorrido.hasta,
            bajarseEn,
            distanciaDestinoM: Math.round(bajarseEn ? distanciaM(bajarseEn, destino) : enDestino.distanciaM),
            unidades: unidades.filter((u) => u.lineaCodigo === linea.codigo && u.tramoCodigo === tramo.codigo && vaHaciaDestino(u, sentido, trazo, destino)),
          },
        });
      }
    }
  }
  const exactos = candidatas.filter((c) => c.distanciaTrazoM <= RADIO_EXACTO_M).map((c) => c.opcion);
  if (exactos.length) return { exactos: ordenarOpciones(exactos), cercanos: [] };
  const cercanos = [...candidatas].sort((a, b) => a.distanciaTrazoM - b.distanciaTrazoM).slice(0, MAX_CERCANOS).map((c) => c.opcion);
  return { exactos: [], cercanos: ordenarOpciones(cercanos) };
}
