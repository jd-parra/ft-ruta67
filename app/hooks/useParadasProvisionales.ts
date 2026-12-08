import { useCallback, useState } from "react";
import { crearParadaProvisional, quitarParada, reanudarParada, suspenderParada } from "@nucleo/api/choferApi";
import { mensajeDeError } from "@nucleo/api/errores";
import type { Parada } from "@nucleo/types/lineas";
import { esSinTurno } from "@nucleo/ubicacion/cierreTurno";
import { useTurno } from "./useTurno";

export interface DatosParadaProvisional {
  nombre: string;
  motivo: string;
  horas: number;
  lat: number;
  lng: number;
}

/**
 * Paradas del tramo y sentido del turno (contrato v3 §8.5): poner una provisional, «Hoy no paro aquí»
 * sobre una fija y quitar las provisionales que puso un chofer. Después de cada cambio se vuelve a pedir
 * la línea, para ver la parada donde el backend la ubicó.
 */
export function useParadasProvisionales() {
  const t = useTurno();
  const turno = t.estado?.turno ?? null;
  const tramo = t.linea?.tramos.find((x) => x.codigo === turno?.tramoCodigo) ?? null;
  const recorrido = tramo && turno ? tramo.recorridos[turno.sentido] : null;
  const fijas = recorrido?.paradas.filter((p) => p.tipo === "fija") ?? [];
  const provisionales = recorrido?.paradas.filter((p) => p.tipo === "provisional") ?? [];
  /** Id de la parada en curso, o "nueva". */
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { recargarLinea, turnoCerrado } = t;

  const ejecutar = useCallback(
    async (clave: string, accion: () => Promise<unknown>) => {
      setOcupado(clave);
      setError(null);
      try {
        await accion();
        await recargarLinea();
        return true;
      } catch (e) {
        if (esSinTurno(e)) turnoCerrado(e);
        else setError(mensajeDeError(e, "No se pudo guardar el cambio de la parada."));
        return false;
      } finally {
        setOcupado(null);
      }
    },
    [recargarLinea, turnoCerrado]
  );

  const lineaCodigo = t.linea?.codigo;
  const tramoCodigo = tramo?.codigo;
  const sentido = turno?.sentido;

  return {
    tramo,
    recorrido,
    fijas,
    provisionales,
    ocupado,
    error,
    /** Las que puso un chofer: se pueden quitar (el backend decide si fue este). */
    esPropia: (p: Parada) => p.provisional?.creadaPor === "chofer",
    poner: (datos: DatosParadaProvisional) =>
      lineaCodigo == null || tramoCodigo == null || !sentido
        ? Promise.resolve(false)
        : ejecutar("nueva", () => crearParadaProvisional(lineaCodigo, tramoCodigo, { sentido, ...datos })),
    suspender: (id: string, motivo: string, horas: number) => ejecutar(id, () => suspenderParada(id, motivo, horas)),
    reanudar: (id: string) => ejecutar(id, () => reanudarParada(id)),
    quitar: (id: string) => ejecutar(id, () => quitarParada(id)),
  };
}
