import assert from "node:assert/strict";
import test from "node:test";
import { lineasMock } from "../mocks/v3/lineas";
import type { TramoGuardado } from "../types/lineas";
import { alternarGuardado, estaGuardado, guardadosConTramo, moverGuardado, ordenarGuardados, quitarGuardado } from "./tramosGuardados";

const g = (lineaCodigo: number, tramoCodigo: number, orden: number): TramoGuardado => ({ lineaCodigo, tramoCodigo, orden });
const claves = (lista: TramoGuardado[]) => lista.map((t) => `${t.lineaCodigo}-${t.tramoCodigo}@${t.orden}`);

test("⭐ agrega el tramo al final y lo quita si ya estaba, con el orden corrido", () => {
  const uno = alternarGuardado([], 3, 1);
  assert.deepEqual(claves(uno), ["3-1@0"]);
  const dos = alternarGuardado(uno, 1, 1);
  assert.deepEqual(claves(dos), ["3-1@0", "1-1@1"]);
  assert.ok(estaGuardado(dos, 1, 1));
  assert.deepEqual(claves(alternarGuardado(dos, 3, 1)), ["1-1@0"]);
});

test("la app no corta en 10: el undécimo se manda y el backend decide", () => {
  const diez = Array.from({ length: 10 }, (_, i) => g(5, i + 1, i));
  assert.equal(alternarGuardado(diez, 3, 1).length, 11);
});

test("subir y bajar cambian cuál se abre primero; en los bordes no pasa nada", () => {
  const lista = [g(3, 1, 0), g(1, 1, 1), g(3, 2, 2)];
  assert.deepEqual(claves(moverGuardado(lista, 2, -1)), ["3-1@0", "3-2@1", "1-1@2"]);
  assert.deepEqual(claves(moverGuardado(lista, 0, 1)), ["1-1@0", "3-1@1", "3-2@2"]);
  assert.deepEqual(claves(moverGuardado(lista, 0, -1)), claves(lista));
  assert.deepEqual(claves(moverGuardado(lista, 2, 1)), claves(lista));
  assert.deepEqual(claves(quitarGuardado(lista, 1, 1)), ["3-1@0", "3-2@1"]);
});

test("el orden manda aunque la lista llegue desordenada o con huecos", () => {
  assert.deepEqual(claves(ordenarGuardados([g(3, 2, 7), g(1, 1, 3)])), ["1-1@0", "3-2@1"]);
});

test("los guardados se muestran con su línea y su tramo; los que ya no existen se saltan", () => {
  const filas = guardadosConTramo([g(9, 9, 0), g(3, 2, 1), g(1, 1, 2)], lineasMock());
  assert.deepEqual(filas.map((f) => f.tramo.nombre), ["Centro – La Parroquia", "Centro – Chorros de Milla"]);
});
