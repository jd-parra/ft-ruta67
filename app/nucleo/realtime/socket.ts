import { io, type Socket } from "socket.io-client";
import { SOCKET_URL, USE_MOCKS } from "@nucleo/config";

let socket: Socket | null = null;
let tokenActual: string | null = null;

// Cada vista conserva su solicitud de «tramo:escuchar» hasta que deja ese tramo. Al reconectar,
// el cliente vuelve a emitir las suscripciones activas (contrato v3 §11).
const solicitudes = new Map<string, number>();
let escuchados = new Set<string>();
// El servidor admite hasta 20 salas solicitadas por conexión.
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
  solicitudes.clear();
}

/** Recibir en vivo tramos que no se siguen ("Otros tramos", resultados de búsqueda). */
export function escucharTramos(claves: string[]) {
  for (const clave of new Set(claves)) solicitudes.set(clave, (solicitudes.get(clave) ?? 0) + 1);
  sincronizarTramos();
}

export function dejarTramos(claves: string[]) {
  for (const clave of new Set(claves)) {
    const cantidad = solicitudes.get(clave) ?? 0;
    if (cantidad > 1) solicitudes.set(clave, cantidad - 1);
    else solicitudes.delete(clave);
  }
  sincronizarTramos();
}

function sincronizarTramos() {
  const activas = new Set([...solicitudes.keys()].slice(0, MAX_SALAS));
  if (socket?.connected) {
    const viejas = [...escuchados].filter((clave) => !activas.has(clave));
    const nuevas = [...activas].filter((clave) => !escuchados.has(clave));
    if (viejas.length) socket.emit("tramo:dejar", { tramos: viejas });
    if (nuevas.length) socket.emit("tramo:escuchar", { tramos: nuevas });
  }
  escuchados = activas;
}

export const claveTramo = (lineaCodigo: number, tramoCodigo: number) => `${lineaCodigo}-${tramoCodigo}`;
