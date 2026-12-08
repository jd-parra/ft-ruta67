import { Boton } from "@componentes/atoms/Boton";
import { EstadoCargando, EstadoVacio } from "@componentes/molecules/EstadoVacio";
import { InterruptorTurno } from "@componentes/molecules/InterruptorTurno";
import { Pantalla } from "@componentes/templates/Pantalla";
import { useTurno } from "@hooks/useTurno";
import { esSesionV3, useAuth } from "@nucleo/auth/AuthContext";
import { EmpezarTurno } from "./turno/EmpezarTurno";
import { EnTurno } from "./turno/EnTurno";
import { SinUnidad } from "./turno/SinUnidad";

/**
 * Pestaña Turno del chofer (contrato v3 §13 «App: chofer» 1-3). Todo el flujo vive aquí, según GET /turno:
 * sin unidad → espera; sin turno → «Empezar turno»; con turno → «En turno» con sus paradas.
 */
export function TurnoScreen() {
  const turno = useTurno();
  const { sesion, logout } = useAuth();
  const salir = <Boton titulo="Cerrar sesión" secundario onPress={() => void logout()} />;

  // Backend v2 (recolector): no hay GET /turno, solo el interruptor de ubicación de antes.
  if (!esSesionV3(sesion) || sesion.usuario.rol !== "chofer") {
    return (
      <Pantalla titulo="Turno">
        <InterruptorTurno
          enTurno={turno.enTurno}
          activando={turno.activando}
          error={turno.error}
          ultimoEnvio={turno.ultimoEnvio}
          onCambiar={turno.cambiar}
        />
        {salir}
      </Pantalla>
    );
  }

  const { fase, estado } = turno;
  const titulo = fase === "en_turno" ? "En turno" : fase === "libre" ? "Empezar turno" : "Turno";
  const subtitulo = estado ? `Unidad ${estado.unidad.codigo} · ${estado.unidad.placa}` : undefined;

  return (
    <Pantalla titulo={titulo} subtitulo={subtitulo} refrescando={false} onRefrescar={turno.recargar}>
      {fase === "cargando" ? (
        <EstadoCargando />
      ) : fase === "sin_unidad" ? (
        <SinUnidad onReintentar={turno.recargar} />
      ) : fase === "error" ? (
        <EstadoVacio icono="cloud-offline-outline" titulo="No se pudo consultar tu turno" mensaje={turno.error ?? "Revisa la conexión."}>
          <Boton titulo="Reintentar" secundario icono="refresh" onPress={turno.recargar} />
        </EstadoVacio>
      ) : fase === "en_turno" ? (
        <EnTurno />
      ) : (
        <EmpezarTurno />
      )}
      {fase !== "en_turno" && salir}
    </Pantalla>
  );
}
