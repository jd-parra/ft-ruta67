import type { Permisos } from "../../types/authV3";
import type { EstadoTurno, Turno } from "../../types/chofer";
import type { Linea, Parada, Sentido, Unidad, UnidadEnVivo } from "../../types/lineas";
import { idMock, lineasMock } from "./lineas";

export const UNIDAD_MOCK: Unidad = { id: idMock(102), codigo: 102, placa: "AC456EF", lineaCodigo: 3 };
export const PERMISOS_MOCK: Permisos = { cerrarJornada: true, editarParadas: false };

export function turnoMock(abierto: boolean): EstadoTurno {
  const unidad = { ...UNIDAD_MOCK };
  return {
    unidad,
    permisos: { ...PERMISOS_MOCK },
    turno: abierto ? {
      id: idMock(201), unidad, tramoCodigo: 1, sentido: "ida", estado: "en_ruta",
      salidaEstimadaEn: null, iniciadoEn: new Date().toISOString(),
    } : null,
  };
}

/** Error con la forma de axios y del contrato §4 (`{ error: { codigo, mensaje, detalle? } }`). */
export function errorMock(status: number, codigo: string, mensaje: string, detalle?: unknown) {
  return { response: { status, data: { error: { codigo, mensaje, ...(detalle === undefined ? {} : { detalle }) } } } };
}

export const SIN_UNIDAD_MOCK = errorMock(409, "SIN_UNIDAD", "Todavía no tienes una unidad asignada.");

// ---- Backend simulado del chofer (contrato v3 §8.5) ----
// Guarda el turno y las paradas en memoria, para recorrer el flujo completo con EXPO_PUBLIC_USE_MOCKS=true.

/** Motivos de `turno:cerrado` y de `detalle.motivo` en `409 SIN_TURNO` (§5.1, §11). */
export type MotivoCierre = "sin_senal" | "unidad_reasignada" | "eliminado";

const MENSAJES_SIN_TURNO: Record<MotivoCierre, string> = {
  sin_senal: "Tu turno se cerró: 20 min sin señal",
  unidad_reasignada: "Te asignaron otra unidad",
  eliminado: "Tu turno se cerró: cambiaron tu cuenta o tu unidad",
};

interface EstadoMock {
  unidad: Unidad | null;
  permisos: Permisos;
  turno: Turno | null;
  /** Por qué el backend cerró el último turno (lo devuelve SIN_TURNO). */
  cierre: MotivoCierre | null;
  provisionales: (Parada & { lineaCodigo: number; tramoCodigo: number })[];
  suspensiones: Map<string, { motivo: string; hasta: string }>;
  siguienteId: number;
}

let mock: EstadoMock = estadoInicial({ ...UNIDAD_MOCK }, { ...PERMISOS_MOCK });
const oyentesCierre = new Set<(motivo: MotivoCierre) => void>();

/** GET /turno del recolector (§8.5): ve el turno de su unidad, sin permisos. */
export interface EstadoTurnoRecolector {
  turno: Turno | null;
  unidad: Unidad;
  permisos: null;
}

/** Quién entró: el recolector solo puede leer el turno; lo demás → `403 ROL_INVALIDO`. */
let rol: "chofer" | "recolector" = "chofer";
/** La unidad fija del recolector que entró (la del chofer de prueba es `mock.unidad`). */
let unidadRecolector: Unidad | null = null;
const oyentesUnidad = new Set<(unidad: UnidadEnVivo) => void>();

function estadoInicial(unidad: Unidad | null, permisos: Permisos): EstadoMock {
  return { unidad, permisos, turno: null, cierre: null, provisionales: [], suspensiones: new Map(), siguienteId: 900 };
}

/**
 * Usa la unidad y los permisos de la cuenta de prueba que entró (`sesionGoogleMock`).
 * Si cambia la unidad (otra cuenta), el turno anterior se olvida, como en el backend.
 */
export function configurarChoferMock(unidad: Unidad | null, permisos: Permisos = PERMISOS_MOCK) {
  rol = "chofer";
  if (mock.unidad?.codigo !== unidad?.codigo) mock = { ...estadoInicial(unidad, permisos), provisionales: mock.provisionales, suspensiones: mock.suspensiones };
  mock.permisos = { ...permisos };
}

/**
 * Entró un recolector (cuentas `recolector*` de `sesionGoogleMock`). El turno del chofer se conserva:
 * si van en la misma unidad, el recolector lo ve.
 */
export function configurarRecolectorMock(unidad: Unidad | null) {
  rol = "recolector";
  unidadRecolector = unidad && { ...unidad };
}

