// Renders stack_bin.scad with the bundled OpenSCAD engine (Node side)
import { createOpenSCAD } from "openscad-wasm-prebuilt";
import { readFileSync } from "node:fs";
const FONT = readFileSync(new URL("./fonts/LiberationSans-Bold.ttf", import.meta.url));
const SRC = readFileSync(new URL("./stack_bin.scad", import.meta.url), "utf8");
export const FONTS_CONF = `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd"><fontconfig><dir>/fonts</dir></fontconfig>`;
export async function run(src, defs = {}, files = {}) {
  const log = [];
  const inst = (await createOpenSCAD({ print: s => log.push(s), printErr: s => log.push(s), noInitialRun: true })).getInstance();
  inst.FS.mkdir("/fonts"); inst.FS.writeFile("/fonts/fonts.conf", FONTS_CONF); inst.FS.writeFile("/fonts/LiberationSans-Bold.ttf", FONT);
  inst.FS.writeFile("/in.scad", src);
  for (const [n, d] of Object.entries(files)) inst.FS.writeFile("/" + n, d);
  const args = ["/in.scad", "--backend=manifold", "--export-format=binstl", "-o", "/out.stl"];
  for (const [k, v] of Object.entries(defs)) args.push("-D", `${k}=${JSON.stringify(v)}`);
  let code; try { code = inst.callMain(args); } catch (e) { code = String(e); }
  let stl = null; try { stl = inst.FS.readFile("/out.stl"); } catch {}
  return { code, log, stl };
}
export const render = defs => run(SRC, defs);
export function measure(stl) {
  const dv = new DataView(stl.buffer, stl.byteOffset, stl.byteLength), n = dv.getUint32(80, true);
  const min = [1e9,1e9,1e9], max = [-1e9,-1e9,-1e9]; let vol = 0; const edges = new Map(), ids = new Map(), par = [];
  const find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  let overhang = 0;
  for (let t = 0; t < n; t++) {
    const v = [], id = [];
    for (let k = 0; k < 3; k++) { const p = [0,1,2].map(a => dv.getFloat32(84 + t*50 + 12 + k*12 + a*4, true));
      p.forEach((c,a) => { min[a] = Math.min(min[a], c); max[a] = Math.max(max[a], c); });
      const key = p.join(); if (!ids.has(key)) { ids.set(key, par.length); par.push(par.length); } id.push(ids.get(key)); v.push(p); }
    const [a,b,c] = v;
    vol += (a[0]*(b[1]*c[2]-b[2]*c[1]) - a[1]*(b[0]*c[2]-b[2]*c[0]) + a[2]*(b[0]*c[1]-b[1]*c[0])) / 6;
    for (let k = 0; k < 3; k++) { const i = id[k], j = id[(k+1)%3]; par[find(i)] = find(j);
      const f = i+"_"+j, r = j+"_"+i; edges.has(r) && edges.get(r) > 0 ? edges.set(r, edges.get(r)-1) : edges.set(f, (edges.get(f)||0)+1); }
  }
  let open = 0; for (const c of edges.values()) open += c;
  const roots = new Set(par.map((_, i) => find(i)));
  return { tris: n, min: min.map(x=>+x.toFixed(2)), max: max.map(x=>+x.toFixed(2)), cm3: +(vol/1000).toFixed(2), mm3: vol, open, bodies: roots.size };
}
