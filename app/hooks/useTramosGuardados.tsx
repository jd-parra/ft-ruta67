import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { obtenerInicio, obtenerTramosGuardados } from "@nucleo/api/tramosApi";
import { useAuth } from "@nucleo/auth/AuthContext";
import { alternarGuardado, claveGuardado, moverGuardado, ordenarGuardados, quitarGuardado } from "@nucleo/mapa/tramosGuardados";
import type { TramoGuardado } from "@nucleo/types/lineas";
import type { Inicio } from "@nucleo/types/pasajero";

interface Valor {
  /** En orden; null hasta la primera carga. */
  guardados: TramoGuardado[] | null;
  /** «N en ruta» de cada guardado, según el último `GET /inicio` ("linea-tramo" → N). */
  enRuta: Record<string, number>;
  /** Hay un `PUT /me/tramos` en camino. */
  guardando: boolean;
  /** GET /inicio: también deja listos los guardados y sus «N en ruta». */
  cargarInicio: () => Promise<Inicio>;
  /** GET /me/tramos */
  recargar: () => Promise<void>;
  /** ⭐ guarda o quita. Lanza el error del backend (p. ej. el del tramo 11) para mostrarlo tal cual. */
  alternar: (lineaCodigo: number, tramoCodigo: number) => Promise<void>;
  quitar: (lineaCodigo: number, tramoCodigo: number) => Promise<void>;
  mover: (indice: number, paso: -1 | 1) => Promise<void>;
}

const Contexto = createContext<Valor | null>(null);

/** Tramos guardados del pasajero (plan v3, Etapa 5), compartidos por Inicio, ¿A dónde vas? y Perfil. */
export function TramosGuardadosProvider({ children }: { children: ReactNode }) {
  const { guardarTramos } = useAuth();
  const [guardados, setGuardados] = useState<TramoGuardado[] | null>(null);
  const [enRuta, setEnRuta] = useState<Record<string, number>>({});
  const [guardando, setGuardando] = useState(false);

  const cargarInicio = useCallback(async () => {
    const inicio = await obtenerInicio();
    setGuardados(ordenarGuardados(inicio.guardados.map((g) => g.tramo)));
    setEnRuta(Object.fromEntries(inicio.guardados.map((g) => [claveGuardado(g.tramo), g.enRuta])));
    return inicio;
  }, []);

  const recargar = useCallback(async () => {
    setGuardados(ordenarGuardados(await obtenerTramosGuardados()));
  }, []);

  const enviar = useCallback(async (cambiar: (lista: TramoGuardado[]) => TramoGuardado[]) => {
    // Sin la lista todavía no se puede armar el reemplazo completo (PUT reemplaza todo).
    const actual = guardados ?? ordenarGuardados(await obtenerTramosGuardados());
    setGuardando(true);
    try {
      setGuardados(ordenarGuardados(await guardarTramos(cambiar(actual))));
    } finally {
      setGuardando(false);
    }
  }, [guardados, guardarTramos]);

  const valor = useMemo<Valor>(() => ({
    guardados, enRuta, guardando, cargarInicio, recargar,
    alternar: (l, t) => enviar((lista) => alternarGuardado(lista, l, t)),
    quitar: (l, t) => enviar((lista) => quitarGuardado(lista, l, t)),
    mover: (i, paso) => enviar((lista) => moverGuardado(lista, i, paso)),
  }), [guardados, enRuta, guardando, cargarInicio, recargar, enviar]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useTramosGuardados() {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("useTramosGuardados debe usarse dentro de <TramosGuardadosProvider>");
  return ctx;
}