/** Vuelve todo al principio (pruebas). */
export function reiniciarChoferMock(unidad: Unidad | null = { ...UNIDAD_MOCK }, permisos: Permisos = { ...PERMISOS_MOCK }) {
  mock = estadoInicial(unidad, permisos);
  rol = "chofer";
  unidadRecolector = null;
  oyentesUnidad.clear();
  quitadasDeLaBase.clear();
  reanudadasDeLaBase.clear();
}

const sinUnidad = () => errorMock(409, "SIN_UNIDAD", "Todavía no tienes una unidad asignada.");
/** `POST`/`PUT`/`DELETE /turno`, `POST /ubicaciones` y las paradas son solo del chofer (§8.5). */
function soloChofer() {
  if (rol !== "chofer") throw errorMock(403, "ROL_INVALIDO", "Solo el chofer puede hacer esto.");
}

/** `unidad:estado` de la unidad del chofer de prueba (§11), con su turno actual. */
function unidadEnVivo(): UnidadEnVivo | null {
  if (!mock.unidad) return null;
  const t = mock.turno;
  const recorrido = t ? tramoDeMiLinea(t.tramoCodigo)?.recorridos[t.sentido] : null;
  return {
    unidadCodigo: mock.unidad.codigo, placa: mock.unidad.placa, lineaCodigo: mock.unidad.lineaCodigo,
    tramoCodigo: t?.tramoCodigo ?? null, sentido: t?.sentido ?? null, hacia: recorrido?.hasta ?? null,
    estado: t?.estado ?? "fuera_de_servicio", salidaEstimadaEn: t?.salidaEstimadaEn ?? null, finJornadaHasta: null,
    chofer: t ? { nombre: "Luis Chofer" } : null, ubicacion: null,
  };
}

function avisarUnidad() {
  const u = unidadEnVivo();
  if (u) oyentesUnidad.forEach((fn) => fn(u));
}

/** El `unidad:estado` simulado que el backend le manda al recolector de la unidad (en mocks no hay socket). */
export function alCambiarUnidadMock(fn: (unidad: UnidadEnVivo) => void): () => void {
  oyentesUnidad.add(fn);
  return () => void oyentesUnidad.delete(fn);
}
const sinTurno = () =>
  mock.cierre
    ? errorMock(409, "SIN_TURNO", MENSAJES_SIN_TURNO[mock.cierre], { motivo: mock.cierre })
    : errorMock(409, "SIN_TURNO", "No tienes un turno abierto.");

function tramoDeMiLinea(tramoCodigo: number) {
  const linea = lineasMock().find((l) => l.codigo === mock.unidad?.lineaCodigo);
  return linea?.tramos.find((t) => t.codigo === tramoCodigo) ?? null;
}

function salidaEn(min: number | null | undefined, ahora: number): string | null {
  return min == null ? null : new Date(ahora + min * 60_000).toISOString();
}

export function obtenerTurnoMock(): EstadoTurno {
  if (!mock.unidad) throw sinUnidad();
  return { unidad: { ...mock.unidad }, permisos: { ...mock.permisos }, turno: mock.turno && { ...mock.turno } };
}

/** GET /turno del recolector: el turno del chofer si van en la misma unidad; `permisos: null`. */
export function obtenerTurnoRecolectorMock(): EstadoTurnoRecolector {
  if (!unidadRecolector) throw sinUnidad();
  const turno = mock.turno && mock.unidad?.codigo === unidadRecolector.codigo ? { ...mock.turno } : null;
  return { unidad: { ...unidadRecolector }, permisos: null, turno };
}

/**
 * Solo pruebas con mocks, desde Mi unidad: el chofer (que no está en este teléfono) cambia el turno.
 * Sin turno lo empieza en la parada; luego alterna en ruta / en la parada, y al final cambia de tramo.
 */
export function simularChoferMock(ahora = Date.now()): void {
  if (!mock.unidad) return;
  const t = mock.turno;
  if (!t) {
    mock.cierre = null;
    mock.turno = {
      id: idMock(mock.siguienteId++), unidad: { ...mock.unidad }, tramoCodigo: 1, sentido: "ida",
      estado: "en_parada", salidaEstimadaEn: new Date(ahora + 600_000).toISOString(), iniciadoEn: new Date(ahora).toISOString(),
    };
  } else if (t.estado === "en_parada") {
    mock.turno = { ...t, estado: "en_ruta", salidaEstimadaEn: null };
  } else {
    const otro = lineasMock(ahora).find((l) => l.codigo === mock.unidad?.lineaCodigo)?.tramos.find((x) => x.codigo !== t.tramoCodigo);
    mock.turno = { ...t, tramoCodigo: otro?.codigo ?? t.tramoCodigo, sentido: t.sentido === "ida" ? "vuelta" : "ida", estado: "en_parada", salidaEstimadaEn: null };
  }
  avisarUnidad();
}

