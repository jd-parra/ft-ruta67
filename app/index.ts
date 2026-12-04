import "react-native-get-random-values"; // requerido por tweetnacl en RN
import { registerRootComponent } from "expo";
import App from "./App";
import { registrarTareaUbicacion } from "@nucleo/ubicacion/turnoSegundoPlano";

// Fuera de React: Android puede despertar la tarea del turno con la app cerrada.
registrarTareaUbicacion();

registerRootComponent(App);
