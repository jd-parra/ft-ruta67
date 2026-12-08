import assert from "node:assert/strict";
import test from "node:test";
import { sesionGoogleMock } from "../mocks/v3/auth";
import { lineasMock } from "../mocks/v3/lineas";
import type { SesionV3 } from "../types/authV3";
import { resolverPasoMock, siguientePaso, sugerirTramos } from "./onboarding";

function nuevo(): SesionV3 {
  return { ...sesionGoogleMock("pasajeroNuevo"), version: 3 };
}

test("el pasajero nuevo entra sin teléfono: onboarding completo y el teléfono es opcional", () => {
  const inicio = nuevo();
  assert.equal(inicio.usuario.telefono, null);
  assert.equal(inicio.usuario.onboarding?.completo, true);
  assert.ok(inicio.usuario.onboarding?.pasos.every((p) => !p.obligatorio));
  assert.equal(siguientePaso(inicio.usuario.onboarding)?.id, "telefono");

  const omitido = resolverPasoMock(inicio, "telefono", "omitido");
  assert.equal(omitido.usuario.telefono, null);
  assert.equal(omitido.usuario.onboarding?.completo, true);
  assert.equal(siguientePaso(omitido.usuario.onboarding)?.id, "ubicacion");
});

test("el teléfono también se puede guardar desde su paso", () => {
  const sesion = resolverPasoMock(nuevo(), "telefono", "listo", { telefono: "04141234567" });
  assert.equal(sesion.usuario.telefono, "04141234567");
  assert.equal(sesion.usuario.onboarding?.pasos[0].estado, "listo");
  assert.equal(siguientePaso(sesion.usuario.onboarding)?.id, "ubicacion");
});

test("la etapa 2 recorre los pasos y llega a Inicio sin teléfono", () => {
  const inicio = resolverPasoMock(nuevo(), "telefono", "omitido");
  assert.equal(siguientePaso(inicio.usuario.onboarding)?.id, "ubicacion");

  const ubicada = resolverPasoMock(inicio, "ubicacion", "listo", { ubicacion: { lat: 8.5467, lng: -71.2399 } });
  assert.deepEqual(ubicada.usuario.ubicacion, { lat: 8.547, lng: -71.24 });
  const reabierta = JSON.parse(JSON.stringify(ubicada)) as SesionV3;
  assert.equal(siguientePaso(reabierta.usuario.onboarding)?.id, "tramos");
  assert.equal(sugerirTramos(lineasMock(), reabierta.usuario.ubicacion)[0].linea.codigo, 3);

  const guardados = [{ lineaCodigo: 3, tramoCodigo: 1, orden: 0 }];
  const siguiente = resolverPasoMock(reabierta, "tramos", "listo", undefined, guardados);
  assert.deepEqual(siguiente.tramosMock, guardados);
  assert.equal(siguientePaso(siguiente.usuario.onboarding)?.id, "categoria");

  const perfil = resolverPasoMock(siguiente, "categoria", "listo", { categoria: "estudiante" });
  assert.equal(perfil.usuario.categoria, "estudiante");
  assert.equal(perfil.usuario.telefono, null);
  assert.equal(perfil.usuario.onboarding?.completo, true);
  assert.equal(siguientePaso(perfil.usuario.onboarding), undefined);
});

test("los cuatro pasos se omiten en el orden del backend", () => {
  let sesion = nuevo();
  const orden: string[] = [];
  for (let paso = siguientePaso(sesion.usuario.onboarding); paso; paso = siguientePaso(sesion.usuario.onboarding)) {
    orden.push(paso.id);
    sesion = resolverPasoMock(sesion, paso.id, "omitido");
  }
  assert.deepEqual(orden, ["telefono", "ubicacion", "tramos", "categoria"]);
  assert.deepEqual(sesion.usuario.onboarding?.pasos.map((p) => p.estado), ["omitido", "omitido", "omitido", "omitido"]);
  assert.equal(sesion.usuario.onboarding?.completo, true);
});

test("el orden sale del backend, no de la app", () => {
  const sesion = nuevo();
  const pasos = [...sesion.usuario.onboarding!.pasos].reverse();
  assert.equal(siguientePaso({ completo: true, pasos })?.id, "categoria");
});

test("un paso obligatorio no se puede omitir", () => {
  const sesion = nuevo();
  const pasos = sesion.usuario.onboarding!.pasos.map((p) => p.id === "telefono" ? { ...p, obligatorio: true } : p);
  const obligatorio: SesionV3 = { ...sesion, usuario: { ...sesion.usuario, onboarding: { completo: false, pasos } } };
  assert.throws(() => resolverPasoMock(obligatorio, "telefono", "omitido"));
  const listo = resolverPasoMock(obligatorio, "telefono", "listo", { telefono: "04141234567" });
  assert.equal(listo.usuario.onboarding?.completo, true);
});
