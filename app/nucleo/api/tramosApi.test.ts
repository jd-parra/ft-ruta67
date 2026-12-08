import assert from "node:assert/strict";
import test from "node:test";
import type { InternalAxiosRequestConfig } from "axios";
import { api } from "./client";
import { actualizarPerfil } from "./perfilApi";
import { guardarTramos, obtenerInicio, obtenerTramosGuardados } from "./tramosApi";

// Sin EXPO_PUBLIC_USE_MOCKS las funciones llaman al backend: se revisa que pidan lo del contrato v3 §8.1 y §8.2.
const pedidas: { metodo?: string; url?: string; datos?: unknown }[] = [];
api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
  pedidas.push({ metodo: config.method, url: config.url, datos: config.data && JSON.parse(config.data) });
  return { data: [], status: 200, statusText: "OK", headers: {}, config };
};

test("los endpoints de /inicio, /me/tramos y /me son los del contrato", async () => {
  await obtenerInicio();
  await obtenerTramosGuardados();
  const tramos = [{ lineaCodigo: 3, tramoCodigo: 1, orden: 0 }];
  await guardarTramos(tramos);
  await actualizarPerfil({ telefono: "04141234567", categoria: "estudiante", ubicacion: null });

  assert.deepEqual(pedidas, [
    { metodo: "get", url: "/inicio", datos: undefined },
    { metodo: "get", url: "/me/tramos", datos: undefined },
    { metodo: "put", url: "/me/tramos", datos: { tramos } },
    { metodo: "patch", url: "/me", datos: { telefono: "04141234567", categoria: "estudiante", ubicacion: null } },
  ]);
});
