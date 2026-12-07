import type { Linea } from "@nucleo/types/paquete";

export const LINEAS_MOCK: Linea[] = [
  {
    id: "l-1", codigo: 1, nombre: "Chorros de Milla", tipo: "urbana",
    tramos: [
      { id: "t-1-1", codigo: 1, nombre: "Centro – Chorros de Milla", km: 5, tarifaCompleta: 20000, frecuencia: 0 },
      { id: "t-1-2", codigo: 2, nombre: "Centro – Milla", km: 3, tarifaCompleta: 20000, frecuencia: 0 },
    ],
  },
  {
    id: "l-2", codigo: 2, nombre: "San Benito", tipo: "urbana",
    tramos: [{ id: "t-2-1", codigo: 1, nombre: "Centro – San Benito", km: 4, tarifaCompleta: 20000, frecuencia: 0 }],
  },
  {
    id: "l-3", codigo: 3, nombre: "Mérida – Ejido", tipo: "suburbana",
    tramos: [
      { id: "t-3-1", codigo: 1, nombre: "Centro – Ejido", km: 9, tarifaCompleta: 28000, frecuencia: 0 },
      { id: "t-3-2", codigo: 2, nombre: "Centro – La Parroquia", km: 6, tarifaCompleta: 28000, frecuencia: 0 },
    ],
  },
];
