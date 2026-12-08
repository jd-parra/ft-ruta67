import assert from "node:assert/strict";
import test from "node:test";
import { mensajeDeError, codigoDeError } from "../../api/errores";
import { alternarGuardado } from "../../mapa/tramosGuardados";
import type { SesionV3 } from "../../types/authV3";
import { sesionGoogleMock } from "./auth";
import { lineasMock } from "./lineas";
import {
  actualizarPerfilMock,
  configurarPasajeroMock,
  GUARDADOS_DE_PRUEBA,
  guardarTramosMock,
  MAX_GUARDADOS,
  obtenerInicioMock,
  obtenerTramosMock,
} from "./pasajero";

const AHORA = Date.parse("2026-12-08T12:00:00Z");
const sesion = (cuenta: Parameters<typeof sesionGoogleMock>[0]): SesionV3 => ({ ...sesionGoogleMock(cuenta), version: 3 });
const todos = () => lineasMock(AHORA).flatMap((l) => l.tramos.map((t) => ({ lineaCodigo: l.codigo, tramoCodigo: t.codigo })));

test("los mocks traen más de 10 tramos, para llegar al undécimo", () => {
  assert.ok(todos().length > MAX_GUARDADOS);
  const ids = lineasMock(AHORA).flatMap((l) => l.tramos.flatMap((t) => [t.id, ...t.recorridos.ida.paradas.map((p) => p.id), ...t.recorridos.vuelta.paradas.map((p) => p.id)]));
  assert.equal(new Set(ids).size, ids.length);
});

test("GET /inicio con 0, 1 y 3 guardados: `abierto` es el primero", () => {
  configurarPasajeroMock(sesion("pasajeroNuevo").usuario);
  const vacio = obtenerInicioMock(AHORA);
  assert.deepEqual([vacio.guardados.length, vacio.abierto], [0, null]);

  configurarPasajeroMock(sesion("pasajeroCompleto").usuario);
  const uno = obtenerInicioMock(AHORA);
  assert.deepEqual(uno.guardados.map((x) => x.tramo), GUARDADOS_DE_PRUEBA.uno);
  assert.equal(uno.guardados[0].enRuta, uno.abierto?.enRuta);
  assert.deepEqual([uno.abierto?.linea.codigo, uno.abierto?.tramo.codigo], [3, 1]);

  configurarPasajeroMock(sesion("pasajeroConTramos").usuario);
  const tres = obtenerInicioMock(AHORA);
  assert.deepEqual(tres.guardados.map((x) => [x.tramo.lineaCodigo, x.tramo.tramoCodigo, x.enRuta]), [[3, 1, 2], [1, 1, 0], [3, 2, 0]]);
  assert.equal(tres.abierto?.tramo.nombre, "Centro – Ejido");
});

test("guardar un tramo lo pone en la lista y, reordenado, pasa a abrirse primero", () => {
  configurarPasajeroMock(sesion("pasajeroCompleto").usuario);
  const guardados = guardarTramosMock(alternarGuardado(obtenerTramosMock(), 5, 7), AHORA);
  assert.deepEqual(guardados.map((t) => [t.lineaCodigo, t.tramoCodigo, t.orden]), [[3, 1, 0], [5, 7, 1]]);
  guardarTramosMock([{ ...guardados[1], orden: 0 }, { ...guardados[0], orden: 1 }], AHORA);
  assert.equal(obtenerInicioMock(AHORA).abierto?.tramo.nombre, "Centro – Tabay");
});

test("reabrir la app: la sesión guardada trae los tramos y abre el primero", () => {
  const s = sesion("pasajeroNuevo");
  configurarPasajeroMock(s.usuario, s.tramosMock);
  const tramosMock = guardarTramosMock([{ lineaCodigo: 1, tramoCodigo: 1, orden: 0 }], AHORA);
  // Lo que AuthContext guarda en SecureStore, leído de nuevo al abrir.
  const reabierta = JSON.parse(JSON.stringify({ ...s, tramosMock })) as SesionV3;
  configurarPasajeroMock(null);
  configurarPasajeroMock(reabierta.usuario, reabierta.tramosMock);
  assert.equal(obtenerInicioMock(AHORA).abierto?.tramo.nombre, "Centro – Chorros de Milla");
});

test("el undécimo tramo devuelve el error del backend con su mensaje para mostrar tal cual", () => {
  configurarPasajeroMock(sesion("pasajeroNuevo").usuario);
  const [primero, ...resto] = todos();
  let lista = guardarTramosMock(resto.slice(0, 10).map((t, orden) => ({ ...t, orden })), AHORA);
  assert.equal(lista.length, 10);
  lista = alternarGuardado(lista, primero.lineaCodigo, primero.tramoCodigo);
  assert.throws(() => guardarTramosMock(lista, AHORA), (e: unknown) => {
    assert.equal(codigoDeError(e), "VALIDACION");
    assert.equal(mensajeDeError(e), "Puedes guardar hasta 10 tramos. Quita uno para guardar otro.");
    return true;
  });
  // La lista del backend no cambió.
  assert.equal(obtenerTramosMock().length, 10);
});

test("PUT /me/tramos con un tramo que no existe → 422 TRAMO_INVALIDO", () => {
  configurarPasajeroMock(sesion("pasajeroNuevo").usuario);
  assert.throws(() => guardarTramosMock([{ lineaCodigo: 3, tramoCodigo: 99, orden: 0 }], AHORA), (e: unknown) => codigoDeError(e) === "TRAMO_INVALIDO");
});

test("PATCH /me: teléfono, categoría y ubicación (redondeada); teléfono de otra cuenta → 409 CONFLICTO", () => {
  configurarPasajeroMock(sesion("pasajeroNuevo").usuario);
  const usuario = actualizarPerfilMock({ telefono: "04141234567", categoria: "estudiante", ubicacion: { lat: 8.59871, lng: -71.14449 } });
  assert.deepEqual([usuario.telefono, usuario.categoria, usuario.ubicacion], ["04141234567", "estudiante", { lat: 8.599, lng: -71.144 }]);
  assert.equal(usuario.onboarding?.pasos.find((p) => p.id === "telefono")?.estado, "listo");
  assert.equal(actualizarPerfilMock({ ubicacion: null }).ubicacion, null);

  assert.throws(() => actualizarPerfilMock({ telefono: "04140000402" }), (e: unknown) => {
    assert.equal(codigoDeError(e), "CONFLICTO");
    assert.equal(mensajeDeError(e), "Ese teléfono ya lo usa otra cuenta.");
    return true;
  });
  // Su propio teléfono no choca consigo mismo.
  configurarPasajeroMock(sesion("pasajeroCompleto").usuario);
  assert.equal(actualizarPerfilMock({ telefono: "04140000402" }).telefono, "04140000402");
});

test("sin sesión, el backend simulado responde 401", () => {
  configurarPasajeroMock(null);
  assert.throws(() => obtenerInicioMock(AHORA), (e: unknown) => codigoDeError(e) === "NO_AUTENTICADO");
});
