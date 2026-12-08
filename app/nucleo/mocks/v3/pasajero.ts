import type { DatosPerfil, Usuario } from "../../types/authV3";
import type { TramoGuardado } from "../../types/lineas";
import type { Inicio } from "../../types/pasajero";
import { idCuentaMock } from "./auth";
import { errorMock } from "./chofer";
import { lineasMock, tramoEnVivoMock } from "./lineas";

// ---- Backend simulado del pasajero (contrato v3 §8.1 y §8.2) ----
// `GET /inicio`, `GET/PUT /me/tramos` y `PATCH /me` sobre el usuario que entró. La app guarda lo que
// devuelve en la sesión (`tramosMock`), así al reabrirla con mocks se recupera lo guardado.

/** Máximo de tramos guardados (§8.2). */
export const MAX_GUARDADOS = 10;

/** Los mensajes se muestran tal cual (§4). */
export const MAS_DE_10_MOCK = errorMock(400, "VALIDACION", "Puedes guardar hasta 10 tramos. Quita uno para guardar otro.");
const TELEFONO_REPETIDO_MOCK = errorMock(409, "CONFLICTO", "Ese teléfono ya lo usa otra cuenta.");
const TELEFONO_INVALIDO_MOCK = errorMock(400, "VALIDACION", "El teléfono debe tener 11 dígitos y empezar por 04.");

const g = (lineaCodigo: number, tramoCodigo: number, orden: number): TramoGuardado => ({ lineaCodigo, tramoCodigo, orden });

/** Los casos del plan (§4, fila 7): 0, 1 y 3 guardados. */
export const GUARDADOS_DE_PRUEBA = {
  ninguno: [] as TramoGuardado[],
  uno: [g(3, 1, 0)],
  tres: [g(3, 1, 0), g(1, 1, 1), g(3, 2, 2)],
};

// Con qué tramos llega cada cuenta de prueba la primera vez (sin nada guardado en la sesión).
const INICIALES: Record<string, TramoGuardado[]> = {
  [idCuentaMock("pasajeroCompleto")]: GUARDADOS_DE_PRUEBA.uno,
  [idCuentaMock("pasajeroConTramos")]: GUARDADOS_DE_PRUEBA.tres,
};

// Teléfonos que ya tiene otra cuenta (los de las cuentas de prueba): con uno de ellos, `409 CONFLICTO`.
const TELEFONOS_OCUPADOS = Array.from({ length: 7 }, (_, i) => "04140000" + (401 + i));

let usuario: Usuario | null = null;
let guardados: TramoGuardado[] = [];

const copia = (lista: TramoGuardado[]) => lista.map((t) => ({ ...t }));
const redondear = (n: number) => Number(n.toFixed(3));

/** Usa el usuario de la sesión y sus tramos (los de la sesión o, si no hay, los de su cuenta de prueba). */
export function configurarPasajeroMock(u: Usuario | null, tramos?: TramoGuardado[]) {
  usuario = u ? { ...u } : null;
  guardados = copia(tramos ?? (u ? INICIALES[u.id] ?? [] : []));
}

function sinSesion(): never {
  throw errorMock(401, "NO_AUTENTICADO", "Tu sesión venció. Vuelve a entrar.");
}

/** GET /me/tramos */
export function obtenerTramosMock(): TramoGuardado[] {
  if (!usuario) sinSesion();
  return copia(guardados).sort((a, b) => a.orden - b.orden);
}

/** PUT /me/tramos: reemplaza la lista. Más de 10 → error; un tramo que no existe → `422 TRAMO_INVALIDO`. */
export function guardarTramosMock(tramos: TramoGuardado[], ahora = Date.now()): TramoGuardado[] {
  if (!usuario) sinSesion();
  const vistos = new Set<string>();
  const unicos = [...tramos]
    .sort((a, b) => a.orden - b.orden)
    .filter(({ lineaCodigo, tramoCodigo }) => !vistos.has(`${lineaCodigo}-${tramoCodigo}`) && Boolean(vistos.add(`${lineaCodigo}-${tramoCodigo}`)));
  if (unicos.length > MAX_GUARDADOS) throw MAS_DE_10_MOCK;
  const lineas = lineasMock(ahora);
  if (unicos.some(({ lineaCodigo, tramoCodigo }) => !lineas.find((l) => l.codigo === lineaCodigo)?.tramos.some((t) => t.codigo === tramoCodigo))) {
    throw errorMock(422, "TRAMO_INVALIDO", "Uno de los tramos ya no existe.");
  }
  guardados = unicos.map((t, orden) => ({ lineaCodigo: t.lineaCodigo, tramoCodigo: t.tramoCodigo, orden }));
  marcarPaso("tramos", guardados.length > 0);
  return obtenerTramosMock();
}

/** GET /inicio: los guardados con su «N en ruta» y el primero abierto en vivo. */
export function obtenerInicioMock(ahora = Date.now()): Inicio {
  if (!usuario) sinSesion();
  const lista = obtenerTramosMock();
  const vivos = lista.map((t) => tramoEnVivoMock(t.lineaCodigo, t.tramoCodigo, ahora));
  return {
    usuario: { ...usuario },
    guardados: lista.map((tramo, i) => ({ tramo, enRuta: vivos[i]?.enRuta ?? 0 })),
    abierto: vivos.find((v) => v !== null) ?? null,
  };
}

/** PATCH /me. Teléfono de otra cuenta → `409 CONFLICTO`. La ubicación se guarda redondeada a 3 decimales. */
export function actualizarPerfilMock(datos: DatosPerfil): Usuario {
  if (!usuario) sinSesion();
  if (datos.telefono !== undefined) {
    if (!/^04\d{9}$/.test(datos.telefono)) throw TELEFONO_INVALIDO_MOCK;
    if (datos.telefono !== usuario.telefono && TELEFONOS_OCUPADOS.includes(datos.telefono)) throw TELEFONO_REPETIDO_MOCK;
  }
  const { ubicacion, ...resto } = datos;
  usuario = {
    ...usuario,
    ...resto,
    ...(ubicacion !== undefined && { ubicacion: ubicacion && { lat: redondear(ubicacion.lat), lng: redondear(ubicacion.lng) } }),
  };
  if (datos.telefono) marcarPaso("telefono", true);
  if (datos.categoria) marcarPaso("categoria", true);
  if (ubicacion) marcarPaso("ubicacion", true);
  return { ...usuario };
}

// Un paso del onboarding queda «listo» cuando el dato se completa desde otra pantalla (Perfil o ⭐).
function marcarPaso(id: "telefono" | "ubicacion" | "tramos" | "categoria", listo: boolean) {
  const onboarding = usuario?.onboarding;
  if (!usuario || !onboarding || !listo) return;
  const pasos = onboarding.pasos.map((p) => (p.id === id ? { ...p, estado: "listo" as const } : p));
  usuario = { ...usuario, onboarding: { completo: !pasos.some((p) => p.obligatorio && p.estado === "pendiente"), pasos } };
}
