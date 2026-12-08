import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { codigoDeError } from "../../api/errores";
import { motivoDeSinTurno } from "../../ubicacion/cierreTurno";
import {
  actualizarTurnoMock,
  alCambiarUnidadMock,
  alCerrarTurnoMock,
  aplicarParadasMock,
  cerrarTurnoPorBackendMock,
  configurarChoferMock,
  configurarRecolectorMock,
  crearParadaProvisionalMock,
  empezarTurnoMock,
  enviarUbicacionMock,
  obtenerTurnoMock,
  obtenerTurnoRecolectorMock,
  PERMISOS_MOCK,
  quitarParadaMock,
  reanudarParadaMock,
  reiniciarChoferMock,
  simularChoferMock,
  suspenderParadaMock,
  terminarTurnoMock,
  UNIDAD_MOCK,
} from "./chofer";
import type { UnidadEnVivo } from "../../types/lineas";
import { idMock, lineasMock } from "./lineas";

const AHORA = Date.parse("2026-12-07T12:00:00Z");
const codigo = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return codigoDeError(e);
  }
  return null;
};
const paradasDe = (lineas = aplicarParadasMock(lineasMock(AHORA), AHORA), sentido: "ida" | "vuelta" = "ida") =>
  lineas.find((l) => l.codigo === 3)!.tramos[0].recorridos[sentido].paradas;

beforeEach(() => reiniciarChoferMock());

test("sin unidad, GET /turno responde 409 SIN_UNIDAD", () => {
  configurarChoferMock(null);
  assert.equal(codigo(obtenerTurnoMock), "SIN_UNIDAD");
  assert.equal(codigo(() => empezarTurnoMock(1, "ida")), "SIN_UNIDAD");
});

test("empezar, cambiar el turno y terminarlo con Fuera de servicio", () => {
  assert.equal(obtenerTurnoMock().turno, null);
  assert.equal(codigo(enviarUbicacionMock), "SIN_TURNO");
  assert.equal(codigo(() => empezarTurnoMock(9, "ida")), "TRAMO_INVALIDO");

  const turno = empezarTurnoMock(1, "ida", AHORA);
  assert.deepEqual(turno.unidad, UNIDAD_MOCK);
  assert.equal(turno.estado, "en_ruta");
  assert.equal(obtenerTurnoMock().turno?.tramoCodigo, 1);
  enviarUbicacionMock();

  assert.equal(actualizarTurnoMock({ sentido: "vuelta" }).sentido, "vuelta");
  assert.equal(codigo(() => actualizarTurnoMock({ tramoCodigo: 9 })), "TRAMO_INVALIDO");
  const enParada = actualizarTurnoMock({ estado: "en_parada", salidaEnMin: 10 }, AHORA);
  assert.equal(enParada.salidaEstimadaEn, new Date(AHORA + 600_000).toISOString());
  assert.equal(actualizarTurnoMock({ estado: "en_parada", salidaEnMin: null }).salidaEstimadaEn, null);
  assert.equal(actualizarTurnoMock({ estado: "en_ruta" }).salidaEstimadaEn, null);

  terminarTurnoMock();
  assert.equal(obtenerTurnoMock().turno, null);
  assert.equal(codigo(enviarUbicacionMock), "SIN_TURNO");
  assert.equal(codigo(() => terminarTurnoMock()), "SIN_TURNO");
});

test("Terminé por hoy solo con el permiso cerrarJornada", () => {
  configurarChoferMock({ ...UNIDAD_MOCK }, { ...PERMISOS_MOCK, cerrarJornada: false });
  empezarTurnoMock(1, "ida");
  assert.equal(codigo(() => terminarTurnoMock(true)), "SIN_PERMISO");
  assert.ok(obtenerTurnoMock().turno);

  configurarChoferMock({ ...UNIDAD_MOCK }, { ...PERMISOS_MOCK, cerrarJornada: true });
  terminarTurnoMock(true);
  assert.equal(obtenerTurnoMock().turno, null);
});

