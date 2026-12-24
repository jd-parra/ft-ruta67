import { useEffect, useRef, useState } from "react";
import { NativeModules, Pressable, StyleSheet, TurboModuleRegistry, View } from "react-native";
import type { WebView as WebViewType, WebViewMessageEvent } from "react-native-webview";
import { Ionicons } from "@expo/vector-icons";
import { formatearBs, formatearFechaHora } from "@componentes/formato";
import type { ExtremoRuta } from "@nucleo/mapa/dibujoInicio";
import { colors, radius, sombra } from "@nucleo/theme";
import type { Parada, Punto, TrazoRuta, UnidadMapa } from "@nucleo/types/mapa";
import { LEAFLET_CSS, LEAFLET_JS } from "./mapa/leaflet.generado";

// Centro de Mérida (tarea 3 del frontend).
export const CENTRO_MERIDA = { lat: 8.5897, lng: -71.1561 };

// react-native-webview lanza error al importarse si el APK no lo trae (build viejo).
export const mapaDisponible = (TurboModuleRegistry.get("RNCWebViewModule") ?? NativeModules.RNCWebViewModule) != null;
const cargarWebView = (): typeof WebViewType => require("react-native-webview").WebView;

export type { TrazoRuta };

interface Props {
  unidades: UnidadMapa[];
  /** Recorridos a dibujar; al cambiar `enfoque` el mapa también se acerca a ellos. */
  trazos?: TrazoRuta[];
  /** Paradas fijas y provisionales (v3). Las provisionales y las suspendidas se ven distinto. */
  paradas?: Parada[];
  paradaDescenso?: Parada | null;
  /** Cuando cambia, el mapa se acerca a las unidades visibles (p. ej. al elegir una línea). */
  enfoque?: string;
  /** Código de la unidad del recolector: se dibuja resaltada. */
  miUnidad?: number | null;
  /** Ubicación del teléfono (punto azul). */
  miUbicacion?: Punto | null;
  /** En Inicio, la cámara sigue los límites del tramo al seleccionarlo. */
  extremos?: ExtremoRuta[];
  encuadrarSeleccion?: boolean;
  centrarUbicacion?: number;
  etiquetaPunto?: string;
  centrarPinInicial?: boolean;
  /** Pin elegido por el usuario (onboarding, «¿Qué pasa por aquí?», parada provisional). */
  punto?: Punto | null;
  /**
   * Con esta función, tocar el mapa pone el pin y se puede arrastrar. Recibe el punto nuevo;
   * quien usa el mapa decide si lo guarda en `punto` (el pin se mueve en el acto igual).
   */
  onElegirPunto?: (p: Punto) => void;
  /** Color de todas las unidades (el del tramo abierto). Sin él, un color por línea. */
  colorUnidades?: string;
  /**
   * Unidad tocada (en el mapa o en una caja): se pinta de otro color y el mapa la centra.
   * `vez` cambia en cada toque, para volver a centrarla aunque ya estuviera resaltada.
   */
  resaltada?: { codigo: number; vez: number } | null;
  /** Al tocar una unidad en el mapa. */
  onTocarUnidad?: (codigo: number) => void;
}

type MensajeMapa = { tipo: "listo" } | { tipo: "punto"; lat: number; lng: number } | { tipo: "unidad"; codigo: number };

