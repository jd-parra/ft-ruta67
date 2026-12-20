import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isAxiosError } from "axios";
import { io, type Socket } from "socket.io-client";

const bdDedicada = "postgres://integracion@127.0.0.1:55467/ruta67_v3_integracion";
const revision = "9df88cde7ffa813f71d5249291bbe3fe78db0f79";

async function iniciar() {
  const [, , rutaBackend, modo] = process.argv;
  assert(rutaBackend && ["--probar", "--servir"].includes(modo), "Uso: tsx scripts/integracionV3.ts <bk-ruta67> --probar|--servir");
  const puerto = modo === "--probar" ? 3468 : 3467;
  const origen = `http://127.0.0.1:${puerto}`;
  const backend = resolve(rutaBackend);
  const git = (...args: string[]) => execFileSync("git", ["-C", backend, ...args], { encoding: "utf8" }).trim();
  assert.equal(git("rev-parse", "HEAD"), revision);
  assert.equal(git("status", "--porcelain", "--untracked-files=no"), "");
  const modulo = (ruta: string) => import(pathToFileURL(resolve(backend, ruta)).href);

  Object.assign(process.env, {
    NODE_ENV: "test", DATABASE_URL: bdDedicada, DATABASE_URL_PRUEBAS: bdDedicada,
    JWT_SECRETO: randomBytes(32).toString("hex"), PAGOS_V2: "false", PGSSL: "false",
    GOOGLE_CLIENT_ID_WEB: modo === "--probar"
      ? "cliente-web-pruebas.apps.googleusercontent.com" : process.env.RUTA67_V3_GOOGLE_CLIENT_ID_WEB ?? "",
    EXPO_PUBLIC_API_URL: origen, EXPO_PUBLIC_API_V3: "true",
    EXPO_PUBLIC_USE_MOCKS: "false", EXPO_PUBLIC_PAGOS_V2: "false",
  });
  process.env.NOMINATIM_URL = modo === "--servir" ? process.env.RUTA67_V3_NOMINATIM_URL ?? "" : "";

  const { migrar } = await modulo("src/bd/migrar.js");
  const { pool } = await modulo("src/bd/pool.js");
  const { sembrar } = await modulo("src/bd/semilla.js");
  await migrar({ silencioso: true });
  const { rowCount } = await pool.query("SELECT 1 FROM pasaje.usuarios LIMIT 1");
  if (!rowCount) await sembrar();

  const { crearApp } = await modulo("src/app.js");
  const { iniciarTiempoReal } = await modulo("src/tiempoReal/socket.js");
  const { programarOperacionV3 } = await modulo("src/trabajos/operacionV3.js");
  const { vencerOperacion } = await modulo("src/modulos/v3/turnos.js");
  const servidor = createServer(crearApp());
  const tiempoReal = iniciarTiempoReal(servidor);
  servidor.listen(puerto, "127.0.0.1");
  await once(servidor, "listening");
  console.log(`API v3 ${revision.slice(0, 7)} en ${origen}/api/v1`);
  const operacion = modo === "--servir" ? programarOperacionV3() : null;
  const cerrar = async () => {
    await operacion?.stop();
    await tiempoReal.close();
    await pool.end();
  };
  if (modo === "--servir") {
    process.once("SIGINT", () => void cerrar());
    process.once("SIGTERM", () => void cerrar());
    return;
  }
  try {
    const { usarGoogleDePrueba, idTokenDe } = await modulo("pruebas/ayudantes/google.js");
    const { USUARIOS_SEMILLA } = await modulo("src/bd/datosSemilla.js");
    usarGoogleDePrueba();
    await probar(origen, idTokenDe, USUARIOS_SEMILLA, async (choferId: string) => {
      await pool.query("UPDATE pasaje.turnos SET ultima_actividad_en=now()-interval '21 min' WHERE chofer_id=$1 AND terminado_en IS NULL", [choferId]);
      await vencerOperacion();
    });
  } finally {
    await cerrar();
  }
}

function evento(socket: Socket, nombre: string) {
  return new Promise<unknown>((resolver, rechazar) => {
    const timer = setTimeout(() => {
      socket.off(nombre, recibir);
      rechazar(new Error(`Tiempo de espera agotado: ${nombre}`));
    }, 5000);
    function recibir(datos: unknown) {
      clearTimeout(timer);
      resolver(datos);
    }
    socket.once(nombre, recibir);
  });
}

