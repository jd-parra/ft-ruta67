import { test } from "node:test";
import assert from "node:assert/strict";
import type { Parada, Recorrido } from "../types/mapa";
import type { Linea, Tramo } from "../types/paquete";
import { paradasDeLinea, recorridosVisibles, trazosDeLinea } from "./recorridos";

const parada = (id: string, sentido: "ida" | "vuelta", extra: Partial<Parada> = {}): Parada => ({
  id, sentido, orden: 1, nombre: id, lat: 8.6, lng: -71.15, tipo: "fija", ...extra,
});
const recorrido = (sentido: "ida" | "vuelta", hasta: string, paradas: Parada[]): Recorrido => ({
  sentido, desde: sentido === "ida" ? "Centro" : "Ejido", hasta, paradas,
  trazo: [[8.59, -71.15], [8.55, -71.24]],
});
const base: Tramo = { id: "t-3-1", codigo: 1, nombre: "Centro – Ejido", km: 9, tarifaCompleta: 28000, frecuencia: 0 };
const linea = (tramos: Tramo[], color?: string): Linea => ({ id: "l-3", codigo: 3, nombre: "Mérida – Ejido", tipo: "suburbana", tramos, color });

test("backend v2: el trazo único se dibuja como ida", () => {
  const t = { ...base, trazo: [[8.59, -71.15], [8.55, -71.24]] as [number, number][] };
  assert.deepEqual(recorridosVisibles(t).map((r) => r.sentido), ["ida"]);
  assert.equal(trazosDeLinea(linea([t]))[0].hacia, undefined);
  assert.deepEqual(trazosDeLinea(linea([{ ...base, trazo: [[8.59, -71.15]] }])), [], "un solo punto no es un trazo");
});

test("vuelta igual a la ida: un trazo y solo las paradas de la ida, más las provisionales de la vuelta", () => {
  const t: Tramo = {
    ...base,
    vueltaIgualIda: true,
    recorridos: {
      ida: recorrido("ida", "Ejido", [parada("i1", "ida"), parada("i2", "ida")]),
      vuelta: recorrido("vuelta", "Centro", [
        parada("v1", "vuelta"),
        parada("v2", "vuelta", { tipo: "provisional", provisional: { motivo: "Choque", hasta: "2026-12-02T20:00:00Z", creadaPor: "chofer" } }),
        parada("v3", "vuelta", { suspendida: { motivo: "Obra", hasta: "2026-12-02T22:00:00Z" } }),
      ]),
    },
  };
  const trazos = trazosDeLinea(linea([t], "#0E7490"));
  assert.equal(trazos.length, 1);
  assert.equal(trazos[0].hacia, "Ejido");
  assert.equal(trazos[0].color, "#0E7490", "sin color propio, el de la línea");
  assert.deepEqual(paradasDeLinea(linea([t])).map((p) => p.id), ["i1", "i2", "v2", "v3"]);
});

test("vuelta distinta: los dos trazos y todas las paradas, sin repetir las compartidas entre tramos", () => {
  const t: Tramo = {
    ...base,
    color: "#C2410C",
    vueltaIgualIda: false,
    recorridos: { ida: recorrido("ida", "Ejido", [parada("i1", "ida")]), vuelta: recorrido("vuelta", "Centro", [parada("v1", "vuelta")]) },
  };
  const otro: Tramo = { ...t, id: "t-3-2", codigo: 2, nombre: "Centro – La Parroquia" };
  const trazos = trazosDeLinea(linea([t]));
  assert.deepEqual(trazos.map((x) => [x.sentido, x.hacia, x.color]), [["ida", "Ejido", "#C2410C"], ["vuelta", "Centro", "#C2410C"]]);
  assert.deepEqual(paradasDeLinea(linea([t, otro])).map((p) => p.id), ["i1", "v1"]);
});