/** Mapa Leaflet (incluido en la app, teselas de OpenStreetMap sin clave) dentro de un WebView. */
export function MapaUnidades({
  unidades,
  trazos = [],
  paradas = [],
  paradaDescenso,
  enfoque,
  miUnidad = null,
  miUbicacion = null,
  extremos,
  encuadrarSeleccion = false,
  centrarUbicacion,
  etiquetaPunto,
  centrarPinInicial = false,
  punto = null,
  onElegirPunto,
  colorUnidades,
  resaltada = null,
  onTocarUnidad,
}: Props) {
  const WebView = useRef(cargarWebView()).current;
  const web = useRef<WebViewType>(null);
  const [listo, setListo] = useState(false);
  const enfoqueAplicado = useRef<string | undefined>(undefined);
  const alElegir = useRef(onElegirPunto);
  alElegir.current = onElegirPunto;
  const alTocarUnidad = useRef(onTocarUnidad);
  alTocarUnidad.current = onTocarUnidad;
  const eligiendo = onElegirPunto != null;
  const enfocarTramo = extremos !== undefined;

  const js = (codigo: string) => web.current?.injectJavaScript(`${codigo}; true;`);

  useEffect(() => {
    if (!listo) return;
    const ajustar = !enfocarTramo && enfoque !== enfoqueAplicado.current;
    enfoqueAplicado.current = enfoque;
    js(`window.actualizar(${JSON.stringify(unidades)}, ${ajustar}, ${JSON.stringify(miUnidad)}, ${JSON.stringify(colorUnidades ?? null)}, ${encuadrarSeleccion})`);
  }, [listo, unidades, enfoque, miUnidad, colorUnidades, enfocarTramo, encuadrarSeleccion]);

  // Después de `actualizar`: el marcador de la unidad ya existe cuando se centra.
  useEffect(() => {
    if (!listo) return;
    js(`window.resaltar(${JSON.stringify(resaltada?.codigo ?? null)}, ${!encuadrarSeleccion})`);
  }, [listo, resaltada?.codigo, resaltada?.vez, encuadrarSeleccion]);

  // Los recorridos van antes que las unidades: el encuadre de las unidades (si hay) manda.
  const enfoqueTrazos = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!listo) return;
    const ajustar = !enfocarTramo && enfoque !== enfoqueTrazos.current && unidades.length === 0;
    enfoqueTrazos.current = enfoque;
    const lista = trazos.map((t) => ({
      trazo: t.trazo,
      color: t.color ?? COLOR_TRAZO,
      vuelta: t.sentido === "vuelta",
      titulo: t.lineaNombre,
      detalle: t.tramoNombre + (t.hacia ? ` · hacia ${t.hacia}` : ""),
      precio: formatearBs(t.tarifa),
    }));
    js(`window.trazos(${JSON.stringify(lista)}, ${ajustar})`);
  }, [listo, trazos, enfoque, unidades.length, enfocarTramo]);

  useEffect(() => {
    if (!listo) return;
    // Los textos se arman aquí: la hora va en el formato del resto de la app.
    const lista = [...paradas, ...(paradaDescenso ? [paradaDescenso] : [])].map((p) => {
      const aviso = p.tipo === "provisional" ? p.provisional : p.suspendida;
      const descenso = p === paradaDescenso;
      return {
        id: p.id,
        lat: p.lat,
        lng: p.lng,
        estilo: descenso ? "descenso" : p.tipo === "provisional" ? "provisional" : p.suspendida ? "suspendida" : "fija",
        nombre: p.nombre,
        etiqueta: descenso ? "Parada de bajada" : p.tipo === "provisional" ? "Parada provisional" : p.suspendida ? "Hoy no se para aquí" : "Parada",
        motivo: aviso?.motivo ?? null,
        hasta: aviso?.hasta ? `Hasta: ${formatearFechaHora(aviso.hasta)}` : null,
      };
    });
    const destino = punto && etiquetaPunto ? { ...punto, nombre: etiquetaPunto } : null;
    js(`window.paradas(${JSON.stringify(lista)}, ${JSON.stringify(extremos ?? [])}, ${JSON.stringify(destino)})`);
  }, [listo, paradas, extremos, paradaDescenso, punto, etiquetaPunto]);

  useEffect(() => {
    if (!listo) return;
    if (miUbicacion) js(`window.miUbicacion(${miUbicacion.lat}, ${miUbicacion.lng}, ${enfocarTramo || centrarUbicacion != null})`);
    else js("window.miUbicacion(null)");
  }, [listo, miUbicacion, enfocarTramo, centrarUbicacion != null]);

  const enfoqueTramo = useRef<string | undefined>(undefined);
  const seleccionEncuadrada = useRef<typeof resaltada>(null);
  useEffect(() => {
    if (!listo || (!extremos && !encuadrarSeleccion)) return;
    const destinoMarcado = etiquetaPunto && punto;
    const tieneTramo = Boolean(destinoMarcado || (extremos && (extremos.length > 0 || trazos.length > 0 || paradas.length > 0)));
    const ajustar = tieneTramo && enfoqueTramo.current !== enfoque;
    if (tieneTramo) enfoqueTramo.current = enfoque;
    else enfoqueTramo.current = undefined;

    const puntos = [
      ...(destinoMarcado ? [[destinoMarcado.lat, destinoMarcado.lng]] : []),
      ...trazos.flatMap((t) => t.trazo),
      ...(extremos ?? []).map((p) => [p.lat, p.lng]),
      ...paradas.map((p) => [p.lat, p.lng]),
      ...(paradaDescenso ? [[paradaDescenso.lat, paradaDescenso.lng]] : []),
    ];
    const nuevaSeleccion = encuadrarSeleccion && resaltada !== seleccionEncuadrada.current;
    seleccionEncuadrada.current = resaltada;
    const unidad = unidades.find((u) => u.unidadCodigo === resaltada?.codigo);
    if (unidad && (ajustar || nuevaSeleccion)) puntos.push([unidad.lat, unidad.lng]);
    if (ajustar || (nuevaSeleccion && unidad)) {
      js(`window.encuadrar(${JSON.stringify(puntos)})`);
    }
  }, [listo, extremos, enfoque, trazos, paradas, unidades, resaltada, encuadrarSeleccion, etiquetaPunto, punto, paradaDescenso]);

  useEffect(() => {
    if (!listo) return;
    js(`window.modoPunto(${eligiendo})`);
  }, [listo, eligiendo]);

  const pinCentrado = useRef(false);
  useEffect(() => {
    if (!listo) return;
    js(punto && !etiquetaPunto ? `window.punto(${punto.lat}, ${punto.lng})` : "window.punto(null)");
    if (!punto) pinCentrado.current = false;
    else if (centrarPinInicial && !pinCentrado.current) {
      pinCentrado.current = true;
      js("window.centrarEnPunto()");
    }
  }, [listo, punto?.lat, punto?.lng, centrarPinInicial, etiquetaPunto]);

  const centradoEnMi = useRef(0);
  useEffect(() => {
    if (!listo || !miUbicacion || !centrarUbicacion || centradoEnMi.current === centrarUbicacion) return;
    centradoEnMi.current = centrarUbicacion;
    js("window.centrarEnMi()");
  }, [listo, miUbicacion, centrarUbicacion]);

  const alMensaje = (e: WebViewMessageEvent) => {
    let m: MensajeMapa;
    try {
      m = JSON.parse(e.nativeEvent.data) as MensajeMapa;
    } catch {
      return;
    }
    if (m.tipo === "listo") setListo(true);
    else if (m.tipo === "punto") alElegir.current?.({ lat: m.lat, lng: m.lng });
    else if (m.tipo === "unidad") alTocarUnidad.current?.(m.codigo);
  };

  return (
    <View style={styles.contenedor}>
      <WebView
        ref={web}
        source={{ html: HTML, baseUrl: "https://pasaje.local/" }}
        originWhitelist={["*"]}
        onMessage={alMensaje}
        style={styles.web}
      />
      {centrarUbicacion == null && <View style={styles.botones}>
        {punto && (
          <BotonMapa icono="location" etiqueta="Centrar en el punto elegido" onPress={() => js("window.centrarEnPunto()")} />
        )}
        {miUbicacion && !extremos && <BotonMapa icono="navigate" etiqueta="Centrar en mi ubicación" onPress={() => js("window.centrarEnMi()")} />}
        {miUnidad != null && <BotonMapa icono="bus" etiqueta="Centrar en mi unidad" onPress={() => js("window.centrarEnMiUnidad()")} />}
        <BotonMapa icono="locate-outline" etiqueta="Centrar en Mérida" onPress={() => js("window.centrar()")} />
      </View>}
    </View>
  );
}