test("el cierre por el backend avisa con turno:cerrado o responde SIN_TURNO con detalle.motivo", () => {
  const avisos: string[] = [];
  const dejar = alCerrarTurnoMock((m) => avisos.push(m));
  empezarTurnoMock(1, "ida");
  cerrarTurnoPorBackendMock("unidad_reasignada");
  assert.deepEqual(avisos, ["unidad_reasignada"]);
  assert.equal(obtenerTurnoMock().turno, null);

  empezarTurnoMock(1, "ida");
  cerrarTurnoPorBackendMock("sin_senal", false);
  assert.equal(avisos.length, 1);
  try {
    enviarUbicacionMock();
    assert.fail("debió responder SIN_TURNO");
  } catch (e) {
    assert.equal(codigoDeError(e), "SIN_TURNO");
    assert.match(motivoDeSinTurno(e), /20 min/);
  }
  dejar();

  // Al empezar de nuevo el motivo anterior se olvida.
  empezarTurnoMock(1, "ida");
  terminarTurnoMock();
  try {
    enviarUbicacionMock();
  } catch (e) {
    assert.deepEqual((e as { response: { data: { error: { detalle?: unknown } } } }).response.data.error.detalle, undefined);
  }
});

test("poner y quitar una parada provisional: sale en las líneas (mapa del pasajero)", () => {
  const datos = { sentido: "ida" as const, nombre: "Frente a la panadería", lat: 8.575, lng: -71.18, motivo: "Accidente", horas: 3 };
  assert.equal(codigo(() => crearParadaProvisionalMock(3, 1, datos, AHORA)), "SIN_TURNO");
  empezarTurnoMock(1, "ida");
  assert.equal(codigo(() => crearParadaProvisionalMock(1, 1, datos, AHORA)), "TRAMO_INVALIDO");
  assert.equal(codigo(() => crearParadaProvisionalMock(3, 1, { ...datos, horas: 13 }, AHORA)), "VALIDACION");
  assert.equal(codigo(() => crearParadaProvisionalMock(3, 1, { ...datos, horas: 0 }, AHORA)), "VALIDACION");

  const parada = crearParadaProvisionalMock(3, 1, datos, AHORA);
  assert.equal(parada.tipo, "provisional");
  assert.equal(parada.provisional?.creadaPor, "chofer");
  assert.equal(parada.provisional?.hasta, new Date(AHORA + 3 * 3_600_000).toISOString());
  // Cae junto a «Av. Las Américas» (orden 2): el backend la ubica después de esa.
  assert.equal(parada.orden, 2.5);

  const ida = paradasDe();
  assert.ok(ida.some((p) => p.id === parada.id));
  assert.deepEqual(ida.map((p) => p.orden), [...ida.map((p) => p.orden)].sort((a, b) => a - b));
  assert.ok(!paradasDe(undefined, "vuelta").some((p) => p.id === parada.id));

  // Se vence sola.
  const despues = aplicarParadasMock(lineasMock(AHORA), AHORA + 4 * 3_600_000);
  assert.ok(!paradasDe(despues).some((p) => p.id === parada.id));

  quitarParadaMock(parada.id);
  assert.ok(!paradasDe().some((p) => p.id === parada.id));

  // La provisional de los datos de prueba también se puede quitar; una fija no.
  quitarParadaMock(idMock(103));
  assert.ok(!paradasDe().some((p) => p.id === idMock(103)));
  assert.equal(codigo(() => quitarParadaMock(idMock(101))), "SIN_PERMISO");
});

test("Hoy no paro aquí sobre una fija, y volver a parar", () => {
  empezarTurnoMock(1, "ida");
  assert.equal(codigo(() => suspenderParadaMock(idMock(101), "Obras", 0, AHORA)), "VALIDACION");
  assert.equal(codigo(() => suspenderParadaMock(idMock(999), "Obras", 2, AHORA)), "NO_ENCONTRADO");
  const suspendida = suspenderParadaMock(idMock(101), "Obras", 2, AHORA);
  assert.equal(suspendida.suspendida?.motivo, "Obras");
  assert.equal(paradasDe().find((p) => p.id === idMock(101))?.suspendida?.motivo, "Obras");

  reanudarParadaMock(idMock(101));
  assert.equal(paradasDe().find((p) => p.id === idMock(101))?.suspendida, null);
  // La que ya venía suspendida en los datos de prueba también se reanuda.
  reanudarParadaMock(idMock(102));
  assert.equal(paradasDe().find((p) => p.id === idMock(102))?.suspendida, null);
});

