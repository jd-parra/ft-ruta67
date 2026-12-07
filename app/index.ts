import { registerRootComponent } from "expo";
import App from "./App";
import { PAGOS_V2 } from "@nucleo/config";
import { registrarTareaUbicacion } from "@nucleo/ubicacion/turnoSegundoPlano";

if (PAGOS_V2) require("react-native-get-random-values"); // requerido por tweetnacl en RN

// Fuera de React: Android puede despertar la tarea del turno con la app cerrada.
registrarTareaUbicacion();

registerRootComponent(App);
