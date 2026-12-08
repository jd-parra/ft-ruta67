import { useState } from "react";
import { Alert, View } from "react-native";
import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { Chip } from "@componentes/atoms/Chip";
import { Tarjeta } from "@componentes/atoms/Tarjeta";
import { BannerAviso } from "@componentes/molecules/BannerAviso";
import { FilaLista } from "@componentes/molecules/FilaLista";
import { Segmentado } from "@componentes/molecules/Segmentado";
import { useTurno } from "@hooks/useTurno";
import { USE_MOCKS } from "@nucleo/config";
import { cerrarTurnoPorBackendMock } from "@nucleo/mocks/v3/chofer";
import { colors } from "@nucleo/theme";
import { horaCorta, styles, TarjetaUnidad, textoSentido } from "./comun";
import { Paradas } from "./Paradas";

const SALIDAS: { min: number | null; texto: string }[] = [
  { min: 5, texto: "5 min" },
  { min: 10, texto: "10 min" },
  { min: 15, texto: "15 min" },
  { min: null, texto: "Sin hora" },
];

/** «En turno» (§13 chofer 2): unidad, tramo y sentido, con los cambios de estado y el cierre. */
export function EnTurno() {
  const t = useTurno();
  const turno = t.estado?.turno;
  const [cambiandoTramo, setCambiandoTramo] = useState(false);
  // El turno solo trae la hora de salida: el chip elegido se recuerda aquí.
  const [salida, setSalida] = useState<string | null>(null);
  if (!t.estado || !turno) return null;

  const tramo = t.linea?.tramos.find((x) => x.codigo === turno.tramoCodigo) ?? null;
  const otroSentido = turno.sentido === "ida" ? "vuelta" : "ida";
  const estadoTexto =
    turno.estado === "en_ruta"
      ? "En ruta"
      : turno.salidaEstimadaEn
        ? `En la parada · sale a las ${horaCorta(turno.salidaEstimadaEn)}`
        : "En la parada · sin hora de salida";

  const confirmar = (titulo: string, mensaje: string, finJornada: boolean) =>
    Alert.alert(titulo, mensaje, [
      { text: "Cancelar", style: "cancel" },
      { text: "Sí, terminar", style: "destructive", onPress: () => void t.terminar(finJornada) },
    ]);

  return (
    <>
      <TarjetaUnidad unidad={t.estado.unidad} lineaNombre={t.linea?.nombre} />

      <Tarjeta>
        <FilaLista
          icono="git-branch-outline"
          titulo={tramo?.nombre ?? `Tramo ${turno.tramoCodigo}`}
          subtitulo={textoSentido(tramo, turno.sentido)}
          valor={estadoTexto}
          colorValor={turno.estado === "en_ruta" ? colors.exito : colors.aviso}
        />
      </Tarjeta>

      <Ubicacion />

      <View style={styles.seccion}>
        <AppText variant="etiqueta">Estado</AppText>
        <Segmentado
          opciones={[
            { valor: "en_ruta", texto: "En ruta" },
            { valor: "en_parada", texto: "En la parada" },
          ]}
          valor={turno.estado}
          onChange={(estado) => {
            setSalida(null);
            void t.actualizar(estado === "en_ruta" ? { estado } : { estado, salidaEnMin: null });
          }}
        />
        {turno.estado === "en_parada" && (
          <>
            <AppText variant="etiqueta">Sale en</AppText>
            <View style={styles.fila}>
              {SALIDAS.map((s) => (
                <Chip
                  key={s.texto}
                  texto={s.texto}
                  activo={salida === s.texto || (salida === null && s.min === null && !turno.salidaEstimadaEn)}
                  onPress={() =>
                    void t.actualizar({ estado: "en_parada", salidaEnMin: s.min }).then((ok) => ok && setSalida(s.texto))
                  }
                />
              ))}
            </View>
          </>
        )}
      </View>

      <View style={styles.seccion}>
        <AppText variant="etiqueta">Tramo y sentido</AppText>
        <Boton
          titulo={`Invertir sentido (${textoSentido(tramo, otroSentido)})`}
          secundario
          icono="swap-horizontal"
          cargando={t.ocupado}
          onPress={() => void t.actualizar({ sentido: otroSentido })}
        />
        <Boton titulo="Cambiar de tramo" secundario icono="git-branch-outline" onPress={() => setCambiandoTramo((v) => !v)} />
        {cambiandoTramo && (
          <View style={styles.fila}>
            {(t.linea?.tramos ?? []).map((x) => (
              <Chip
                key={x.codigo}
                texto={x.nombre}
                activo={x.codigo === turno.tramoCodigo}
                onPress={() =>
                  x.codigo !== turno.tramoCodigo &&
                  void t.actualizar({ tramoCodigo: x.codigo }).then((ok) => ok && setCambiandoTramo(false))
                }
              />
            ))}
          </View>
        )}
        {cambiandoTramo && (t.linea?.tramos.length ?? 0) <= 1 && (
          <AppText variant="etiqueta">Tu línea tiene un solo tramo.</AppText>
        )}
      </View>

      {t.error && <AppText style={styles.error}>{t.error}</AppText>}

      <Paradas />

      <View style={styles.seccion}>
        <Boton
          titulo="Fuera de servicio"
          icono="stop-circle-outline"
          cargando={t.ocupado}
          onPress={() =>
            confirmar("Fuera de servicio", "Tu unidad sale del mapa y se deja de enviar tu ubicación. Puedes volver a empezar más tarde.", false)
          }
        />
        {t.estado.permisos.cerrarJornada && (
          <Boton
            titulo="Terminé por hoy"
            secundario
            icono="moon-outline"
            cargando={t.ocupado}
            onPress={() =>
              confirmar("Terminé por hoy", "Tu unidad aparece en su tramo como «ya no sale hoy» hasta las 4:00.", true)
            }
          />
        )}
      </View>

      {USE_MOCKS && <SimularCierre />}
    </>
  );
}

