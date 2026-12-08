import assert from "node:assert/strict";
import test from "node:test";
import { CIERRE_GENERICO, esSinTurno, MOTIVOS_CIERRE, motivoDeSinTurno, textoDeMotivo } from "./cierreTurno";

const sinTurno = (mensaje?: string, detalle?: unknown) => ({
  response: { status: 409, data: { error: { codigo: "SIN_TURNO", mensaje, detalle } } },
});

test("turno:cerrado: un texto por motivo y uno genérico si no se conoce", () => {
  assert.equal(textoDeMotivo("sin_senal"), MOTIVOS_CIERRE.sin_senal);
  assert.equal(textoDeMotivo("unidad_reasignada"), MOTIVOS_CIERRE.unidad_reasignada);
  assert.equal(textoDeMotivo("otro"), CIERRE_GENERICO);
  assert.equal(textoDeMotivo(undefined), CIERRE_GENERICO);
});

test("409 SIN_TURNO usa detalle.motivo para el mismo texto que turno:cerrado", () => {
  const e = sinTurno("Tu turno se cerró: 20 min sin señal", { motivo: "sin_senal" });
  assert.ok(esSinTurno(e));
  assert.equal(motivoDeSinTurno(e), MOTIVOS_CIERRE.sin_senal);
});

test("409 SIN_TURNO sin motivo conocido muestra el mensaje del backend tal cual", () => {
  assert.equal(motivoDeSinTurno(sinTurno("Te asignaron otra unidad", { motivo: "nuevo" })), "Te asignaron otra unidad");
  assert.equal(motivoDeSinTurno(sinTurno(undefined)), CIERRE_GENERICO);
  assert.ok(!esSinTurno({ response: { data: { error: { codigo: "SIN_UNIDAD" } } } }));
  assert.ok(!esSinTurno(new Error("red")));
});
