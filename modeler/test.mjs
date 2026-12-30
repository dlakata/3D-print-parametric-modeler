// node test.mjs                        run everything, spread over processes
// node test.mjs geometry|stack|inside  run one suite
import { render, run, measure } from "./render.mjs";
import { fork } from "node:child_process"; import { fileURLToPath } from "node:url";
const P = ["none","hexagon","round","diamond","square","slots","voronoi"];
const cases = [];
const add = (name, d) => cases.push({ name, d });
for (const p of P) { add(`default ${p}`, { hole_pattern: p });
  add(`largest ${p}`, { hole_pattern: p, width_cells: 6, depth_cells: 6, body_height: 154, hole_size: 6 });
  add(`smallest ${p}`, { hole_pattern: p, width_cells: 1, depth_cells: 2, body_height: 49 });
  add(`big holes, front ${p}`, { hole_pattern: p, hole_size: 20, hole_border: 3, holes_front: true, front_height: 40, body_height: 90 });
  add(`thin web ${p}`, { hole_pattern: p, hole_size: 4, hole_spacing: 1.2, hole_border: 3, wall: 1.2 });
  add(`label ${p}`, { hole_pattern: p, label_holder: true, holes_front: true, wall: 3.2 }); }
add("no feet", { feet: false }); add("no lip", { stacking_lip: false }); add("plain tray", { feet: false, stacking_lip: false, diamond_floor: false });
add("magnets", { magnets: true }); add("wide border", { hole_border: 15 }); add("tall front clamps", { front_height: 60, body_height: 49 });
add("finest 5x5", { width_cells: 5, depth_cells: 5, body_height: 154, hole_size: 3, hole_spacing: 1.2, hole_border: 3 });
for (const c of [25, 33.5, 60]) { for (const p of ["hexagon", "slots", "voronoi"]) add(`cell ${c} ${p}`, { cell_size: c, hole_pattern: p, magnets: true, hole_size: 6 });
  add(`cell ${c} label`, { cell_size: c, label_holder: true, wall: 3.2, front_height: 60, body_height: 154 }); add(`cell ${c} card`, { cell_size: c, part: "label" }); }
add("cell 25 smallest", { cell_size: 25, width_cells: 1, depth_cells: 2, body_height: 49, hole_size: 4, hole_border: 3, magnets: true, wall: 3.2 });
add("cell 100", { cell_size: 100, width_cells: 2, depth_cells: 3, hole_size: 15 }); add("cell 100 one wide", { cell_size: 100, width_cells: 1, depth_cells: 2, hole_pattern: "square", body_height: 154 });
add("card", { part: "label" }); add("blank card", { part: "label", label_text: "" }); add("long card", { part: "label", width_cells: 1, label_text: "M3 x 12 SOCKET HEAD" });
const stacks = [{}, { hole_pattern: "voronoi", width_cells: 2, body_height: 49 }, { label_holder: true, wall: 1.2, hole_pattern: "slots" }, { wall: 3.2, width_cells: 1, depth_cells: 3, body_height: 100 },
  { cell_size: 25 }, { cell_size: 33.5, width_cells: 2, label_holder: true }, { cell_size: 60, width_cells: 2, depth_cells: 3 }, { cell_size: 100, width_cells: 1, depth_cells: 2 + 1, wall: 1.2 }];

async function geometry({ name, d }) {
  const t = Date.now(), r = await render(d), bad = []; const ms = Date.now() - t;
  if (r.code !== 0 || !r.stl) return { name, bad: ["render failed " + r.code + " " + r.log.slice(-3)] };
  const w = r.log.filter(l => /WARNING|ERROR|DEPRECATED/.test(l)); if (w.length) bad.push(w[0]);
  const m = measure(r.stl); if (m.open) bad.push(`${m.open} open edges`);
  if (d.part !== "label") {
    const g = { cell_size: 42, width_cells: 3, depth_cells: 4, body_height: 65, stacking_lip: true, ...d };
    const want = [g.width_cells * g.cell_size - .5, g.depth_cells * g.cell_size - .5, g.body_height + (g.stacking_lip ? 3.8 : 0)];
    want.forEach((x, i) => { if (Math.abs(m.max[i] - m.min[i] - x) > .02) bad.push(`size ${i}: ${m.max[i] - m.min[i]} want ${x}`); });
    if (m.bodies !== 1) bad.push(`${m.bodies} bodies`);
    if (d.hole_pattern && d.hole_pattern !== "none") { const s = measure((await render({ ...d, hole_pattern: "none" })).stl).cm3; m.saved = +((1 - m.cm3 / s) * 100).toFixed(1); if (!(m.saved > 0)) bad.push("no holes cut"); }
  } else { if (d.label_text !== "" && m.tris < 400) bad.push("text missing"); const slot = (d.width_cells || 3) * (d.cell_size || 42) - 10.5; if (m.max[0] - m.min[0] > slot) bad.push("card wider than slot"); if (m.min[1] < -m.max[1] - .01) bad.push("text off card"); }
  return { name, ms, tris: m.tris, cm3: m.cm3, saved: m.saved, bad };
}
async function stack(d) {
  const g = { cell_size: 42, depth_cells: 4, body_height: 65, ...d }, a = (await render(g)).stl, b = (await render({ ...g, depth_cells: g.depth_cells - 1 })).stl, bad = [];
  const clash = async (x, y, z) => { const r = await run(`intersection(){import("a.stl");translate([${x},${g.cell_size + y},${g.body_height + z}])import("b.stl");}`, {}, { "a.stl": a, "b.stl": b }); return r.stl ? Math.abs(measure(r.stl).cm3) : 0; };
  const [seated, down, l, rr, f, k] = await Promise.all([clash(0,0,.02), clash(0,0,-.2), clash(-1,0,.02), clash(1,0,.02), clash(0,-1,.02), clash(0,1,.02)]);
  if (seated > .001) bad.push(`collides when seated ${seated}`); if (!(down > .001)) bad.push("no ledge under feet");
  if (!(l > 0 && rr > 0)) bad.push("slides sideways"); if (!(f > 0)) bad.push("slides forward"); if (!(k > 0)) bad.push("slides back");
  return { name: "stack " + JSON.stringify(d), seated, down, l, r: rr, f, k, bad };
}
// The reported interior: a box that size must fit, also under a stacked bin, and a slightly bigger one must not
const insides = [{}, { stacking_lip: false }, { diamond_floor: false }, { feet: false }, { label_holder: true }, { wall: 1.2 }, { wall: 3.2 },
  { wall: 3.2, diamond_floor: false, label_holder: true }, { wall: 1.2, stacking_lip: false, diamond_floor: false, feet: false },
  { cell_size: 25, width_cells: 1, depth_cells: 2, body_height: 49 }, { cell_size: 60, width_cells: 2, label_holder: true }, { width_cells: 6, depth_cells: 6, body_height: 154 },
  { front_height: 60, body_height: 49, wall: 1.2 }, { cell_size: 100, width_cells: 1, depth_cells: 2, stacking_lip: false }];
