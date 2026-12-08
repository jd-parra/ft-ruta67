import assert from "node:assert/strict";
import test from "node:test";
import { lineasMock, tramoEnVivoMock } from "./lineas";

const AHORA = Date.parse("2026-12-07T12:00:00Z");

test("la línea 3 tiene dos tramos con ida y vuelta, trazo y paradas propias", () => {
  const linea = lineasMock(AHORA).find((l) => l.codigo === 3)!;
  assert.deepEqual(linea.tramos.map((t) => [t.codigo, t.nombre]), [[1, "Centro – Ejido"], [2, "Centro – La Parroquia"]]);
  const ids = new Set<string>();
  for (const tramo of linea.tramos) {
    for (const sentido of ["ida", "vuelta"] as const) {
      const r = tramo.recorridos[sentido];
      assert.equal(r.sentido, sentido);
      assert.ok((r.trazo?.length ?? 0) >= 2);
      assert.ok(r.paradas.length > 0 && r.paradas.every((p) => p.sentido === sentido));
      r.paradas.forEach((p) => {
        assert.ok(!ids.has(p.id), `parada repetida ${p.id}`);
        ids.add(p.id);
      });
    }
  }
});

test("el segundo tramo se abre en vivo, sin autobuses de prueba", () => {
  const vivo = tramoEnVivoMock(3, 2, AHORA);
  assert.equal(vivo?.tramo.nombre, "Centro – La Parroquia");
  assert.deepEqual([vivo?.enRuta, vivo?.unidades.length], [0, 0]);
});
