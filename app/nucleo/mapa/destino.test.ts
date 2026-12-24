import assert from "node:assert/strict";
import test from "node:test";
import { buscarLugaresMock, destinoMock, RADIO_EXACTO_M } from "../mocks/v3/destino";
import { lineasMock } from "../mocks/v3/lineas";
import { crearSimuladorTramos } from "../realtime/simuladorTramos";
import type { Punto } from "../types/mapa";
import type { ResultadoDestino } from "../types/pasajero";
import { aplicarEventoDestino, opcionesDe, textoDistancia, trazoDe, tramosDelResultado } from "./destino";
import { distanciaM, proyectarEnTrazo } from "./geo";
import type { EventoTramo } from "./tramoEnVivo";

const AHORA = Date.parse("2026-12-08T12:00:00Z");
const lineas = lineasMock(AHORA);
const lugar = (q: string) => {
  const l = buscarLugaresMock(q, AHORA)[0];
  assert.ok(l, `sin resultados para ${q}`);
  return { lat: l.lat, lng: l.lng };
};
const trazo = (l: number, t: number, s: "ida" | "vuelta") => trazoDe(lineas, l, t, s);

test("geo: distancia en metros y posición a lo largo del trazo", () => {
  // 0,001° de latitud ≈ 111 m.
  assert.ok(Math.abs(distanciaM({ lat: 8.5, lng: -71.1 }, { lat: 8.501, lng: -71.1 }) - 111) < 1);
  const recta: [number, number][] = [[8.5, -71.1], [8.51, -71.1]];
  const medio = proyectarEnTrazo({ lat: 8.505, lng: -71.099 }, recta);
  assert.ok(Math.abs(medio.avanceM - 556) < 2, String(medio.avanceM));
  assert.ok(Math.abs(medio.distanciaM - 110) < 2, String(medio.distanciaM));
  assert.equal(proyectarEnTrazo({ lat: 8.49, lng: -71.1 }, recta).avanceM, 0);
});

test("buscar: primero las paradas, luego las direcciones, sin acentos ni mayúsculas", () => {
  const ejido = buscarLugaresMock("EJIDO", AHORA);
  assert.deepEqual(ejido.map((l) => [l.nombre, l.fuente]), [["Ejido", "parada"], ["Plaza Bolívar de Ejido", "mapa"]]);
  assert.deepEqual(buscarLugaresMock("mukumbari", AHORA).map((l) => l.fuente), ["mapa"]);
  assert.deepEqual(buscarLugaresMock("x", AHORA), []);
});

test("destino con exactos: tramos a menos de 400 m, con dónde bajarse, precio y las unidades que no pasaron", () => {
  const hospital = lugar("hospital");
  const r = destinoMock(hospital, null, AHORA);
  assert.equal(r.cercanos.length, 0);
  assert.ok(r.exactos.length > 0);
  for (const o of r.exactos) {
    assert.ok(proyectarEnTrazo(hospital, trazo(o.linea.codigo, o.tramo.codigo, o.sentido)!).distanciaM <= RADIO_EXACTO_M);
    assert.ok(o.bajarseEn && o.bajarseEn.sentido === o.sentido && !o.bajarseEn.suspendida);
    assert.ok(o.distanciaDestinoM > 0 && o.tramo.precios.estudiante > 0);
    assert.ok(o.unidades.every((u) => u.sentido === o.sentido && u.ubicacion && (u.estado === "en_ruta" || u.estado === "en_parada")));
  }
  // Primero los que tienen unidades en camino: Centro – Ejido de ida, con la 102 en ruta y la 104 y 105 en la parada.
  const [primera] = r.exactos;
  assert.deepEqual([primera.linea.codigo, primera.tramo.codigo, primera.sentido, primera.hacia], [3, 1, "ida", "Ejido"]);
  assert.deepEqual(primera.unidades.map((u) => u.unidadCodigo), [102, 104, 105]);
  // La 103 va de vuelta sin señal y la 106 terminó por hoy: no cuentan.
  assert.ok(r.exactos.every((o) => o.unidades.every((u) => u.unidadCodigo !== 103 && u.unidadCodigo !== 106)));
  // Sin unidades, por distancia.
  const sinUnidades = r.exactos.filter((o) => o.unidades.length === 0).map((o) => o.distanciaDestinoM);
  assert.deepEqual(sinUnidades, [...sinUnidades].sort((a, b) => a - b));
});

