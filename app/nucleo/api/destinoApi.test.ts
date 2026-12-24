import assert from "node:assert/strict";
import test from "node:test";
import type { InternalAxiosRequestConfig } from "axios";
import { api } from "./client";
import { buscarLugares, buscarRutasAlDestino, resolverDestino } from "./destinoApi";

// Sin EXPO_PUBLIC_USE_MOCKS las funciones llaman al backend: se revisa que pidan lo del contrato v3 §8.3.
const pedidas: { metodo?: string; url?: string; params?: unknown }[] = [];
api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
  pedidas.push({ metodo: config.method, url: config.url, params: config.params });
  return { data: [], status: 200, statusText: "OK", headers: {}, config };
};

test("¿A dónde vas? pide /lugares/buscar y /destino al backend, nunca a Nominatim", async () => {
  await buscarLugares("hospital universitario");
  await buscarLugares("hospital universitario", true);
  await resolverDestino({ lat: 8.58, lng: -71.15 });
  await resolverDestino({ lat: 8.58, lng: -71.15 }, { lat: 8.597, lng: -71.145 });

  assert.deepEqual(pedidas, [
    { metodo: "get", url: "/lugares/buscar", params: { q: "hospital universitario" } },
    { metodo: "get", url: "/lugares/buscar", params: { q: "hospital universitario", confirmada: true } },
    { metodo: "get", url: "/destino", params: { lat: 8.58, lng: -71.15 } },
    { metodo: "get", url: "/destino", params: { lat: 8.58, lng: -71.15, origenLat: 8.597, origenLng: -71.145 } },
  ]);
  assert.ok(pedidas.every((p) => !/nominatim/i.test(p.url ?? "")));
});

test("si el origen no tiene rutas, consulta el mismo punto sin origen y marca las alternativas", async () => {
  const punto = { lat: 8.58, lng: -71.15 };
  const origen = { lat: 8.597, lng: -71.145 };
  const vacio = { exactos: [], cercanos: [] };
  const alternativas = { exactos: [], cercanos: [{ distanciaDestinoM: 430 }] };
  const consultas: unknown[] = [];
  let conOrigen: unknown = vacio;
  let sinOrigen: unknown = alternativas;
  api.defaults.adapter = async (config) => {
    consultas.push(config.params);
    const data = config.params.origenLat == null ? sinOrigen : conOrigen;
    if (data instanceof Error) throw data;
    return { data, status: 200, statusText: "OK", headers: {}, config };
  };

  assert.deepEqual(await buscarRutasAlDestino(punto, origen), { resultado: alternativas, soloDestino: true });
  assert.deepEqual(consultas, [{ ...punto, origenLat: origen.lat, origenLng: origen.lng }, punto]);

  consultas.length = 0;
  conOrigen = alternativas;
  assert.deepEqual(await buscarRutasAlDestino(punto, origen), { resultado: alternativas, soloDestino: false });
  assert.equal(consultas.length, 1);

  consultas.length = 0;
  conOrigen = vacio;
  sinOrigen = vacio;
  assert.deepEqual(await buscarRutasAlDestino(punto, origen), { resultado: vacio, soloDestino: true });
  assert.equal(consultas.length, 2);

  sinOrigen = new Error("Sin conexión");
  await assert.rejects(buscarRutasAlDestino(punto, origen), /Sin conexión/);
});
