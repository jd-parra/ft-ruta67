// Copia leaflet.js y leaflet.css (paquete `leaflet`, devDependency) a un módulo TS para que el mapa
// no dependa de unpkg. Se corre solo al cambiar la versión de Leaflet: `pnpm leaflet`.
// El mapa usa solo divIcon, así que las imágenes de Leaflet (marker-icon, layers) no hacen falta.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const dist = join(dirname(require.resolve("leaflet/package.json")), "dist");
const version: string = require("leaflet/package.json").version;

const sinMapa = (s: string) => s.replace(/\/\/# sourceMappingURL=.*$/m, "").trim();
const js = sinMapa(readFileSync(join(dist, "leaflet.js"), "utf8"));
const css = readFileSync(join(dist, "leaflet.css"), "utf8").trim();

// Va dentro de un <script> en línea: un "</script" lo cortaría.
if (/<\/script/i.test(js)) throw new Error("leaflet.js trae </script>: no se puede poner en línea");

// Se corre desde app/ (pnpm leaflet).
const salida = resolve("componentes", "organisms", "mapa", "leaflet.generado.ts");
writeFileSync(
  salida,
  `// Generado por scripts/empaquetarLeaflet.ts a partir de leaflet@${version}. No editar a mano.\n` +
    `// Licencia BSD-2-Clause: (c) 2010-2023 Vladimir Agafonkin, (c) 2010-2011 CloudMade.\n` +
    `/* eslint-disable */\n` +
    `export const LEAFLET_VERSION = ${JSON.stringify(version)};\n` +
    `export const LEAFLET_CSS = ${JSON.stringify(css)};\n` +
    `export const LEAFLET_JS = ${JSON.stringify(js)};\n`
);
console.log(`leaflet@${version} → ${salida} (${Math.round((js.length + css.length) / 1024)} KB)`);
