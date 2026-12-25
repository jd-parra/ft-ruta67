import assert from "node:assert/strict";
import test from "node:test";
import { lineasMock, tarifasMock, tramoEnVivoMock, unidadesEnVivoMock } from "../mocks/v3/lineas";
import { crearSimuladorTramos, type EventoTramoSimulado } from "../realtime/simuladorTramos";
import {
  aplicarEvento, claveDeEvento, crearSuscripcionTramo, estadoUnidad, gpsReciente, precioConTabulador, type EventoTramo,
} from "./tramoEnVivo";

const ahora = Date.parse("2026-12-05T12:00:00Z");

test("al cambiar de tramo se deja de escuchar el anterior: el simulador ya no manda sus eventos", () => {
  const recibidos: EventoTramoSimulado[] = [];
  // Unidades en los dos tramos del mock (3-1 y 1-1) para que el de destino también tenga eventos.
  const unidades = [
    ...unidadesEnVivoMock(ahora),
    { ...unidadesEnVivoMock(ahora)[0], unidadCodigo: 201, placa: "AZ001AA", lineaCodigo: 1, hacia: "Chorros de Milla" },
  ];
  const simulador = crearSimuladorTramos((e) => recibidos.push(e), ahora, unidades);
  const suscripcion = crearSuscripcionTramo(simulador);

  suscripcion.cambiar("3-1");
  simulador.avanzar(ahora);
  simulador.avanzar(ahora + 3000);
  assert.ok(recibidos.some((e) => claveDeEvento(e) === "3-1"));

  suscripcion.cambiar("1-1");
  assert.equal(suscripcion.actual, "1-1");
  recibidos.length = 0;
  for (let i = 2; i < 10; i++) simulador.avanzar(ahora + i * 3000);
  assert.ok(recibidos.length > 0, "el tramo nuevo sí manda eventos");
  assert.ok(recibidos.every((e) => claveDeEvento(e) === "1-1"), "no llega nada del tramo anterior");

  suscripcion.cambiar(null);
  recibidos.length = 0;
  simulador.avanzar(ahora + 60_000);
  assert.equal(recibidos.length, 0);
});

test("los eventos del simulador mueven las unidades del tramo abierto", () => {
  let vivo = tramoEnVivoMock(3, 1, ahora)!;
  const inicial = vivo.unidades.find((u) => u.unidadCodigo === 102)!.ubicacion!;
  const simulador = crearSimuladorTramos((e) => (vivo = aplicarEvento(vivo, e)), ahora);
  simulador.escuchar(["3-1"]);
  for (let i = 0; i < 4; i++) simulador.avanzar(ahora + i * 3000);
  const movida = vivo.unidades.find((u) => u.unidadCodigo === 102)!.ubicacion!;
  assert.notDeepEqual([movida.lat, movida.lng], [inicial.lat, inicial.lng]);
  assert.equal(vivo.unidades.length, 5);
  assert.equal(vivo.enRuta, 2);
});

test("aplicarEvento: unidad nueva, cambio de tramo, fin de jornada y tramo actualizado", () => {
  const vivo = tramoEnVivoMock(3, 1, ahora)!;
  const nueva: EventoTramo = {
    nombre: "unidad:ubicacion",
    datos: {
      unidadCodigo: 150, placa: "XX000XX", lineaCodigo: 3, tramoCodigo: 1, sentido: "ida", hacia: "Ejido",
      estado: "en_ruta", lat: 8.59, lng: -71.15, actualizadoEn: new Date(ahora).toISOString(),
    },
  };
  const conNueva = aplicarEvento(vivo, nueva);
  assert.equal(conNueva.unidades.length, 6);
  assert.equal(conNueva.enRuta, 3);
  // En ruta primero.
  assert.deepEqual(conNueva.unidades.slice(0, 3).map((u) => u.estado), ["en_ruta", "en_ruta", "en_ruta"]);

  // Evento de otro tramo: no cambia nada (ni siquiera la referencia).
  assert.equal(aplicarEvento(vivo, { ...nueva, datos: { ...nueva.datos, tramoCodigo: 2 } }), vivo);

  // La unidad se pasa a otro tramo: sale de la lista.
  const u102 = vivo.unidades.find((u) => u.unidadCodigo === 102)!;
  const sinElla = aplicarEvento(vivo, { nombre: "unidad:estado", datos: { ...u102, tramoCodigo: 2 } });
  assert.equal(sinElla.unidades.length, 4);
  assert.equal(sinElla.enRuta, 1);

  // Termina por hoy: queda al final.
  const fin = aplicarEvento(vivo, { nombre: "unidad:estado", datos: { ...u102, estado: "fin_de_jornada", ubicacion: null } });
  assert.equal(fin.unidades.at(-1)?.estado, "fin_de_jornada");
  assert.equal(fin.enRuta, 1);

  const tramo = { ...vivo.tramo, nombre: "Centro – Ejido (desvío)" };
  assert.equal(aplicarEvento(vivo, { nombre: "tramo:actualizado", datos: tramo }).tramo.nombre, "Centro – Ejido (desvío)");
  assert.equal(aplicarEvento(vivo, { nombre: "tramo:actualizado", datos: { ...tramo, id: "otro" } }), vivo);
});

test("las cajas muestran los cuatro estados y «sin señal»", () => {
  const vivo = tramoEnVivoMock(3, 1, ahora)!;
  const textos = vivo.unidades.map((u) => estadoUnidad(u, ahora));
  assert.deepEqual(textos.map((t) => t.texto), ["En ruta", "En ruta", "Sale en 10 min", "En parada · sin hora", "Ya no sale hoy"]);
  assert.deepEqual(textos.map((t) => t.sinSenal), [false, true, false, false, false]);
  // Los minutos se cuentan contra la hora actual.
  assert.equal(estadoUnidad(vivo.unidades[2], ahora + 4 * 60_000).texto, "Sale en 6 min");
  assert.equal(estadoUnidad(vivo.unidades[2], ahora + 11 * 60_000).texto, "Saliendo");
  // Una ubicación de hace más de 5 min también es «sin señal».
  assert.equal(estadoUnidad(vivo.unidades[0], ahora + 6 * 60_000).sinSenal, true);
});

test("un autobús solo tiene GPS reciente si la marca temporal es válida y tiene menos de cinco minutos", () => {
  const marca = new Date(ahora).toISOString();
  assert.equal(gpsReciente(marca, ahora), true);
  assert.equal(gpsReciente(new Date(ahora - 5 * 60_000 + 1).toISOString(), ahora), true);
  assert.equal(gpsReciente(new Date(ahora - 5 * 60_000).toISOString(), ahora), false);
  assert.equal(gpsReciente(new Date(ahora + 1).toISOString(), ahora), false);
  assert.equal(gpsReciente("no-es-fecha", ahora), false);
});

test("precio con el tabulador próximo, por categoría", () => {
  const { proximo } = tarifasMock(ahora);
  const [chorros, ejido] = lineasMock(ahora);
  assert.equal(precioConTabulador(chorros, chorros.tramos[0], proximo, "general"), 25000);
  assert.equal(precioConTabulador(chorros, chorros.tramos[0], proximo, "estudiante"), 12500);
  assert.equal(precioConTabulador(ejido, ejido.tramos[0], proximo, "general"), 28000);
  assert.equal(precioConTabulador(ejido, { km: 9, tarifaManual: 30000 }, proximo, "exonerado"), 15000);
});