function BotonMapa({ icono, etiqueta, onPress }: { icono: keyof typeof Ionicons.glyphMap; etiqueta: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.boton, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={etiqueta}>
      <Ionicons name={icono} size={22} color={colors.primarioOscuro} />
    </Pressable>
  );
}

// Morado de la marca para los recorridos sin color propio (mismo que el panel).
const COLOR_TRAZO = colors.primario;

// Unidad tocada: tono oscuro de la marca.
const COLOR_RESALTADO = colors.primarioOscuro;

// Un color fijo por línea (por nombre, que es lo que trae /mapa/unidades del v2).
const COLORES_LINEA = ["#6D28D9", "#0E7490", "#C2410C", "#15803D", "#BE185D", "#1D4ED8", "#A16207"];

// Leaflet va dentro del HTML (scripts/empaquetarLeaflet.ts): el mapa ya no depende de unpkg.
// Solo las teselas siguen viniendo de la red.
const HTML = `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>${LEAFLET_CSS}</style>
<script>${LEAFLET_JS}</script>
<style>
  html, body, #mapa { margin: 0; height: 100%; background: ${colors.fondo}; }
  .unidad { display: flex; align-items: center; gap: 6px; transform: translate(-16px, -16px); white-space: nowrap; }
  .bus { width: 32px; height: 32px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 1px 4px rgba(0,0,0,.35); box-sizing: border-box; display: flex; align-items: center; justify-content: center; }
  .bus svg { width: 16px; height: 16px; fill: #fff; }
  .mia .bus { width: 40px; height: 40px; border-width: 4px; box-shadow: 0 0 0 4px rgba(109,40,217,.35), 0 1px 6px rgba(0,0,0,.4); }
  .mia { transform: translate(-20px, -20px); }
  .resaltada .bus { width: 40px; height: 40px; border-width: 4px; background: ${COLOR_RESALTADO} !important; box-shadow: 0 0 0 5px rgba(109,40,217,.20), 0 1px 6px rgba(0,0,0,.4); }
  .resaltada { transform: translate(-20px, -20px); }
  .resaltada .etiqueta { border: 2px solid ${COLOR_RESALTADO}; }
  .etiqueta { background: #fff; border-radius: 10px; padding: 3px 8px; box-shadow: 0 1px 4px rgba(0,0,0,.2); font: 12px -apple-system, Roboto, sans-serif; color: ${colors.texto}; line-height: 1.25; }
  .etiqueta b { display: block; }
  .yo { width: 18px; height: 18px; border-radius: 50%; background: #2563EB; border: 3px solid #fff; box-shadow: 0 0 0 6px rgba(37,99,235,.25); box-sizing: border-box; }
  .extremo { width: 24px; height: 24px; box-sizing: border-box; border: 2px solid #fff; border-radius: 50%; display: grid; place-items: center; color: #fff; box-shadow: 0 0 0 4px rgba(109,40,217,.18), 0 1px 4px rgba(0,0,0,.24); }
  .extremo svg { width: 13px; height: 13px; stroke: currentColor; fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .salida { background: ${colors.primario}; }
  .llegada { background: ${colors.primarioOscuro}; border-radius: 7px; }
  .rotulo-extremo { background: #fff; color: ${colors.primarioOscuro}; border: 0; border-radius: 8px; font: 600 11px Roboto, sans-serif; padding: 2px 6px; }
  .rotulo-extremo::before { display: none; }
  .parada { position: relative; box-sizing: border-box; width: 14px; height: 14px; border-radius: 50%; background: #fff; border: 3px solid ${colors.primario}; box-shadow: 0 0 0 3px rgba(109,40,217,.15); }
  .parada.provisional { border-radius: 4px; transform: rotate(45deg); background: ${colors.primarioClaro}; border-style: dashed; }
  .parada.descenso { width: 22px; height: 22px; display: grid; place-items: center; background: #0F766E; border-color: #fff; color: #fff; box-shadow: 0 0 0 3px rgba(15,118,110,.23); font: bold 14px Roboto, sans-serif; }
  .pin-destino { width: 28px; height: 28px; background: ${colors.primarioOscuro}; border: 3px solid #fff; border-radius: 50%; box-shadow: 0 0 0 4px rgba(109,40,217,.2); box-sizing: border-box; display: grid; place-items: center; color: #fff; }
  .parada.suspendida { background: #E5E7EB; border-color: #9CA3AF; opacity: .8; }
  .parada.suspendida::after { content: ''; position: absolute; left: -3px; right: -3px; top: 5px; height: 3px; background: ${colors.error}; transform: rotate(-45deg); }
  .pin { width: 34px; height: 34px; border-radius: 50% 50% 50% 0; background: ${colors.primarioOscuro}; transform: rotate(-45deg); border: 3px solid #fff; box-shadow: 0 2px 6px rgba(0,0,0,.4); box-sizing: border-box; }
  .pin::after { content: ''; position: absolute; width: 10px; height: 10px; border-radius: 50%; background: #fff; left: 9px; top: 9px; }
  .leaflet-popup-content { font: 13px -apple-system, Roboto, sans-serif; margin: 10px 12px; }
  .leaflet-popup-content b { font-size: 15px; }
  .suave { color: ${colors.textoSuave}; }
  .alerta { color: ${colors.aviso}; }
</style>
</head>
<body>
<div id="mapa"></div>
<script>
  var centro = [${CENTRO_MERIDA.lat}, ${CENTRO_MERIDA.lng}];
  var COLORES = ${JSON.stringify(COLORES_LINEA)};
  var BUS = '<svg viewBox="0 0 24 24"><path d="M4 16c0 .88.39 1.67 1 2.22V20a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h8v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm9 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm1.5-6H6V6h12v5z"/></svg>';
  function avisar(m) { window.ReactNativeWebView.postMessage(JSON.stringify(m)); }

  var mapa = L.map('mapa', { zoomControl: false }).setView(centro, 14);
  // Teselas oficiales de OpenStreetMap: sin clave (CARTO empezó a pedir una). Para producción falta
  // elegir proveedor (contrato v3 §12).
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(mapa);

  // Capas de abajo hacia arriba: recorridos, paradas, unidades (marcadores), pin.
  mapa.createPane('paradas').style.zIndex = 450;

  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  window.encuadrar = function (puntos) {
    if (!puntos.length) return;
    var size = mapa.getSize();
    var lateral = Math.min(66, size.x / 4);
    mapa.fitBounds(puntos, {
      paddingTopLeft: [lateral, Math.min(70, size.y / 3)],
      paddingBottomRight: [lateral, Math.min(48, size.y / 4)],
      maxZoom: 15
    });
  };

  // Oscurece un color #RRGGBB (la vuelta va más oscura que la ida).
  function oscurecer(hex, k) {
    var n = parseInt(hex.slice(1), 16);
    var c = [n >> 16, (n >> 8) & 255, n & 255].map(function (v) { return Math.round(v * (1 - k)); });
    return '#' + c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }

  // Recorridos: la ida continua; la vuelta, si es distinta, punteada y más oscura.
  var capaTrazos = L.layerGroup().addTo(mapa);
  window.trazos = function (lista, ajustar) {
    capaTrazos.clearLayers();
    var puntos = [];
    lista.forEach(function (t) {
      var estilo = t.vuelta
        ? { color: oscurecer(t.color, 0.35), weight: 5, opacity: 0.9, dashArray: '10 8' }
        : { color: t.color, weight: 6, opacity: 0.8 };
      var linea = L.polyline(t.trazo, estilo).addTo(capaTrazos);
      linea.bindPopup('<b>' + esc(t.titulo) + '</b><br>' + esc(t.detalle) +
        '<br><span class="suave">Pasaje ' + esc(t.precio) + '</span>');
      puntos = puntos.concat(t.trazo);
    });
    if (ajustar && puntos.length) mapa.fitBounds(puntos, { padding: [40, 40], maxZoom: 15 });
  };

  // Los puntos que coinciden comparten marcador y conservan sus avisos en el detalle.
  var capaParadas = L.layerGroup().addTo(mapa);
  window.paradas = function (lista, extremos, destino) {
    capaParadas.clearLayers();
    var grupos = new Map();
    function grupo(p) {
      var clave = p.lat + ',' + p.lng;
      if (!grupos.has(clave)) grupos.set(clave, { lat: p.lat, lng: p.lng, paradas: [], extremos: [] });
      return grupos.get(clave);
    }
    lista.forEach(function (p) { grupo(p).paradas.push(p); });
    extremos.forEach(function (p) { grupo(p).extremos.push(p); });
    if (destino) grupo(destino).destino = destino;
    grupos.forEach(function (g) {
      var extremo = g.extremos[0];
      var salida = extremo && extremo.tipo === 'salida';
      var p = g.paradas.find(function (p) { return p.estilo === 'descenso'; }) ||
        g.paradas.find(function (p) { return p.estilo !== 'fija'; }) || g.paradas[0];
      var bajada = p && p.estilo === 'descenso';
      var roles = g.extremos.map(function (e) { return e.tipo === 'salida' ? 'Salida del tramo' : 'Llegada del tramo'; });
      if (bajada) roles.push('Bajada');
      if (g.destino) roles.push(g.destino.nombre);
      var glifo = salida ? '<path d="M3 7h8m-3-3 3 3-3 3"/>' : '<path d="M3 12V2m0 1h8l-2 2 2 2H3"/>';
      var html = g.destino ? '<div class="pin-destino">◆</div>' : extremo
        ? '<div class="extremo ' + extremo.tipo + '"><svg viewBox="0 0 14 14">' + glifo + '</svg></div>'
        : '<div class="parada ' + p.estilo + '">' + (bajada ? '↓' : '') + '</div>';
      var tam = g.destino ? 28 : extremo ? 24 : bajada ? 22 : 14;
      var m = L.marker([g.lat, g.lng], {
        pane: 'paradas',
        title: roles.length ? roles.join(', ') : p.nombre,
        icon: L.divIcon({ className: '', iconSize: [tam, tam], html: html }),
      }).addTo(capaParadas);
      if (roles.length) {
        var abajo = g.destino || bajada;
        m.bindTooltip(roles.map(esc).join('<br>'), { permanent: true, direction: abajo ? 'bottom' : 'top', offset: [0, abajo ? 16 : -15], className: 'rotulo-extremo' });
      }
      var detalles = g.extremos.map(function (e) {
        return '<b>' + (e.tipo === 'salida' ? 'Salida del tramo' : 'Llegada del tramo') + '</b>' + (e.nombre ? '<br>' + esc(e.nombre) : '');
      }).concat(g.paradas.map(function (p) {
        return '<b>' + esc(p.nombre) + '</b><br><span class="' + (p.estilo === 'fija' ? 'suave' : 'alerta') + '">' + esc(p.etiqueta) + '</span>' +
          (p.motivo ? '<br>' + esc(p.motivo) : '') + (p.hasta ? '<br><span class="suave">' + esc(p.hasta) + '</span>' : '');
      }));
      if (g.destino) detalles.push('<b>' + esc(g.destino.nombre) + '</b>');
      m.bindPopup(Array.from(new Set(detalles)).join('<hr>'));
      m.on('click', function (e) {
        if (eligiendo) elegirPunto(e.latlng);
      });
    });
  };

  var marcadores = {};
  var datos = {};
  var miUnidad = null;
  var resaltada = null;
  var colorFijo = null;
  var compacto = false;
  var yo = null;

  function colorDe(nombre) {
    if (colorFijo) return colorFijo;
    var h = 0;
    for (var i = 0; i < nombre.length; i++) h = (h * 31 + nombre.charCodeAt(i)) >>> 0;
    return COLORES[h % COLORES.length];
  }
  function haceCuanto(iso) {
    var s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
    if (s < 60) return 'hace ' + s + ' s';
    return 'hace ' + Math.round(s / 60) + ' min';
  }
  function icono(u) {
    var mia = u.unidadCodigo === miUnidad;
    var marcada = u.unidadCodigo === resaltada;
    var etiqueta = (!compacto || marcada)
      ? '<div class="etiqueta"><b>' + (mia ? 'Tu unidad' : esc(u.placa)) + '</b>' + esc(u.hacia ? 'Hacia ' + u.hacia : u.lineaNombre) + '</div>'
      : '';
    return L.divIcon({
      className: '', iconSize: null,
      html: '<div class="unidad' + (mia ? ' mia' : '') + (marcada ? ' resaltada' : '') + '">' +
            '<div class="bus" style="background:' + colorDe(u.lineaNombre) + '">' + BUS + '</div>' + etiqueta + '</div>'
    });
  }
  function detalle(u) {
    return '<b>' + esc(u.placa) + '</b><br>' + esc(u.lineaNombre) +
           (u.tramoNombre ? '<br>' + esc(u.tramoNombre) : '') +
           (u.sentido ? '<br>' + (u.sentido === 'ida' ? 'Ida' : 'Vuelta') : '') +
           (u.hacia ? '<br>Hacia ' + esc(u.hacia) : '') +
           (u.estadoTexto ? '<br>' + esc(u.estadoTexto) : '') +
           '<br><span class="suave">Unidad ' + u.unidadCodigo + ' · ' + haceCuanto(u.actualizadoEn) + '</span>';
  }

  // Desliza el marcador en 1 s en vez de saltar a la nueva posición.
  function mover(m, destino) {
    var origen = m.getLatLng();
    if (origen.lat === destino[0] && origen.lng === destino[1]) return;
    var inicio = performance.now();
    if (m._anim) cancelAnimationFrame(m._anim);
    function paso(t) {
      var k = Math.min(1, (t - inicio) / 1000);
      k = k * (2 - k);
      m.setLatLng([origen.lat + (destino[0] - origen.lat) * k, origen.lng + (destino[1] - origen.lng) * k]);
      if (k < 1) m._anim = requestAnimationFrame(paso);
    }
    m._anim = requestAnimationFrame(paso);
  }

  function zIndice(codigo) { return codigo === resaltada ? 1500 : codigo === miUnidad ? 1000 : 0; }

  window.actualizar = function (unidades, ajustar, codigoMiUnidad, color, etiquetasCompactas) {
    var cambioMia = codigoMiUnidad !== miUnidad || color !== colorFijo || compacto !== etiquetasCompactas;
    miUnidad = codigoMiUnidad;
    colorFijo = color;
    compacto = etiquetasCompactas;
    var vivas = {};
    unidades.forEach(function (u) {
      vivas[u.unidadCodigo] = true;
      var previo = datos[u.unidadCodigo];
      datos[u.unidadCodigo] = u;
      var m = marcadores[u.unidadCodigo];
      if (m) {
        mover(m, [u.lat, u.lng]);
        if (cambioMia || !previo || previo.placa !== u.placa || previo.lineaNombre !== u.lineaNombre || previo.hacia !== u.hacia) m.setIcon(icono(u));
        if (cambioMia) m.setZIndexOffset(zIndice(u.unidadCodigo));
        m.setPopupContent(detalle(u));
      } else {
        m = L.marker([u.lat, u.lng], { icon: icono(u), title: 'Autobús ' + u.placa, zIndexOffset: zIndice(u.unidadCodigo) }).addTo(mapa);
        m.bindPopup(detalle(u), { autoPan: !compacto });
        m.on('click', function (e) {
          if (eligiendo) elegirPunto(e.latlng);
          else avisar({ tipo: 'unidad', codigo: u.unidadCodigo });
        });
        // El "hace cuánto" se calcula al abrir, no cuando llegó el dato.
        m.on('popupopen', function () { m.setPopupContent(detalle(datos[u.unidadCodigo])); });
        marcadores[u.unidadCodigo] = m;
      }
    });
    Object.keys(marcadores).forEach(function (k) {
      if (!vivas[k]) { mapa.removeLayer(marcadores[k]); delete marcadores[k]; delete datos[k]; }
    });
    if (ajustar && unidades.length) {
      mapa.fitBounds(unidades.map(function (u) { return [u.lat, u.lng]; }), { padding: [60, 60], maxZoom: 15 });
    }
  };

  // Unidad tocada: otro color, encima de las demás y, si se pide, centrada.
  window.resaltar = function (codigo, centrar) {
    var anterior = resaltada;
    resaltada = codigo;
    [anterior, codigo].forEach(function (c) {
      var m = c === null ? null : marcadores[c];
      if (m && datos[c]) { m.setIcon(icono(datos[c])); m.setZIndexOffset(zIndice(c)); }
    });
    var m = codigo === null ? null : marcadores[codigo];
    if (centrar && m) mapa.setView(m.getLatLng(), Math.max(mapa.getZoom(), 15));
  };

  // Pin para elegir un punto: con el modo activo, tocar el mapa lo pone y se puede arrastrar.
  // Se mueve en el acto y avisa a la app, que puede devolverlo por window.punto.
  var pin = null;
  var eligiendo = false;
  function ponerPin(lat, lng) {
    if (pin) { pin.setLatLng([lat, lng]); return; }
    pin = L.marker([lat, lng], {
      draggable: eligiendo,
      autoPan: true,
      zIndexOffset: 3000,
      icon: L.divIcon({ className: '', iconSize: [34, 34], iconAnchor: [17, 40], html: '<div class="pin"></div>' })
    }).addTo(mapa);
    pin.on('dragend', function () { var p = pin.getLatLng(); avisar({ tipo: 'punto', lat: p.lat, lng: p.lng }); });
  }
  window.modoPunto = function (activo) {
    eligiendo = activo;
    if (pin && pin.dragging) activo ? pin.dragging.enable() : pin.dragging.disable();
  };
  function elegirPunto(p) {
    mapa.closePopup();
    ponerPin(p.lat, p.lng);
    avisar({ tipo: 'punto', lat: p.lat, lng: p.lng });
  }
  mapa.on('click', function (e) { if (eligiendo) elegirPunto(e.latlng); });
  window.punto = function (lat, lng) {
    if (lat === null) { if (pin) { mapa.removeLayer(pin); pin = null; } return; }
    ponerPin(lat, lng);
  };
  window.centrarEnPunto = function () { if (pin) mapa.setView(pin.getLatLng(), 16); };

  window.miUbicacion = function (lat, lng, etiquetar) {
    if (lat === null) {
      if (yo) { if (yo._anim) cancelAnimationFrame(yo._anim); mapa.removeLayer(yo); yo = null; }
      return;
    }
    if (yo) { mover(yo, [lat, lng]); return; }
    yo = L.marker([lat, lng], { icon: L.divIcon({ className: '', iconSize: [18, 18], html: '<div class="yo"></div>' }), zIndexOffset: 2000, interactive: false }).addTo(mapa);
    if (etiquetar) yo.bindTooltip('Estás aquí', { permanent: true, direction: 'top', offset: [0, -12] });
  };
  window.centrar = function () { mapa.setView(centro, 14); };
  window.centrarEnMi = function () { if (yo) mapa.setView(yo.getLatLng(), 16); };
  window.centrarEnMiUnidad = function () {
    var m = marcadores[miUnidad];
    if (m) { mapa.setView(m.getLatLng(), 16); m.openPopup(); }
  };
  avisar({ tipo: 'listo' });
</script>
</body>
</html>`;

const styles = StyleSheet.create({
  contenedor: { flex: 1, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.primarioClaro },
  web: { flex: 1, backgroundColor: colors.fondo },
  botones: { position: "absolute", right: 12, bottom: 12, gap: 10 },
  boton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.blanco,
    alignItems: "center",
    justifyContent: "center",
    ...sombra,
  },
});
