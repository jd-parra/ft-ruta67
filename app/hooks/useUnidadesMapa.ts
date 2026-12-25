import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { mensajeDeError } from "@nucleo/api/errores";
import { obtenerUnidadesMapa } from "@nucleo/api/mapaApi";
import { useAuth } from "@nucleo/auth/AuthContext";
import { obtenerLineas } from "@nucleo/api/lineasApi";
import { API_V3, PAGOS_V2, USE_MOCKS } from "@nucleo/config";
import { lineasMock } from "@nucleo/mocks/v3/lineas";
import { crearSimuladorTramos } from "@nucleo/realtime/simuladorTramos";
import { claveTramo, conectarSocket, dejarTramos, escucharTramos } from "@nucleo/realtime/socket";
import type { UbicacionEnVivo } from "@nucleo/mapa/tramoEnVivo";
import { gpsReciente, SIN_SENAL_MS } from "@nucleo/mapa/tramoEnVivo";
import type { UnidadEnVivo } from "@nucleo/types/lineas";
import type { UbicacionUnidad, UnidadMapa } from "@nucleo/types/mapa";

/** Unidades del mapa: GET /mapa/unidades al abrir + «unidad:ubicacion» en tiempo real (sección 11). */
export function useUnidadesMapa() {
  const { sesion } = useAuth();
  const token = sesion?.token;
  const [unidades, setUnidades] = useState<UnidadMapa[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const unidadesRef = useRef(unidades);
  unidadesRef.current = unidades;

  const cargar = useCallback(async () => {
    try {
      setUnidades((await obtenerUnidadesMapa()).filter((u) => gpsReciente(u.actualizadoEn)));
      setError(null);
    } catch (e) {
      setError(mensajeDeError(e, "No se pudieron cargar las unidades"));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void cargar();
      if (!USE_MOCKS || PAGOS_V2) return;

      const lineas = lineasMock();
      const simulador = crearSimuladorTramos((evento) => {
        if (evento.nombre !== "unidad:ubicacion") return;
        const { unidadCodigo, placa, lineaCodigo, tramoCodigo, sentido, hacia, lat, lng, actualizadoEn } = evento.datos;
        if (!gpsReciente(actualizadoEn)) return;
        const linea = lineas.find((l) => l.codigo === lineaCodigo);
        if (!linea) return;
        const unidad = { unidadCodigo, placa, lineaCodigo, lineaNombre: linea.nombre, tramoCodigo, sentido, hacia, lat, lng, actualizadoEn };
        setUnidades((prev) => [
          ...(prev ?? []).filter((u) => u.unidadCodigo !== unidadCodigo),
          unidad,
        ]);
      });
      simulador.escuchar(lineas.flatMap((l) => l.tramos.map((t) => `${l.codigo}-${t.codigo}`)));
      const id = setInterval(() => simulador.avanzar(), 3_000);
      return () => clearInterval(id);
    }, [cargar])
  );

  useFocusEffect(useCallback(() => {
    const socket = token ? conectarSocket(token) : null;
    if (!socket) return;
    if (API_V3) {
      let activo = true;
      let tramos: string[] = [];
      const nombres = new Map<number, string>();
      const actualizar = (unidadCodigo: number, estado: UnidadEnVivo["estado"], unidad: UnidadMapa | null) => {
        const vigente = unidad && gpsReciente(unidad.actualizadoEn);
        setUnidades((prev) => {
          const otras = (prev ?? []).filter((u) => u.unidadCodigo !== unidadCodigo);
          return estado === "en_ruta" && unidad && vigente ? [...otras, unidad] : otras;
        });
      };
      const alMoverse = ({ unidadCodigo, lineaCodigo, tramoCodigo, sentido, hacia, estado, placa, lat, lng, actualizadoEn }: UbicacionEnVivo) => {
        const lineaNombre = nombres.get(lineaCodigo);
        if (lineaNombre) actualizar(unidadCodigo, estado, { unidadCodigo, placa, lineaCodigo, lineaNombre, tramoCodigo, sentido, hacia, lat, lng, actualizadoEn });
      };
      const alCambiar = ({ unidadCodigo, lineaCodigo, tramoCodigo, sentido, hacia, estado, placa, ubicacion }: UnidadEnVivo) => {
        const lineaNombre = nombres.get(lineaCodigo);
        actualizar(unidadCodigo, estado, lineaNombre && ubicacion ? { unidadCodigo, placa, lineaCodigo, lineaNombre, tramoCodigo, sentido, hacia, ...ubicacion } : null);
      };
      socket.on("unidad:ubicacion", alMoverse);
      socket.on("unidad:estado", alCambiar);
      socket.on("connect", cargar);
      void obtenerLineas().then((lineas) => {
        if (!activo) return;
        for (const linea of lineas) nombres.set(linea.codigo, linea.nombre);
        tramos = lineas.flatMap((linea) => linea.tramos.map((tramo) => claveTramo(linea.codigo, tramo.codigo)));
        escucharTramos(tramos);
      }).catch(() => undefined);
      // El snapshot cubre tramos fuera del límite de salas y cambios ocurridos durante la conexión.
      const reloj = setInterval(() => void cargar(), 30_000);
      return () => {
        activo = false;
        clearInterval(reloj);
        dejarTramos(tramos);
        socket.off("unidad:ubicacion", alMoverse);
        socket.off("unidad:estado", alCambiar);
        socket.off("connect", cargar);
      };
    }
    const alMoverse = ({ unidadCodigo, lat, lng }: UbicacionUnidad) => {
      // El evento no trae placa ni línea: una unidad nueva obliga a pedir la lista otra vez.
      if (!unidadesRef.current?.some((u) => u.unidadCodigo === unidadCodigo)) {
        void cargar();
        return;
      }
      const actualizadoEn = new Date().toISOString();
      setUnidades((prev) => prev?.map((u) => (u.unidadCodigo === unidadCodigo ? { ...u, lat, lng, actualizadoEn } : u)) ?? prev);
    };
    socket.on("unidad:ubicacion", alMoverse);
    return () => void socket.off("unidad:ubicacion", alMoverse);
  }, [token, cargar]));

  useEffect(() => {
    if (!unidades?.length) return;
    const proximaCaducidad = Math.min(...unidades.map((u) => Date.parse(u.actualizadoEn) + SIN_SENAL_MS));
    const id = setTimeout(() => {
      setUnidades((prev) => prev?.filter((u) => gpsReciente(u.actualizadoEn)) ?? prev);
    }, Math.max(0, proximaCaducidad - Date.now()));
    return () => clearTimeout(id);
  }, [unidades]);

  return { unidades, error, recargar: cargar };
}