export function empezarTurnoMock(tramoCodigo: number, sentido: Sentido, ahora = Date.now()): Turno {
  soloChofer();
  if (!mock.unidad) throw sinUnidad();
  if (!tramoDeMiLinea(tramoCodigo)) throw errorMock(422, "TRAMO_INVALIDO", "Ese tramo no es de la línea de tu unidad.");
  mock.cierre = null;
  mock.turno = {
    id: idMock(mock.siguienteId++), unidad: { ...mock.unidad }, tramoCodigo, sentido,
    estado: "en_ruta", salidaEstimadaEn: null, iniciadoEn: new Date(ahora).toISOString(),
  };
  avisarUnidad();
  return { ...mock.turno };
}

export interface CambiosTurno {
  tramoCodigo?: number;
  sentido?: Sentido;
  estado?: "en_parada" | "en_ruta";
  /** `null` = sin hora definida. */
  salidaEnMin?: number | null;
}

export function actualizarTurnoMock(cambios: CambiosTurno, ahora = Date.now()): Turno {
  soloChofer();
  if (!mock.turno) throw sinTurno();
  if (cambios.tramoCodigo !== undefined && !tramoDeMiLinea(cambios.tramoCodigo)) {
    throw errorMock(422, "TRAMO_INVALIDO", "Ese tramo no es de la línea de tu unidad.");
  }
  const t = { ...mock.turno };
  if (cambios.tramoCodigo !== undefined) t.tramoCodigo = cambios.tramoCodigo;
  if (cambios.sentido) t.sentido = cambios.sentido;
  if (cambios.estado) t.estado = cambios.estado;
  t.salidaEstimadaEn = t.estado === "en_parada" ? salidaEn(cambios.salidaEnMin, ahora) : null;
  mock.turno = t;
  avisarUnidad();
  return { ...t };
}

export function terminarTurnoMock(finJornada = false): void {
  soloChofer();
  if (finJornada && !mock.permisos.cerrarJornada) {
    throw errorMock(403, "SIN_PERMISO", "No tienes permiso para cerrar la jornada.");
  }
  if (!mock.turno) throw sinTurno();
  mock.turno = null;
  avisarUnidad();
}

export function enviarUbicacionMock(): void {
  soloChofer();
  if (!mock.turno) throw sinTurno();
}

/**
 * Simula que el backend cerró el turno (§5.1): emite `turno:cerrado` a quien escuche y, si el aviso no
 * llega, el próximo POST /ubicaciones responde `409 SIN_TURNO` con `detalle.motivo`.
 */
export function cerrarTurnoPorBackendMock(motivo: MotivoCierre, avisar = true): void {
  mock.turno = null;
  mock.cierre = motivo;
  if (avisar) oyentesCierre.forEach((fn) => fn(motivo));
  avisarUnidad();
}

/** El `turno:cerrado` simulado (en mocks no hay socket). */
export function alCerrarTurnoMock(fn: (motivo: MotivoCierre) => void): () => void {
  oyentesCierre.add(fn);
  return () => void oyentesCierre.delete(fn);
}

// ---- Paradas provisionales y suspensiones (§8.5) ----

export interface NuevaParadaProvisional {
  sentido: Sentido;
  nombre: string;
  lat: number;
  lng: number;
  despuesDeParadaId?: string;
  motivo: string;
  /** De 1 a 12. */
  horas: number;
}

const horasValidas = (horas: number) => Number.isInteger(horas) && horas >= 1 && horas <= 12;

export function crearParadaProvisionalMock(lineaCodigo: number, tramoCodigo: number, datos: NuevaParadaProvisional, ahora = Date.now()): Parada {
  soloChofer();
  if (!mock.turno) throw sinTurno();
  if (lineaCodigo !== mock.unidad?.lineaCodigo || !tramoDeMiLinea(tramoCodigo)) {
    throw errorMock(422, "TRAMO_INVALIDO", "Ese tramo no es de la línea de tu unidad.");
  }
  if (!datos.nombre.trim() || !datos.motivo.trim() || !horasValidas(datos.horas)) {
    throw errorMock(400, "VALIDACION", "Revisa el nombre, el motivo y las horas (de 1 a 12).");
  }
  const recorrido = tramoDeMiLinea(tramoCodigo)!.recorridos[datos.sentido];
  const parada: Parada = {
    id: idMock(mock.siguienteId++), sentido: datos.sentido,
    orden: ordenSobreTrazo(recorrido.paradas, datos), nombre: datos.nombre.trim(), lat: datos.lat, lng: datos.lng,
    tipo: "provisional", suspendida: null,
    provisional: { motivo: datos.motivo.trim(), hasta: new Date(ahora + datos.horas * 3_600_000).toISOString(), creadaPor: "chofer" },
  };
  mock.provisionales.push({ ...parada, lineaCodigo, tramoCodigo });
  return parada;
}

