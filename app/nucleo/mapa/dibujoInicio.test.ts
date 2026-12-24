import assert from "node:assert/strict";
import test from "node:test";
import { lineasMock } from "../mocks/v3/lineas";
import { dibujoDelTramo, nombresDelTramo } from "./dibujoInicio";

test("el fixture 61001/1 conserva sus extremos y las otras líneas conservan sus trazos de tres puntos", () => {
  const linea = lineasMock().find((l) => l.codigo === 3)!;
  const tramo = linea.tramos[0];
  const normal = dibujoDelTramo(linea, tramo);
  const fixture = dibujoDelTramo({ ...linea, codigo: 61001 }, tramo);

  assert.equal(normal.trazos.length, 2);
  assert.ok(normal.trazos.every((t) => t.trazo.length === 3));
  assert.deepEqual(fixture.trazos, []);
  assert.deepEqual(fixture.extremos, normal.extremos);
  assert.deepEqual(fixture.extremos.map((e) => [e.tipo, e.nombre]), [["salida", "Centro"], ["llegada", "Ejido"]]);
});

test("sin trazado, toma las paradas fijas que identifican los extremos del tramo", () => {
  const linea = lineasMock().find((l) => l.codigo === 3)!;
  const tramo = linea.tramos[1];
  const { ida, vuelta } = tramo.recorridos;
  const sinTrazado = { ...tramo, recorridos: { ida: { ...ida, trazo: null }, vuelta: { ...vuelta, trazo: null } } };
  const dibujo = dibujoDelTramo(linea, sinTrazado);

  assert.deepEqual(nombresDelTramo(sinTrazado), { origen: "Centro", destino: "La Parroquia" });
  assert.deepEqual(dibujo.extremos, dibujoDelTramo(linea, tramo).extremos);
  assert.deepEqual(dibujo.trazos, []);

  // Las paradas intermedias no se convierten en terminales.
  sinTrazado.recorridos.vuelta.paradas = [];
  assert.deepEqual(dibujoDelTramo(linea, sinTrazado).extremos.map((e) => e.tipo), ["salida"]);
});

test("al explorar un tramo por sentido se encuadran los extremos y las paradas de ese recorrido", () => {
  const linea = lineasMock().find((l) => l.codigo === 3)!;
  const tramo = linea.tramos[0];
  for (const sentido of ["ida", "vuelta"] as const) {
    const recorrido = tramo.recorridos[sentido];
    const dibujo = dibujoDelTramo(linea, tramo, sentido);
    assert.deepEqual(dibujo.extremos.map((e) => e.nombre), [recorrido.desde, recorrido.hasta]);
    assert.deepEqual(dibujo.paradas, recorrido.paradas);
    assert.deepEqual(dibujo.trazos.map((t) => [t.sentido, t.trazo]), [[sentido, recorrido.trazo]]);
    const fixture = dibujoDelTramo({ ...linea, codigo: 61001 }, tramo, sentido);
    assert.deepEqual(fixture.trazos, []);
    assert.deepEqual(fixture.extremos, dibujo.extremos);
  }
});

test("prefiere las paradas terminales y no usa extremos de otro recorrido si sus terminales son distintas", () => {
  const linea = lineasMock().find((l) => l.codigo === 3)!;
  const tramo = linea.tramos[0];
  const { ida, vuelta } = tramo.recorridos;
  const soloCatalogo = {
    ...tramo,
    recorridos: {
      ida: {
        ...ida,
        trazo: [[8.55, -71.22], [8.56, -71.23]] as [number, number][],
        paradas: dibujoDelTramo(linea, tramo, "ida").extremos.map((e, orden) => ({
          id: e.tipo, orden, nombre: e.nombre, lat: e.lat, lng: e.lng,
          tipo: "fija" as const, sentido: "ida" as const, suspendida: null, provisional: null,
        })),
      },
      vuelta: { ...vuelta, desde: "Otro origen", hasta: "Otra llegada", trazo: null, paradas: [] },
    },
  };
  assert.deepEqual(dibujoDelTramo(linea, soloCatalogo, "ida").extremos, dibujoDelTramo(linea, tramo, "ida").extremos);
  assert.deepEqual(dibujoDelTramo(linea, soloCatalogo, "vuelta").extremos, []);
});