function Ubicacion() {
  const t = useTurno();
  if (t.modo === null) {
    return (
      <>
        <BannerAviso
          tono="error"
          icono="locate-outline"
          titulo="Tu ubicación no se está enviando"
          mensaje={t.error ?? "Sin ubicación, tu unidad aparece «sin señal» y a los 20 min se cierra el turno."}
        />
        <Boton titulo="Activar ubicación" icono="locate" cargando={t.activando} onPress={t.activarUbicacion} />
      </>
    );
  }
  const envio = t.ultimoEnvio ? `Último envío: ${horaCorta(t.ultimoEnvio.toISOString())}.` : "Enviando tu ubicación cada 30 s.";
  return t.modo === "segundo_plano" ? (
    <BannerAviso tono="exito" icono="locate-outline" titulo="Ubicación activa" mensaje={`${envio} Sigue con el teléfono bloqueado.`} />
  ) : (
    <BannerAviso tono="aviso" icono="locate-outline" titulo="Ubicación solo con la app abierta" mensaje={`${envio} Da el permiso «Permitir todo el tiempo» para que siga con el teléfono bloqueado.`} />
  );
}

/** Solo con mocks: simula que el backend cerró el turno (§5.1), con aviso por socket o con SIN_TURNO. */
function SimularCierre() {
  return (
    <View style={styles.seccion}>
      <AppText variant="etiqueta">Pruebas (mocks): cierre por el backend</AppText>
      <View style={styles.fila}>
        <Chip texto="turno:cerrado (reasignada)" activo={false} onPress={() => cerrarTurnoPorBackendMock("unidad_reasignada")} />
        <Chip texto="SIN_TURNO (20 min sin señal)" activo={false} onPress={() => cerrarTurnoPorBackendMock("sin_senal", false)} />
      </View>
    </View>
  );
}
