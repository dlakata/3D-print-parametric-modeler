// Runs OpenSCAD off the main thread. SCAD_SOURCE is inlined by build.mjs.
import { createOpenSCAD } from "openscad-wasm-prebuilt";
import SCAD_SOURCE from "../stack_bin.scad";
import FONT from "../fonts/LiberationSans-Bold.ttf";

const FONTS_CONF = `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd"><fontconfig><dir>/fonts</dir></fontconfig>`;

async function render(defs) {
  const log = [];
  const say = s => log.push(s);
  const scad = (await createOpenSCAD({ print: say, printErr: say, noInitialRun: true })).getInstance();
  scad.FS.mkdir("/fonts");
  scad.FS.writeFile("/fonts/fonts.conf", FONTS_CONF);
  scad.FS.writeFile("/fonts/LiberationSans-Bold.ttf", FONT);
  scad.FS.writeFile("/in.scad", SCAD_SOURCE);
  const args = ["/in.scad", "--backend=manifold", "--export-format=binstl", "-o", "/out.stl"];
  for (const [k, v] of Object.entries(defs)) args.push("-D", `${k}=${JSON.stringify(v)}`);
  const code = scad.callMain(args);
  if (code !== 0) throw new Error(log.filter(l => /ERROR|WARNING/.test(l)).join("\n") || `OpenSCAD exit ${code}`);
  // The model reports its usable interior and which walls have room for holes:
  // ECHO: inside = [w, d, h], ..., holes_fit = [sides, back, front]
  const said = name => { const m = log.join("\n").match(new RegExp(name + " = (\\[[^\\]]+\\])")); return m && JSON.parse(m[1]); };
  return { stl: scad.FS.readFile("/out.stl"), inside: said("inside"), fit: said("holes_fit") };
}

onmessage = async ({ data: { id, defs } }) => {
  try {
    const { stl, inside, fit } = await render(defs);
    const buf = stl.buffer.slice(stl.byteOffset, stl.byteOffset + stl.byteLength);
    postMessage({ id, buf, inside, fit }, [buf]);
  } catch (e) {
    postMessage({ id, error: String(e?.message ?? e) });
  }
};
