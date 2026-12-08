import type { Linea, Tramo, TramoGuardado } from "../types/lineas";

// Tramos guardados (contrato §8.2): la app arma la lista completa y la manda con `PUT /me/tramos`.
// El límite de 10 lo pone el backend: la app no lo corta, así su error se muestra tal cual.

export const claveGuardado = (t: Pick<TramoGuardado, "lineaCodigo" | "tramoCodigo">) => `${t.lineaCodigo}-${t.tramoCodigo}`;

/** En el orden de `orden` y con `orden` 0, 1, 2… (el primero es el que abre la app). */
export function ordenarGuardados(lista: TramoGuardado[]): TramoGuardado[] {
  return [...lista].sort((a, b) => a.orden - b.orden).map((t, orden) => ({ lineaCodigo: t.lineaCodigo, tramoCodigo: t.tramoCodigo, orden }));
}

export const estaGuardado = (lista: TramoGuardado[], lineaCodigo: number, tramoCodigo: number) =>
  lista.some((t) => t.lineaCodigo === lineaCodigo && t.tramoCodigo === tramoCodigo);

/** ⭐: lo quita si estaba; si no, lo agrega al final. */
export function alternarGuardado(lista: TramoGuardado[], lineaCodigo: number, tramoCodigo: number): TramoGuardado[] {
  const ordenada = ordenarGuardados(lista);
  if (estaGuardado(ordenada, lineaCodigo, tramoCodigo)) return quitarGuardado(ordenada, lineaCodigo, tramoCodigo);
  return [...ordenada, { lineaCodigo, tramoCodigo, orden: ordenada.length }];
}

export function quitarGuardado(lista: TramoGuardado[], lineaCodigo: number, tramoCodigo: number): TramoGuardado[] {
  return ordenarGuardados(lista.filter((t) => t.lineaCodigo !== lineaCodigo || t.tramoCodigo !== tramoCodigo));
}

/** Sube (`-1`) o baja (`+1`) un tramo un lugar. En los bordes no cambia nada. */
export function moverGuardado(lista: TramoGuardado[], indice: number, paso: -1 | 1): TramoGuardado[] {
  const ordenada = ordenarGuardados(lista);
  const destino = indice + paso;
  if (indice < 0 || indice >= ordenada.length || destino < 0 || destino >= ordenada.length) return ordenada;
  [ordenada[indice], ordenada[destino]] = [ordenada[destino], ordenada[indice]];
  return ordenada.map((t, orden) => ({ ...t, orden }));
}

/** Los guardados con su línea y su tramo, en orden. Los que ya no existen en `GET /lineas` no se muestran. */
export function guardadosConTramo(lista: TramoGuardado[], lineas: Linea[]): { guardado: TramoGuardado; linea: Linea; tramo: Tramo }[] {
  return ordenarGuardados(lista).flatMap((guardado) => {
    const linea = lineas.find((l) => l.codigo === guardado.lineaCodigo);
    const tramo = linea?.tramos.find((t) => t.codigo === guardado.tramoCodigo);
    return linea && tramo ? [{ guardado, linea, tramo }] : [];
  });
}
