import { io, type Socket } from "socket.io-client";
import { SOCKET_URL, USE_MOCKS } from "@nucleo/config";

let socket: Socket | null = null;
let tokenActual: string | null = null;

// Tramos pedidos con «tramo:escuchar» ("linea-tramo", p. ej. "3-1"). Al reconectar, el servidor solo
// vuelve a meter al pasajero en sus tramos seguidos: estos los tiene que volver a pedir el cliente (v3 §5).
const escuchados = new Set<string>();
// El servidor admite 20 salas por conexión, contando las de los tramos seguidos (máx. 10); él es quien
// hace cumplir el límite: esto solo evita pedir de más.
export const MAX_SALAS = 20;

export function conectarSocket(token: string): Socket | null {
  if (USE_MOCKS) return null;
  // Otro usuario en el mismo teléfono: no se reutiliza la conexión del anterior.
  if (socket && tokenActual !== token) desconectarSocket();
  if (!socket) {
    tokenActual = token;
    socket = io(SOCKET_URL, { auth: { token }, transports: ["websocket"] });
    // «connect» llega en la primera conexión y en cada reconexión.
    socket.on("connect", () => {
      if (escuchados.size) socket?.emit("tramo:escuchar", { tramos: [...escuchados] });
    });
  }
  return socket;
}

/** Al cerrar sesión (contrato v3 §5): corta la conexión y olvida los tramos escuchados. */
export function desconectarSocket() {
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
  tokenActual = null;
  escuchados.clear();
}

/** Recibir en vivo tramos que no se siguen ("Otros tramos", resultados de búsqueda). */
export function escucharTramos(claves: string[]) {
  const nuevas = claves.filter((c) => !escuchados.has(c)).slice(0, Math.max(0, MAX_SALAS - escuchados.size));
  if (!nuevas.length) return;
  nuevas.forEach((c) => escuchados.add(c));
  if (socket?.connected) socket.emit("tramo:escuchar", { tramos: nuevas });
}

export function dejarTramos(claves: string[]) {
  const viejas = claves.filter((c) => escuchados.delete(c));
  if (viejas.length && socket?.connected) socket.emit("tramo:dejar", { tramos: viejas });
}

export const claveTramo = (lineaCodigo: number, tramoCodigo: number) => `${lineaCodigo}-${tramoCodigo}`;