async function probar(
  origen: string,
  idTokenDe: (cuenta: { sub: string; email: string; name: string }) => string,
  semilla: { correo: string; telefono: string; clave: string }[],
  vencerTurno: (choferId: string) => Promise<void>,
) {
  const { login, loginGoogle } = await import("../nucleo/api/authApi");
  const { api, setAuthToken } = await import("../nucleo/api/client");
  const { obtenerPerfil, actualizarPerfil, obtenerOnboarding, omitirPaso } = await import("../nucleo/api/perfilApi");
  const { obtenerLineas, obtenerTarifas, obtenerTramoEnVivo, obtenerUnidadesEnVivo } = await import("../nucleo/api/lineasApi");
  const { obtenerUnidadesMapa } = await import("../nucleo/api/mapaApi");
  const { obtenerInicio, obtenerTramosGuardados, guardarTramos } = await import("../nucleo/api/tramosApi");
  const { buscarLugares, resolverDestino } = await import("../nucleo/api/destinoApi");
  const { conectarSocket, desconectarSocket, escucharTramos, dejarTramos } = await import("../nucleo/realtime/socket");
  const turnos = await import("../nucleo/api/choferApi");

  async function esperarError(operacion: Promise<unknown>, estado: number, codigo: string) {
    try {
      await operacion;
    } catch (error) {
      if (!isAxiosError(error)) throw error;
      assert.equal(error.response?.status, estado, codigo);
      assert.equal(error.response?.data?.error?.codigo, codigo);
      return error.response?.data?.error?.detalle;
    }
    assert.fail(`Se esperaba ${estado} ${codigo}`);
  }
  const cuenta = (email: string) => ({ sub: email, email, name: "Integración v3" });
  const pasajero = await loginGoogle(idTokenDe(cuenta(`prueba-${randomUUID()}@ruta67.test`)));
  assert.equal(pasajero.nuevo, true);
  assert.equal(pasajero.usuario.telefono, null);
  assert.equal((await loginGoogle(idTokenDe(cuenta(pasajero.usuario.correo!)))).nuevo, false);
  setAuthToken(pasajero.token);
  assert.equal((await obtenerPerfil(pasajero.token)).id, pasajero.usuario.id);
  assert.equal((await obtenerOnboarding()).pasos.find((p) => p.id === "telefono")?.obligatorio, false);
  await omitirPaso("telefono");
  await esperarError(actualizarPerfil({ telefono: semilla[0].telefono }), 409, "CONFLICTO");
  const perfil = await actualizarPerfil({ categoria: "estudiante", ubicacion: { lat: 8.5941, lng: -71.1446 } });
  assert.deepEqual(perfil.ubicacion, { lat: 8.594, lng: -71.145 });
  assert.equal(perfil.categoria, "estudiante");
  console.log("OK Google de prueba, GET/PATCH /me, onboarding sin teléfono y conflicto de teléfono");

  const lineas = await obtenerLineas();
  const tarifas = await obtenerTarifas();
  assert(tarifas.tabulador.urbanoMinimo > 0);
  const linea = lineas.find((l) => l.codigo === 1)!;
  const tramo = linea.tramos[0];
  const parada = tramo.recorridos.ida.paradas[0];
  assert(tramo.precios.general >= tramo.precios.estudiante);
  assert.equal((await obtenerInicio()).abierto, null);
  const guardado = { lineaCodigo: linea.codigo, tramoCodigo: tramo.codigo, orden: 0 };
  await guardarTramos([guardado]);
  assert.deepEqual(await obtenerTramosGuardados(), [guardado]);
  assert.equal((await obtenerInicio()).abierto?.tramo.id, tramo.id);
  await esperarError(guardarTramos(Array.from({ length: 11 }, (_, orden) => ({ ...guardado, orden }))), 400, "VALIDACION");
  const lugares = await buscarLugares(parada.nombre, true);
  assert(lugares.some((l) => l.fuente === "parada" && l.nombre === parada.nombre));
  assert((await resolverDestino(parada)).exactos.length > 0);
  assert((await resolverDestino({ lat: 9, lng: -71 }, parada)).cercanos.length > 0);
  console.log("OK catálogo, tarifas, guardados, Inicio y destino por parada/pin con origen opcional");

  const chofer = await loginGoogle(idTokenDe(cuenta("carlos.chofer@ruta67.test")));
  const recolector = await loginGoogle(idTokenDe(cuenta("luis.recolector@ruta67.test")));
  const sinUnidad = await loginGoogle(idTokenDe(cuenta("nelson.chofer@ruta67.test")));
  assert(chofer.usuario.unidad);
  assert.equal(recolector.usuario.unidad?.codigo, chofer.usuario.unidad.codigo);
  const credenciales = semilla.find((u) => u.correo === chofer.usuario.correo)!;
  const respaldo = await login({ telefono: credenciales.telefono, clave: credenciales.clave });
  assert.equal((await obtenerPerfil(respaldo.token)).unidad?.codigo, chofer.usuario.unidad.codigo);
  setAuthToken(sinUnidad.token);
  await esperarError(turnos.obtenerTurno(), 409, "SIN_UNIDAD");
  setAuthToken(recolector.token);
  assert.equal((await turnos.obtenerTurnoRecolector()).permisos, null);
  await esperarError(turnos.enviarUbicacion(parada.lat, parada.lng), 403, "ROL_INVALIDO");

  const mapa = conectarSocket(pasajero.token);
  assert(mapa);
  const [vistaRecolector, vistaChofer] = [recolector, chofer].map(({ token }) =>
    io(origen, { auth: { token }, transports: ["websocket"], reconnection: false, timeout: 5000 }));
  const clave = `${linea.codigo}-${tramo.codigo}`;
  escucharTramos([clave]);
  escucharTramos([clave]);
  try {
    await Promise.all([mapa, vistaRecolector, vistaChofer].map((socket) => evento(socket, "connect")));
    dejarTramos([clave]);
    // El acuse vacío espera a que el servidor procese la suscripción anterior.
    assert.deepEqual(await mapa.timeout(3000).emitWithAck("tramo:escuchar", { tramos: [] }), { ok: true });
    setAuthToken(chofer.token);
    if ((await turnos.obtenerTurno()).turno) await turnos.terminarTurno();
    const [inicioTurno] = await Promise.all([
      turnos.empezarTurno(tramo.codigo, "ida"),
      evento(vistaRecolector, "unidad:estado"),
    ]);
    assert.equal(inicioTurno.unidad.codigo, chofer.usuario.unidad.codigo);
    setAuthToken(recolector.token);
    assert.equal((await turnos.obtenerTurnoRecolector()).turno?.id, inicioTurno.id);
    setAuthToken(chofer.token);
    await turnos.actualizarTurno({ estado: "en_parada", salidaEnMin: 5 });
    await turnos.actualizarTurno({ estado: "en_ruta" });
    const [ubicacion] = await Promise.all([
      evento(mapa, "unidad:ubicacion"),
      turnos.enviarUbicacion(parada.lat, parada.lng),
    ]);
    assert.equal((ubicacion as { tramoCodigo: number }).tramoCodigo, tramo.codigo);
    setAuthToken(pasajero.token);
    assert.equal((await obtenerTramoEnVivo(linea.codigo, tramo.codigo)).enRuta, 1);
    assert((await obtenerUnidadesEnVivo([`${linea.codigo}-${tramo.codigo}`])).some((u) => u.unidadCodigo === inicioTurno.unidad.codigo));
    assert((await obtenerUnidadesMapa()).some((u) => u.unidadCodigo === inicioTurno.unidad.codigo));
    assert.equal((await obtenerInicio()).guardados[0].enRuta, 1);
    setAuthToken(chofer.token);
    const [provisional] = await Promise.all([
      turnos.crearParadaProvisional(linea.codigo, tramo.codigo, {
        sentido: "ida", nombre: "Desvío integración", motivo: "Prueba", horas: 1, lat: parada.lat, lng: parada.lng,
      }),
      evento(mapa, "tramo:actualizado"),
    ]);
    await turnos.quitarParada(provisional.id);
    const suspendida = await turnos.suspenderParada(parada.id, "Prueba", 1);
    assert.equal(suspendida.suspendida?.motivo, "Prueba");
    await turnos.reanudarParada(parada.id);
    await turnos.terminarTurno(true);
    await turnos.empezarTurno(tramo.codigo, "vuelta");
    const [cierre] = await Promise.all([evento(vistaChofer, "turno:cerrado"), vencerTurno(chofer.usuario.id)]);
    assert.deepEqual(cierre, { motivo: "sin_senal" });
    assert.deepEqual(await esperarError(turnos.enviarUbicacion(parada.lat, parada.lng), 409, "SIN_TURNO"), { motivo: "sin_senal" });
    dejarTramos([clave]);
    const rechazoSuscripcion = await mapa.timeout(3000).emitWithAck("tramo:escuchar", { tramos: ["0-1"] });
    assert.equal(rechazoSuscripcion.error.codigo, "VALIDACION");
    if (rechazoSuscripcion.error.mensaje.includes("?")) {
      console.log(`DEFECTO API: tramo:escuchar inválido responde "${rechazoSuscripcion.error.mensaje}"`);
    }
    const central = semilla.find((u) => u.correo === "central.merida@ruta67.test")!;
    const sesionCentral = await login({ telefono: central.telefono, clave: central.clave });
    const vigenteDesde = new Date(Date.now() + 365 * 86_400_000).toISOString();
    setAuthToken(sesionCentral.token);
    const [aviso] = await Promise.all([
      evento(mapa, "tarifa:aviso"),
      api.post("/central/tabuladores", { ...tarifas.tabulador, vigenteDesde }),
    ]);
    assert.equal((aviso as { vigenteDesde: string }).vigenteDesde, vigenteDesde);
    assert.equal(typeof (aviso as { mensaje: string }).mensaje, "string");
    const legado = await fetch(`${origen}/api/v1/billetera`, { headers: { Authorization: `Bearer ${pasajero.token}` } });
    assert.equal(legado.status, 404);
    assert.equal((await legado.json()).error.codigo, "NO_ENCONTRADO");
    console.log("OK turnos, recolector, mapa, WebSocket, paradas, tarifa:aviso, cierre por inactividad y pagos v2 desactivados");
  } finally {
    desconectarSocket();
    vistaRecolector.disconnect();
    vistaChofer.disconnect();
  }
}

void iniciar().catch((error: unknown) => {
  // Axios incluye credenciales y cabeceras en el objeto de error. Solo imprimimos el diagnóstico.
  console.error(error instanceof Error ? error.message : "Falló la integración");
  process.exit(1);
});
