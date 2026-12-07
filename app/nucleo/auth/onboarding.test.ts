import assert from "node:assert/strict";
import test from "node:test";
import { sesionGoogleMock } from "../mocks/v3/auth";
import { lineasMock } from "../mocks/v3/lineas";
import type { SesionV3 } from "../types/authV3";
import { resolverPasoMock, siguientePaso, sugerirTramos } from "./onboarding";

function nuevo(): SesionV3 {
  return { ...sesionGoogleMock("pasajeroNuevo"), version: 3 };
}

test("la etapa 2 recorre los pasos opcionales y permite Inicio con teléfono pendiente", () => {
  const inicio = nuevo();
  assert.equal(siguientePaso(inicio.usuario.onboarding)?.id, "ubicacion");
  assert.throws(() => resolverPasoMock(inicio, "telefono", "omitido"));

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
  assert.equal(perfil.usuario.onboarding?.completo, false);
  assert.equal(siguientePaso(perfil.usuario.onboarding), undefined);
});

test("los tres pasos opcionales se pueden omitir en orden", () => {
  let sesion = nuevo();
  for (const id of ["ubicacion", "tramos", "categoria"] as const) {
    assert.equal(siguientePaso(sesion.usuario.onboarding)?.id, id);
    sesion = resolverPasoMock(sesion, id, "omitido");
  }
  assert.equal(siguientePaso(sesion.usuario.onboarding), undefined);
  assert.deepEqual(sesion.usuario.onboarding?.pasos.map((p) => p.estado), ["pendiente", "omitido", "omitido", "omitido"]);
});