async function interior(d) {
  const g = { cell_size: 42, depth_cells: 4, body_height: 65, stacking_lip: true, feet: true, hole_pattern: "none", ...d }, r = await render(g), bad = [];
  const m = r.log.join("\n").match(/inside = (\[[^\]]+\]), inside_at = (\[[^\]]+\])/), [w, l, h] = JSON.parse(m[1]), [y, z] = JSON.parse(m[2]);
  const tiers = g.stacking_lip && g.feet && g.depth_cells > 2, files = { "a.stl": r.stl };
  if (tiers) files["b.stl"] = (await render({ ...g, depth_cells: g.depth_cells - 1 })).stl;
  // lift by 0.01 so resting faces do not count as contact
  const hit = async (dw, dl, dh, up = true) => { const o = await run(`intersection(){translate([${-(w + dw) / 2},${y},${z + .01}])cube([${w + dw},${l + dl},${h + dh - .02}]);union(){import("a.stl");${tiers && up ? `translate([0,${g.cell_size},${g.body_height}])import("b.stl");` : ""}}}`, {}, files); return o.stl ? Math.abs(measure(o.stl).mm3) : 0; };
  // straight drop: the same footprint must stay clear all the way up through the opening
  const [fits, drop, wide, long, tall] = [await hit(0, 0, 0), await hit(0, 0, 60, false), await hit(.7, 0, 0), await hit(0, .7, 0), tiers ? await hit(0, 0, .5) : 1];
  if (fits > .01) bad.push(`box collides ${fits}`); if (drop > .01) bad.push(`cannot drop in ${drop}`);
  if (!(wide > 0)) bad.push("width understated"); if (!(long > 0)) bad.push("depth understated"); if (!(tall > 0)) bad.push("height understated");
  return { name: "inside " + JSON.stringify(d), inside: [w, l, h].join(" x "), bad };
}
const suites = { stack: stacks.map(d => () => stack(d)), geometry: cases.map(c => () => geometry(c)), inside: insides.map(d => () => interior(d)) };
const worker = process.argv[2] === "worker", only = process.argv[worker ? 3 : 2];
if (only && !suites[only]) throw new Error("unknown suite " + only);
const jobs = only ? suites[only] : Object.values(suites).flat();
if (worker) {
  process.on("message", async i => process.send(await jobs[i]().catch(e => ({ name: "job " + i, bad: [String(e)] }))));
  process.send(null);
} else {
  const first = !only ? stacks.length : only === "geometry" ? 0 : Infinity;
  const weight = i => { const n = cases[i - first]?.name; return !n ? 1 : /largest|finest/.test(n) ? 3 : /voronoi|round/.test(n) ? 2 : 0; };
  const queue = jobs.map((_, i) => i).sort((a, b) => weight(b) - weight(a));
  let fails = 0, total = 0;
  await Promise.all(Array.from({ length: only && only !== "geometry" ? 4 : 8 }, () => new Promise(res => {
    const c = fork(fileURLToPath(import.meta.url), ["worker", ...(only ? [only] : [])]);
    c.on("message", m => {
      if (m) { const { bad, ...r } = m; total++; if (bad.length) fails++; console.log(bad.length ? "FAIL" : "ok  ", JSON.stringify(r).replace(/"/g, ""), bad.join("; ")); }
      queue.length ? c.send(queue.shift()) : c.kill();
    });
    c.on("close", res);
  })));
  if (total !== jobs.length) { fails++; console.log(`only ${total} of ${jobs.length} jobs reported`); }
  console.log(`${total - (total === jobs.length ? fails : fails - 1)}/${jobs.length} passed`); process.exit(fails ? 1 : 0);
}
