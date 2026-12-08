import { View } from "react-native";
import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { Chip } from "@componentes/atoms/Chip";
import { Tarjeta } from "@componentes/atoms/Tarjeta";
import { EstadoCargando, EstadoVacio } from "@componentes/molecules/EstadoVacio";
import { FilaLista } from "@componentes/molecules/FilaLista";
import { Pantalla } from "@componentes/templates/Pantalla";
import { useMiUnidad } from "@hooks/useTurno";
import { useAuth } from "@nucleo/auth/AuthContext";
import { USE_MOCKS } from "@nucleo/config";
import { simularChoferMock } from "@nucleo/mocks/v3/chofer";
import { colors } from "@nucleo/theme";
import type { Turno } from "@nucleo/types/chofer";
import type { Tramo } from "@nucleo/types/lineas";
import { horaCorta, styles, TarjetaUnidad, textoSentido } from "./turno/comun";
import { SinUnidad } from "./turno/SinUnidad";

/**
 * Mi unidad del recolector (contrato v3 §13 «App: recolector» 1): su unidad fija y el turno que hace
 * el chofer, solo para ver. Se actualiza con `unidad:estado`. Los pagos del recolector están pendientes (§10).
 */
export function MiUnidadScreen() {
  const { fase, estado, linea, error, recargar } = useMiUnidad();
  const { logout } = useAuth();
  const subtitulo = estado ? `Unidad ${estado.unidad.codigo} · ${estado.unidad.placa}` : undefined;

  return (
    <Pantalla titulo="Mi unidad" subtitulo={subtitulo} refrescando={false} onRefrescar={recargar}>
      {fase === "cargando" ? (
        <EstadoCargando />
      ) : fase === "sin_unidad" ? (
        <SinUnidad onReintentar={recargar} />
      ) : fase === "error" || !estado ? (
        <EstadoVacio icono="cloud-offline-outline" titulo="No se pudo consultar tu unidad" mensaje={error ?? "Revisa la conexión."}>
          <Boton titulo="Reintentar" secundario icono="refresh" onPress={recargar} />
        </EstadoVacio>
      ) : (
        <>
          <TarjetaUnidad unidad={estado.unidad} lineaNombre={linea?.nombre} />
          {estado.turno ? (
            <TurnoDeLaUnidad
              tramo={linea?.tramos.find((t) => t.codigo === estado.turno!.tramoCodigo) ?? null}
              turno={estado.turno}
            />
          ) : (
            <EstadoVacio
              icono="bus-outline"
              titulo="La unidad no ha salido"
              mensaje="Cuando el chofer empiece su turno, aquí verás el tramo, hacia dónde va y si está en la parada o en ruta."
            />
          )}
          {error && <AppText style={styles.error}>{error}</AppText>}
          {USE_MOCKS && <SimularChofer />}
        </>
      )}
      <Boton titulo="Cerrar sesión" secundario onPress={() => void logout()} />
    </Pantalla>
  );
}

function TurnoDeLaUnidad({ turno, tramo }: { turno: Turno; tramo: Tramo | null }) {
  const estadoTexto =
    turno.estado === "en_ruta"
      ? "En ruta"
      : turno.salidaEstimadaEn
        ? `En la parada · sale a las ${horaCorta(turno.salidaEstimadaEn)}`
        : "En la parada · sin hora de salida";
  return (
    <>
      <Tarjeta>
        <FilaLista
          icono="git-branch-outline"
          titulo={tramo?.nombre ?? `Tramo ${turno.tramoCodigo}`}
          subtitulo={textoSentido(tramo, turno.sentido)}
          valor={estadoTexto}
          colorValor={turno.estado === "en_ruta" ? colors.exito : colors.aviso}
        />
      </Tarjeta>
      <AppText variant="etiqueta" style={styles.suave}>
        El tramo, el sentido y el estado los cambia el chofer.
      </AppText>
    </>
  );
}

/** Solo con mocks: el chofer no está en este teléfono, así que se simulan sus cambios (llegan como `unidad:estado`). */
function SimularChofer() {
  return (
    <View style={styles.seccion}>
      <AppText variant="etiqueta">Pruebas (mocks): el chofer cambia el turno</AppText>
      <View style={styles.fila}>
        <Chip texto="Siguiente cambio del chofer" activo={false} onPress={() => simularChoferMock()} />
      </View>
    </View>
  );
}
