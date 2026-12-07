import assert from "node:assert/strict";
import test from "node:test";
import { sesionGoogleMock } from "../mocks/v3/auth";
import { turnoMock } from "../mocks/v3/chofer";
import { tarifasMock, tramoEnVivoMock } from "../mocks/v3/lineas";
import { crearSimuladorTramos, type EventoTramoSimulado } from "./simuladorTramos";

test("el simulador mueve unidades sobre su trazo y respeta las suscripciones", () => {
  const eventos: EventoTramoSimulado[] = [];
  const ahora = Date.parse("2026-12-05T12:00:00Z");
  const simulador = crearSimuladorTramos((evento) => eventos.push(evento), ahora);
  simulador.escuchar(["1-1"]);
  simulador.avanzar(ahora);
  assert.equal(eventos.length, 0);

  simulador.escuchar(["3-1", "3-1"]);
  simulador.avanzar(ahora);
  assert.equal(eventos.filter(({ nombre }) => nombre === "unidad:estado").length, 5);
  const primera = eventos.find(({ nombre }) => nombre === "unidad:ubicacion");
  assert.ok(primera?.nombre === "unidad:ubicacion");
  assert.equal(primera.datos.hacia, "Ejido");
  simulador.avanzar(ahora + 3000);
  const ultima = eventos.at(-1);
  assert.ok(ultima?.nombre === "unidad:ubicacion");
  assert.notEqual(ultima.datos.lat, primera.datos.lat);

  const total = eventos.length;
  simulador.dejar(["3-1"]);
  simulador.avanzar(ahora + 6000);
  assert.equal(eventos.length, total);
});

test("los mocks de tarifas, mapa, Google y turno coinciden entre sí", () => {
  const vista = tramoEnVivoMock(3, 1)!;
  const { tabulador, proximo } = tarifasMock();
  assert.ok(Date.parse(proximo.vigenteDesde) > Date.parse(tabulador.vigenteDesde));
  assert.equal(vista.tramo.precios.estudiante, vista.tramo.tarifaCompleta / 2);
  assert.equal(vista.tramo.vueltaIgualIda, false);
  assert.ok(vista.tramo.recorridos.ida.paradas.some((p) => p.tipo === "provisional"));
  assert.ok(vista.tramo.recorridos.ida.paradas.some((p) => p.suspendida));
  assert.equal(vista.enRuta, 2);
  assert.equal(vista.enParada, 2);
  assert.deepEqual(tramoEnVivoMock(1, 1)?.unidades, []);
  assert.equal(sesionGoogleMock("chofer").usuario.unidad?.codigo, turnoMock(true).turno?.unidad.codigo);
  assert.equal(sesionGoogleMock("choferSinUnidad").usuario.unidad, null);
  assert.equal(sesionGoogleMock("pasajeroNuevo").usuario.onboarding?.completo, false);
});
