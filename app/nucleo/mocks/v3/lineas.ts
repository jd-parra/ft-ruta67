import type { Linea, Parada, Recorrido, Tramo, TramoEnVivo, UnidadEnVivo } from "../../types/lineas";
import type { Tabulador } from "../../types/paquete";

export const idMock = (codigo: number) => "00000000-0000-4000-8000-" + String(codigo).padStart(12, "0");

const ida: Recorrido = {
  sentido: "ida",
  desde: "Centro",
  hasta: "Ejido",
  trazo: [[8.597, -71.145], [8.58, -71.17], [8.547, -71.24]],
  paradas: [],
};
const vuelta: Recorrido = {
  sentido: "vuelta",
  desde: "Ejido",
  hasta: "Centro",
  trazo: [[8.547, -71.24], [8.585, -71.18], [8.597, -71.145]],
  paradas: [],
};

function parada(codigo: number, sentido: Parada["sentido"], nombre: string, [lat, lng]: [number, number]): Parada {
  return { id: idMock(codigo), sentido, orden: codigo - 100, nombre, lat, lng, tipo: "fija", suspendida: null, provisional: null };
}

const ejido: Tramo = {
  id: idMock(11), codigo: 1, nombre: "Centro – Ejido", km: 9, color: "#6D28D9",
  tarifaManual: null, tarifaCompleta: 28000, precios: { general: 28000, estudiante: 14000, exonerado: 14000 },
  vueltaIgualIda: false, recorridos: { ida, vuelta },
};

const centro: [number, number] = [8.597, -71.145];
const milla: [number, number] = [8.63, -71.133];
const parroquia: [number, number] = [8.57, -71.18];

// Segundo tramo de la línea 3: para probar «Cambiar de tramo» con mocks. La vuelta va por otra calle.
const laParroquia: Tramo = {
  id: idMock(12), codigo: 2, nombre: "Centro – La Parroquia", km: 6, color: "#B45309",
  tarifaManual: null, tarifaCompleta: 28000, precios: { general: 28000, estudiante: 14000, exonerado: 14000 },
  vueltaIgualIda: false,
  recorridos: {
    ida: {
      sentido: "ida", desde: "Centro", hasta: "La Parroquia", trazo: [centro, [8.585, -71.16], parroquia],
      paradas: [parada(111, "ida", "Centro", centro), parada(112, "ida", "Glorieta Los Sauzales", [8.585, -71.16])],
    },
    vuelta: {
      sentido: "vuelta", desde: "La Parroquia", hasta: "Centro", trazo: [parroquia, [8.578, -71.165], centro],
      paradas: [parada(113, "vuelta", "La Parroquia", parroquia), parada(114, "vuelta", "Av. Andrés Bello", [8.578, -71.165])],
    },
  },
};
const chorros: Tramo = {
  id: idMock(21), codigo: 1, nombre: "Centro – Chorros de Milla", km: 5, color: "#0369A1",
  tarifaManual: null, tarifaCompleta: 20000, precios: { general: 20000, estudiante: 10000, exonerado: 10000 },
  vueltaIgualIda: true,
  recorridos: {
    ida: { sentido: "ida", desde: "Centro", hasta: "Chorros de Milla", trazo: [centro, milla], paradas: [] },
    vuelta: { sentido: "vuelta", desde: "Chorros de Milla", hasta: "Centro", trazo: [milla, centro], paradas: [] },
  },
};

// Línea 5, hacia el páramo: ocho tramos cortos que salen del Centro. Con los tres de arriba suman 11,
// para probar con mocks el límite de 10 tramos guardados (plan v3, Etapa 5).
const COLOR_TABAY = "#047857";
const avUniversidad: [number, number] = [8.605, -71.135];
const DESTINOS_TABAY: [nombre: string, km: number, punto: [number, number]][] = [
  ["Santa Rosa", 4, [8.615, -71.125]],
  ["La Hechicera", 5, [8.625, -71.14]],
  ["Los Llanitos", 6, [8.618, -71.105]],
  ["El Valle", 8, [8.645, -71.12]],
  ["San Rafael", 9, [8.628, -71.095]],
  ["Mucunután", 10, [8.64, -71.09]],
  ["Tabay", 11, [8.635, -71.075]],
  ["La Mucuy", 14, [8.65, -71.06]],
];

function tramoTabay([nombre, km, punto]: (typeof DESTINOS_TABAY)[number], i: number): Tramo {
  const p = (n: number, sentido: Parada["sentido"], orden: number, nombreParada: string, [lat, lng]: [number, number]): Parada =>
    ({ id: idMock(150 + i * 4 + n), sentido, orden, nombre: nombreParada, lat, lng, tipo: "fija", suspendida: null, provisional: null });
  const completa = km <= 10 ? 28000 : 99000;
  return {
    id: idMock(51 + i), codigo: i + 1, nombre: `Centro – ${nombre}`, km, color: COLOR_TABAY,
    tarifaManual: null, tarifaCompleta: completa, precios: { general: completa, estudiante: completa / 2, exonerado: completa / 2 },
    vueltaIgualIda: true,
    recorridos: {
      ida: {
        sentido: "ida", desde: "Centro", hasta: nombre, trazo: [centro, avUniversidad, punto],
        paradas: [p(0, "ida", 1, "Av. Universidad", avUniversidad), p(1, "ida", 2, nombre, punto)],
      },
      vuelta: {
        sentido: "vuelta", desde: nombre, hasta: "Centro", trazo: [punto, avUniversidad, centro],
        paradas: [p(2, "vuelta", 1, nombre, punto), p(3, "vuelta", 2, "Av. Universidad", avUniversidad)],
      },
    },
  };
}