test("destino sin exactos: cae en cercanos, los 5 que pasan más cerca, con su distancia", () => {
  const r = destinoMock(lugar("pedregosa"), null, AHORA);
  assert.equal(r.exactos.length, 0);
  assert.equal(r.cercanos.length, 5);
  assert.ok(r.cercanos.every((o) => o.distanciaDestinoM > RADIO_EXACTO_M));
  assert.equal(opcionesDe(r), r.cercanos);
});

test("con origen: solo los tramos que pasan por el origen antes que por el destino", () => {
  const centro: Punto = { lat: 8.597, lng: -71.145 };
  const r = destinoMock(lugar("plaza bolivar de ejido"), centro, AHORA);
  assert.deepEqual(r.exactos.map((o) => `${o.linea.codigo}-${o.tramo.codigo} ${o.sentido}`), ["3-1 ida"]);
  // La ida no tiene parada fija en Ejido: la más cercana es la provisional del desvío.
  assert.deepEqual([r.exactos[0].bajarseEn?.sentido, r.exactos[0].bajarseEn?.tipo], ["ida", "provisional"]);
  // Al revés (de Ejido al Centro) la ida no sirve.
  const vuelta = destinoMock(centro, lugar("plaza bolivar de ejido"), AHORA);
  assert.ok(vuelta.exactos.every((o) => o.sentido === "vuelta"));
});

test("en vivo: las unidades del resultado se mueven con el simulador y salen al pasar el destino", () => {
  const destino = lugar("hospital");
  let r: ResultadoDestino = destinoMock(destino, null, AHORA);
  const claves = tramosDelResultado(r);
  assert.ok(claves.includes("3-1") && new Set(claves).size === claves.length);

  const eventos: EventoTramo[] = [];
  const simulador = crearSimuladorTramos((e) => eventos.push(e), AHORA);
  simulador.escuchar(claves);
  const posiciones: string[] = [];
  let salio = false;
  for (let paso = 1; paso <= 16; paso++) {
    eventos.length = 0;
    simulador.avanzar(AHORA + paso * 3000);
    for (const e of eventos) r = aplicarEventoDestino(r, e, destino, trazo);
    const u102 = r.exactos[0].unidades.find((u) => u.unidadCodigo === 102);
    if (u102) posiciones.push(`${u102.ubicacion?.lat},${u102.ubicacion?.lng}`);
    else salio = true;
  }
  assert.ok(new Set(posiciones).size > 1, "la 102 no se movió");
  assert.ok(salio, "la 102 pasó el hospital y debía salir de la lista");
  // Las que esperan en la parada siguen.
  assert.ok([104, 105].every((c) => r.exactos[0].unidades.some((u) => u.unidadCodigo === c)));
});

test("en vivo: si la unidad cambia de sentido o deja el servicio, sale; un evento ajeno no cambia nada", () => {
  const destino = lugar("hospital");
  const r = destinoMock(destino, null, AHORA);
  const u = r.exactos[0].unidades.find((x) => x.unidadCodigo === 104)!;
  const fuera = aplicarEventoDestino(r, { nombre: "unidad:estado", datos: { ...u, estado: "fuera_de_servicio" } }, destino, trazo);
  assert.ok(!fuera.exactos[0].unidades.some((x) => x.unidadCodigo === 104));
  const otroSentido = aplicarEventoDestino(r, { nombre: "unidad:estado", datos: { ...u, sentido: "vuelta", hacia: "Centro" } }, destino, trazo);
  assert.ok(!otroSentido.exactos[0].unidades.some((x) => x.unidadCodigo === 104));
  const ajeno = aplicarEventoDestino(r, { nombre: "unidad:estado", datos: { ...u, unidadCodigo: 999, lineaCodigo: 5, tramoCodigo: 7 } }, destino, trazo);
  assert.equal(ajeno, r);
});

test("textos de distancia a pie", () => {
  assert.equal(textoDistancia(347), "347 m a pie");
  assert.equal(textoDistancia(3), "3 m a pie");
  assert.equal(textoDistancia(0), "0 m a pie");
  assert.match(textoDistancia(1240), /^1[,.]2 km a pie$/);
});
