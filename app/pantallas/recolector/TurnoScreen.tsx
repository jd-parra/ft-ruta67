import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { esSesionV3, useAuth } from "@nucleo/auth/AuthContext";
import { InterruptorTurno } from "@componentes/molecules/InterruptorTurno";
import { Pantalla } from "@componentes/templates/Pantalla";
import { useTurno } from "@hooks/useTurno";

export function TurnoScreen() {
  const turno = useTurno();
  const { sesion, logout } = useAuth();
  const usuario = esSesionV3(sesion) ? sesion.usuario : null;
  if (usuario?.rol === "chofer" && !usuario.unidad) {
    return (
      <Pantalla titulo="Turno">
        <AppText>Todavía no tienes una unidad asignada. Pídesela al administrador de tu línea.</AppText>
        <Boton titulo="Cerrar sesión" secundario onPress={() => void logout()} />
      </Pantalla>
    );
  }
  return (
    <Pantalla titulo="Turno" subtitulo={usuario?.unidad?.placa}>
      <InterruptorTurno
        enTurno={turno.enTurno}
        activando={turno.activando}
        error={turno.error}
        ultimoEnvio={turno.ultimoEnvio}
        onCambiar={turno.cambiar}
      />
      <Boton titulo="Cerrar sesión" secundario onPress={() => void logout()} />
    </Pantalla>
  );
}