/** El backend la ubica sola en el recorrido (`C:322`): aquí, justo después de la fija más cercana. */
function ordenSobreTrazo(paradas: Parada[], p: { lat: number; lng: number }): number {
  if (paradas.length === 0) return 0.5;
  const cerca = [...paradas].sort((a, b) => dist(a, p) - dist(b, p))[0];
  return cerca.orden + 0.5;
}
const dist = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => (a.lat - b.lat) ** 2 + (a.lng - b.lng) ** 2;

export function suspenderParadaMock(paradaId: string, motivo: string, horas: number, ahora = Date.now()): Parada {
  soloChofer();
  if (!mock.turno) throw sinTurno();
  const fija = lineasMock(ahora).flatMap((l) => l.tramos).flatMap((t) => [...t.recorridos.ida.paradas, ...t.recorridos.vuelta.paradas])
    .find((p) => p.id === paradaId && p.tipo === "fija");
  if (!fija) throw errorMock(404, "NO_ENCONTRADO", "No se encontró la parada.");
  if (!motivo.trim() || !horasValidas(horas)) throw errorMock(400, "VALIDACION", "Escribe el motivo y elige de 1 a 12 horas.");
  const suspendida = { motivo: motivo.trim(), hasta: new Date(ahora + horas * 3_600_000).toISOString() };
  mock.suspensiones.set(paradaId, suspendida);
  return { ...fija, suspendida };
}

export function reanudarParadaMock(paradaId: string): void {
  soloChofer();
  if (!mock.turno) throw sinTurno();
  mock.suspensiones.delete(paradaId);
  quitadasDeLaBase.delete(paradaId);
  reanudadasDeLaBase.add(paradaId);
}

export function quitarParadaMock(paradaId: string): void {
  soloChofer();
  const i = mock.provisionales.findIndex((p) => p.id === paradaId);
  if (i >= 0) {
    mock.provisionales.splice(i, 1);
    return;
  }
  const base = lineasMock().flatMap((l) => l.tramos).flatMap((t) => [...t.recorridos.ida.paradas, ...t.recorridos.vuelta.paradas])
    .find((p) => p.id === paradaId);
  if (!base) throw errorMock(404, "NO_ENCONTRADO", "No se encontró la parada.");
  if (base.tipo !== "provisional") throw errorMock(403, "SIN_PERMISO", "Solo se pueden quitar las paradas provisionales.");
  quitadasDeLaBase.add(paradaId);
}

// Las paradas que vienen en `lineasMock` (no las crea este mock) también se pueden quitar o reanudar.
const quitadasDeLaBase = new Set<string>();
const reanudadasDeLaBase = new Set<string>();

/**
 * Aplica lo que hizo el chofer (provisionales nuevas, quitadas, suspensiones) a las líneas de prueba,
 * para que el mapa del chofer y el del pasajero las muestren.
 */
export function aplicarParadasMock(lineas: Linea[], ahora = Date.now()): Linea[] {
  const vigente = (hasta: string) => Date.parse(hasta) > ahora;
  return lineas.map((linea) => ({
    ...linea,
    tramos: linea.tramos.map((tramo) => {
      const nuevas = mock.provisionales.filter(
        (p) => p.lineaCodigo === linea.codigo && p.tramoCodigo === tramo.codigo && vigente(p.provisional!.hasta)
      );
      const ajustar = (r: typeof tramo.recorridos.ida) => ({
        ...r,
        paradas: [
          ...r.paradas
            .filter((p) => !quitadasDeLaBase.has(p.id))
            .map((p) => {
              const s = mock.suspensiones.get(p.id);
              if (s && vigente(s.hasta)) return { ...p, suspendida: s };
              return reanudadasDeLaBase.has(p.id) ? { ...p, suspendida: null } : p;
            }),
          ...nuevas.filter((p) => p.sentido === r.sentido).map(({ lineaCodigo: _l, tramoCodigo: _t, ...p }) => p),
        ].sort((a, b) => a.orden - b.orden),
      });
      return { ...tramo, recorridos: { ida: ajustar(tramo.recorridos.ida), vuelta: ajustar(tramo.recorridos.vuelta) } };
    }),
  }));
}