test("cambiar al segundo tramo de la línea 3 y poner ahí una provisional", () => {
  empezarTurnoMock(1, "ida");
  assert.equal(actualizarTurnoMock({ tramoCodigo: 2 }).tramoCodigo, 2);
  const datos = { sentido: "vuelta" as const, nombre: "Desvío", lat: 8.58, lng: -71.17, motivo: "Cierre", horas: 2 };
  const parada = crearParadaProvisionalMock(3, 2, datos, AHORA);
  const parroquia = aplicarParadasMock(lineasMock(AHORA), AHORA).find((l) => l.codigo === 3)!.tramos[1];
  assert.equal(parroquia.nombre, "Centro – La Parroquia");
  assert.ok(parroquia.recorridos.vuelta.paradas.some((p) => p.id === parada.id));
  assert.ok(!paradasDe().some((p) => p.id === parada.id));
});

test("recolector: GET /turno ve el turno de su unidad con permisos null, y nada más", () => {
  configurarRecolectorMock(null);
  assert.equal(codigo(obtenerTurnoRecolectorMock), "SIN_UNIDAD");

  configurarRecolectorMock({ ...UNIDAD_MOCK });
  assert.deepEqual(obtenerTurnoRecolectorMock(), { unidad: UNIDAD_MOCK, permisos: null, turno: null });
  for (const accion of [
    () => empezarTurnoMock(1, "ida"),
    () => actualizarTurnoMock({ estado: "en_parada" }),
    () => terminarTurnoMock(),
    enviarUbicacionMock,
    () => crearParadaProvisionalMock(3, 1, { sentido: "ida", nombre: "X", lat: 8.58, lng: -71.17, motivo: "Y", horas: 1 }),
    () => suspenderParadaMock(idMock(101), "Obras", 2),
    () => reanudarParadaMock(idMock(101)),
    () => quitarParadaMock(idMock(103)),
  ]) {
    assert.equal(codigo(accion), "ROL_INVALIDO");
  }

  // El chofer (en otro teléfono) empieza su turno: el recolector lo ve, y le llega unidad:estado.
  const eventos: UnidadEnVivo[] = [];
  const dejar = alCambiarUnidadMock((u) => eventos.push(u));
  configurarChoferMock({ ...UNIDAD_MOCK });
  empezarTurnoMock(2, "ida", AHORA);
  actualizarTurnoMock({ estado: "en_parada", salidaEnMin: 5 }, AHORA);
  configurarRecolectorMock({ ...UNIDAD_MOCK });
  assert.equal(obtenerTurnoRecolectorMock().turno?.tramoCodigo, 2);
  assert.deepEqual(eventos.map((u) => [u.tramoCodigo, u.estado, u.hacia]), [[2, "en_ruta", "La Parroquia"], [2, "en_parada", "La Parroquia"]]);

  // Otra unidad no ve ese turno.
  configurarRecolectorMock({ ...UNIDAD_MOCK, id: idMock(777), codigo: 777 });
  assert.equal(obtenerTurnoRecolectorMock().turno, null);

  configurarChoferMock({ ...UNIDAD_MOCK });
  terminarTurnoMock();
  assert.equal(eventos.at(-1)?.estado, "fuera_de_servicio");
  dejar();
});

test("simularChoferMock: empieza en la parada, sale a ruta y cambia de tramo", () => {
  configurarRecolectorMock({ ...UNIDAD_MOCK });
  const estados: string[] = [];
  const dejar = alCambiarUnidadMock((u) => estados.push(`${u.tramoCodigo}-${u.sentido}-${u.estado}`));
  simularChoferMock(AHORA);
  simularChoferMock(AHORA);
  simularChoferMock(AHORA);
  assert.deepEqual(estados, ["1-ida-en_parada", "1-ida-en_ruta", "2-vuelta-en_parada"]);
  assert.equal(obtenerTurnoRecolectorMock().turno?.tramoCodigo, 2);
  dejar();
});