export function lineasMock(ahora = Date.now()): Linea[] {
  const hasta = new Date(ahora + 2 * 60 * 60_000).toISOString();
  return [
    { id: idMock(1), codigo: 1, nombre: "Chorros de Milla", tipo: "urbana", color: chorros.color, tramos: [chorros] },
    {
      id: idMock(3), codigo: 3, nombre: "Mérida – Ejido", tipo: "suburbana", color: ejido.color,
      tramos: [{
        ...ejido,
        recorridos: {
          ida: {
            ...ida,
            paradas: [
              parada(101, "ida", "Centro", centro),
              { ...parada(102, "ida", "Av. Las Américas", [8.58, -71.17]), suspendida: { motivo: "Obras", hasta } },
              {
                ...parada(103, "ida", "Parada provisional", [8.568, -71.195]), tipo: "provisional",
                provisional: { motivo: "Desvío por obras", hasta, creadaPor: "chofer" },
              },
            ],
          },
          vuelta: { ...vuelta, paradas: [parada(104, "vuelta", "Ejido", [8.547, -71.24])] },
        },
      }, laParroquia],
    },
    {
      id: idMock(5), codigo: 5, nombre: "Mérida – Tabay", tipo: "suburbana", color: COLOR_TABAY,
      tramos: DESTINOS_TABAY.map(tramoTabay),
    },
  ];
}

// Prueba de carga del mapa (plan v3, Etapa 3): EXPO_PUBLIC_MOCK_UNIDADES_EXTRA=45 suma 45 unidades en ruta
// al tramo 3-1 (50 en total). El simulador las mueve todas; las de un mismo sentido van juntas.
const UNIDADES_EXTRA = Math.max(0, Math.min(200, Number(process.env.EXPO_PUBLIC_MOCK_UNIDADES_EXTRA ?? 0) || 0));

export function unidadesEnVivoMock(ahora = Date.now(), extra = UNIDADES_EXTRA): UnidadEnVivo[] {
  const base: UnidadEnVivo = {
    unidadCodigo: 102, placa: "AC456EF", lineaCodigo: 3, tramoCodigo: 1, sentido: "ida", hacia: ida.hasta,
    estado: "en_ruta", salidaEstimadaEn: null, finJornadaHasta: null, chofer: { nombre: "Luis Chofer" },
    ubicacion: { lat: 8.597, lng: -71.145, actualizadoEn: new Date(ahora).toISOString() },
  };
  const extras = Array.from({ length: extra }, (_, i): UnidadEnVivo => ({
    ...base, unidadCodigo: 500 + i, placa: `ZZ${String(i).padStart(3, "0")}ZZ`,
    ...(i % 2 ? { sentido: "vuelta", hacia: vuelta.hasta } : {}),
  }));
  return [
    ...extras,
    base,
    { ...base, unidadCodigo: 103, placa: "AB123CD", sentido: "vuelta", hacia: vuelta.hasta, ubicacion: null },
    { ...base, unidadCodigo: 104, placa: "AD456EF", estado: "en_parada", salidaEstimadaEn: new Date(ahora + 600_000).toISOString() },
    { ...base, unidadCodigo: 105, placa: "AE456EF", estado: "en_parada" },
    {
      ...base, unidadCodigo: 106, placa: "AF456EF", estado: "fin_de_jornada", ubicacion: null, chofer: null,
      finJornadaHasta: new Date(ahora + 12 * 60 * 60_000).toISOString(),
    },
  ];
}

export function tramoEnVivoMock(lineaCodigo: number, tramoCodigo: number, ahora = Date.now()): TramoEnVivo | null {
  const linea = lineasMock(ahora).find(({ codigo }) => codigo === lineaCodigo);
  const tramo = linea?.tramos.find(({ codigo }) => codigo === tramoCodigo);
  if (!linea || !tramo) return null;
  const unidades = unidadesEnVivoMock(ahora).filter((u) => u.lineaCodigo === lineaCodigo && u.tramoCodigo === tramoCodigo);
  return {
    linea: { codigo: linea.codigo, nombre: linea.nombre, color: linea.color },
    tramo,
    unidades,
    enRuta: unidades.filter((u) => u.estado === "en_ruta").length,
    enParada: unidades.filter((u) => u.estado === "en_parada").length,
  };
}

export function tarifasMock(ahora = Date.now()): { tabulador: Tabulador; proximo: Tabulador } {
  const tabulador: Tabulador = {
    id: idMock(301), fuente: "Gaceta de prueba", vigenteDesde: new Date(ahora - 86_400_000).toISOString(),
    urbanoMinimo: 20000, suburbano: [{ hastaKm: 10, monto: 28000 }, { hastaKm: 100, monto: 99000 }],
    descuentos: { general: 0, estudiante: 0.5, exonerado: 0.5 }, recargoDomingoFeriado: 0,
  };
  const proximo = {
    ...tabulador, id: idMock(302), vigenteDesde: new Date(ahora + 7 * 86_400_000).toISOString(), urbanoMinimo: 25000,
  };
  return { tabulador, proximo };
}
