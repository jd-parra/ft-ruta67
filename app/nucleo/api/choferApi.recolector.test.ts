import assert from "node:assert/strict";
import test from "node:test";
import { UNIDAD_MOCK } from "../mocks/v3/chofer";
import { unidadesEnVivoMock } from "../mocks/v3/lineas";
import { turnoConUnidadEnVivo, type EstadoTurnoRecolector } from "./choferApi";

const AHORA = Date.parse("2026-12-07T12:00:00Z");
const sinTurno: EstadoTurnoRecolector = { unidad: { ...UNIDAD_MOCK }, permisos: null, turno: null };
const base = unidadesEnVivoMock(AHORA, 0).find((u) => u.unidadCodigo === UNIDAD_MOCK.codigo)!;

test("unidad:estado al recolector: el chofer sale, se para, cambia de tramo y se va", () => {
  const sale = turnoConUnidadEnVivo(sinTurno, { ...base, estado: "en_ruta", tramoCodigo: 1, sentido: "ida" }, AHORA);
  assert.equal(sale.permisos, null);
  assert.deepEqual(
    { ...sale.turno, iniciadoEn: undefined },
    { id: "", unidad: UNIDAD_MOCK, tramoCodigo: 1, sentido: "ida", estado: "en_ruta", salidaEstimadaEn: null, iniciadoEn: undefined },
  );
  assert.equal(sale.turno?.iniciadoEn, new Date(AHORA).toISOString());

  const salida = new Date(AHORA + 600_000).toISOString();
  const parada = turnoConUnidadEnVivo(sale, { ...base, estado: "en_parada", tramoCodigo: 2, sentido: "vuelta", salidaEstimadaEn: salida }, AHORA + 1);
  assert.equal(parada.turno?.tramoCodigo, 2);
  assert.equal(parada.turno?.sentido, "vuelta");
  assert.equal(parada.turno?.salidaEstimadaEn, salida);
  // El inicio del turno no cambia con cada evento.
  assert.equal(parada.turno?.iniciadoEn, sale.turno?.iniciadoEn);

  for (const estado of ["fuera_de_servicio", "fin_de_jornada"] as const) {
    assert.equal(turnoConUnidadEnVivo(parada, { ...base, estado, tramoCodigo: null, sentido: null }).turno, null);
  }
});

test("unidad:estado de otra unidad no cambia nada", () => {
  const otra = { ...base, unidadCodigo: 999, estado: "en_ruta" as const, tramoCodigo: 1, sentido: "ida" as const };
  assert.equal(turnoConUnidadEnVivo(sinTurno, otra), sinTurno);
});
