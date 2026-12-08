import assert from "node:assert/strict";
import test from "node:test";
import type { InternalAxiosRequestConfig } from "axios";
import {
  actualizarTurno,
  crearParadaProvisional,
  empezarTurno,
  enviarUbicacion,
  obtenerTurno,
  obtenerTurnoRecolector,
  quitarParada,
  reanudarParada,
  suspenderParada,
  terminarTurno,
} from "./choferApi";
import { api } from "./client";

// Sin EXPO_PUBLIC_USE_MOCKS las funciones llaman al backend: se revisa que pidan lo del contrato v3 §8.5.
const pedidas: { metodo?: string; url?: string; params?: unknown; datos?: unknown }[] = [];
api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
  pedidas.push({ metodo: config.method, url: config.url, params: config.params, datos: config.data && JSON.parse(config.data) });
  return { data: {}, status: 200, statusText: "OK", headers: {}, config };
};

test("los endpoints del turno, la ubicación y las paradas son los del contrato", async () => {
  await obtenerTurno();
  await empezarTurno(2, "vuelta");
  await actualizarTurno({ estado: "en_parada", salidaEnMin: null });
  await enviarUbicacion(8.59, -71.15);
  await terminarTurno();
  await terminarTurno(true);
  await crearParadaProvisional(3, 1, { sentido: "ida", nombre: "Panadería", lat: 8.5, lng: -71.1, motivo: "Accidente", horas: 2 });
  await suspenderParada("p1", "Obras", 3);
  await reanudarParada("p1");
  await quitarParada("p2");

  assert.deepEqual(pedidas, [
    { metodo: "get", url: "/turno", params: undefined, datos: undefined },
    { metodo: "post", url: "/turno", params: undefined, datos: { tramoCodigo: 2, sentido: "vuelta" } },
    { metodo: "put", url: "/turno", params: undefined, datos: { estado: "en_parada", salidaEnMin: null } },
    { metodo: "post", url: "/ubicaciones", params: undefined, datos: { lat: 8.59, lng: -71.15 } },
    { metodo: "delete", url: "/turno", params: undefined, datos: undefined },
    { metodo: "delete", url: "/turno", params: { finJornada: true }, datos: undefined },
    {
      metodo: "post", url: "/lineas/3/tramos/1/paradas/provisionales", params: undefined,
      datos: { sentido: "ida", nombre: "Panadería", lat: 8.5, lng: -71.1, motivo: "Accidente", horas: 2 },
    },
    { metodo: "put", url: "/paradas/p1/suspension", params: undefined, datos: { motivo: "Obras", horas: 3 } },
    { metodo: "delete", url: "/paradas/p1/suspension", params: undefined, datos: undefined },
    { metodo: "delete", url: "/paradas/p2", params: undefined, datos: undefined },
  ]);
});

test("el recolector pide el mismo GET /turno (§8.5)", async () => {
  pedidas.length = 0;
  await obtenerTurnoRecolector();
  assert.deepEqual(pedidas, [{ metodo: "get", url: "/turno", params: undefined, datos: undefined }]);
});
