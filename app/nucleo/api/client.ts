import axios from "axios";
import { API_URL, PAGOS_V2 } from "@nucleo/config";

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export const setAuthToken = (t: string | null) => {
  token = t;
};
export const setOnUnauthorized = (fn: (() => void) | null) => {
  onUnauthorized = fn;
};

export const api = axios.create({ baseURL: API_URL, timeout: 10_000 });

const RUTAS_PAGOS_V2 = /^\/(?:billetera|recargas|movimientos|boletos[^/?]*|sync\/(?:cobros|recibos)|recolector\/(?:paquete|cobros)|me\/frecuentes)(?:[/?]|$)/;

api.interceptors.request.use((config) => {
  if (!PAGOS_V2 && RUTAS_PAGOS_V2.test(config.url ?? "")) {
    throw new Error("Los pagos v2 están desactivados.");
  }
  if (token && !config.headers.has("Authorization")) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (error) => {
    if (error.response?.status === 401) onUnauthorized?.();
    return Promise.reject(error);
  }
);
