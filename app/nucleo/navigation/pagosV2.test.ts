import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import type { AxiosAdapter } from "axios";
import { api } from "../api/client";
import { PAGOS_V2 } from "../config";
import { siguientePaso } from "../auth/onboarding";
import { sesionGoogleMock, type CuentaMock } from "../mocks/v3/auth";

const fuente = readFileSync(join(__dirname, "RootNavigator.tsx"), "utf8");
const { outputText } = ts.transpileModule(fuente, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
});

interface Nodo {
  type: string | ((props: Nodo["props"]) => Nodo);
  props: { children?: Nodo | Nodo[]; name?: string; component?: () => Nodo; getComponent?: () => unknown };
}

function montarNavegacion(pagosV2: boolean, rol: string | null, google?: CuentaMock | "soloTelefono") {
  const mock = google ? sesionGoogleMock(google === "soloTelefono" ? "pasajeroNuevo" : google) : null;
  if (google === "soloTelefono") {
    mock?.usuario.onboarding?.pasos.forEach((paso) => { if (paso.id !== "telefono") paso.estado = "omitido"; });
  }
  const sesion = mock ?? (rol ? { usuario: { rol } } : null);
  const pantallas = new Map<string, Nodo["props"]>();
  const cargadas: string[] = [];
  const jsx = (type: Nodo["type"], props: Nodo["props"]): Nodo => ({ type, props });
  const navegador = () => ({ Navigator: "Navigator", Screen: "Screen" });
  const exports: { RootNavigator?: () => Nodo } = {};

  runInNewContext(outputText, {
    exports,
    require(path: string) {
      if (path === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
      if (path === "@nucleo/config") return { PAGOS_V2: pagosV2, AUTH_GOOGLE: !pagosV2 };
      if (path === "@nucleo/auth/AuthContext") return { esSesionV3: () => mock !== null, useAuth: () => ({ sesion, cargando: false }) };
      if (path === "@nucleo/auth/onboarding") return { siguientePaso };
      if (path === "@nucleo/theme") return { colors: {} };
      if (path === "@react-navigation/native") return { NavigationContainer: "NavigationContainer" };
      if (path === "@react-navigation/native-stack") return { createNativeStackNavigator: navegador };
      if (path === "@react-navigation/bottom-tabs") return { createBottomTabNavigator: navegador };
      if (path.startsWith("@pantallas/")) cargadas.push(path);
      return new Proxy({}, { get: (_obj, name) => name });
    },
  });

  function recorrer(arbol: Nodo | Nodo[] | undefined) {
    if (!arbol) return;
    if (Array.isArray(arbol)) {
      arbol.forEach(recorrer);
    } else if (arbol.type === "Screen") {
      pantallas.set(arbol.props.name!, arbol.props);
      if (typeof arbol.props.component === "function") recorrer(arbol.props.component());
    } else if (typeof arbol.type === "function") {
      recorrer(arbol.type(arbol.props));
    } else {
      recorrer(arbol.props.children);
    }
  }

  recorrer(exports.RootNavigator!());
  return { pantallas, cargadas };
}

test("apagado: pasajero abre Inicio, Precios y Mapa; chofer abre Turno y Mapa", () => {
  const pasajero = montarNavegacion(false, "pasajero");
  const chofer = montarNavegacion(false, "recolector");
  assert.deepEqual([...pasajero.pantallas.keys()], ["Tabs", "Inicio", "Precios", "Mapa"]);
  assert.equal(pasajero.pantallas.get("Precios")?.getComponent?.(), "PreciosScreen");
  assert.deepEqual([...chofer.pantallas.keys()], ["Turno", "Mapa"]);
  for (const { cargadas } of [pasajero, chofer]) {
    assert.ok(cargadas.every((path) => !/InicioPagosV2|Recargar|Pagar|Historial|Cobrar|CobrosHoy|MiLinea/.test(path)));
  }
});

test("encendido: las pantallas v2 vuelven y se cargan al abrirlas", () => {
  for (const [rol, rutas] of [
    ["pasajero", ["Inicio", "Pagar", "Historial", "Recargar"]],
    ["recolector", ["Cobrar", "CobrosHoy", "MiLinea"]],
  ] as const) {
    const { pantallas, cargadas } = montarNavegacion(true, rol);
    assert.ok(!pantallas.has("Turno"));
    assert.ok(cargadas.every((path) => !/InicioPagosV2|Recargar|Pagar|Historial|Cobrar|CobrosHoy|MiLinea/.test(path)));
    for (const ruta of rutas) {
      assert.equal(pantallas.get(ruta)?.getComponent?.(), ruta === "Inicio" ? "InicioPagosV2Screen" : ruta + "Screen");
    }
  }
});

test("los endpoints de pagos v2 solo llegan al adaptador HTTP con el flag encendido", async () => {
  const rutas = [
    "/billetera", "/recargas", "/movimientos", "/boletos", "/boletos/activos",
    "/sync/cobros", "/sync/cobros/id", "/sync/recibos", "/recolector/paquete", "/recolector/cobros?desde=2026-12-03",
    "/me/frecuentes",
  ];
  const permitidas = ["/lineas", "/mapa/unidades", "/ubicaciones", "/turno", "/pagos"];
  const llamadas: string[] = [];
  const adapter: AxiosAdapter = async (config) => {
    llamadas.push(config.url!);
    return { data: null, status: 200, statusText: "OK", headers: {}, config };
  };

  for (const url of rutas) {
    const peticion = api.request({ url, adapter });
    if (PAGOS_V2) await peticion;
    else await assert.rejects(peticion, /pagos v2 están desactivados/);
  }
  for (const url of permitidas) await api.request({ url, adapter });
  assert.deepEqual(llamadas, PAGOS_V2 ? [...rutas, ...permitidas] : permitidas);
});

test("Google y onboarding se abren según el estado de la cuenta y el rol", () => {
  assert.deepEqual([...montarNavegacion(false, null).pantallas.keys()], ["Google"]);
  assert.deepEqual([...montarNavegacion(true, null).pantallas.keys()], ["Login", "Registro"]);
  for (const cuenta of ["pasajeroNuevo", "soloTelefono"] as const) {
    assert.deepEqual([...montarNavegacion(false, null, cuenta).pantallas.keys()], ["Onboarding"]);
  }
  assert.deepEqual([...montarNavegacion(false, null, "pasajeroCompleto").pantallas.keys()], ["Tabs", "Inicio", "Precios", "Mapa"]);
  for (const cuenta of ["chofer", "choferSinUnidad"] as const) {
    assert.deepEqual([...montarNavegacion(false, null, cuenta).pantallas.keys()], ["Turno", "Mapa"]);
  }
});
