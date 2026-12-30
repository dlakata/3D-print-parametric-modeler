// Bundles everything into one HTML file that opens without a server or network
import { build } from "esbuild"; import { readFileSync, writeFileSync } from "node:fs";
const bundle = async (entry, format) => (await build({ entryPoints: [entry], bundle: true, minify: true, write: false, format, target: "es2022", platform: "browser",
  loader: { ".scad": "text", ".ttf": "binary" }, external: ["node:*", "module", "fs", "path", "url", "crypto"], logLevel: "warning", legalComments: "eof" })).outputFiles[0].text;
const [worker, app] = await Promise.all([bundle("src/worker.js", "iife"), bundle("src/app.js", "esm")]);
const safe = s => s.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");
const html = readFileSync("src/index.html", "utf8").replace("/*WORKER*/", () => safe("window.WORKER_SOURCE=" + JSON.stringify(worker))).replace("/*APP*/", () => safe(app));
writeFileSync("../3D-print-parametric-modeler.html", html); console.log((html.length / 1e6).toFixed(1) + " MB");
