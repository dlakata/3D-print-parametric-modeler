import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { build3mf } from "./export3mf.js";

const $ = id => document.getElementById(id);

// ---------- Controls. Names match the parameters in stack_bin.scad ----------
const num = (key, label, min, max, step, unit) => ({ kind: "num", key, label, min, max, step, unit });
const tick = (key, label) => ({ kind: "tick", key, label });
// Three decimals below one inch, where 0.2 mm steps would otherwise vanish
const inch = mm => (mm / 25.4).toFixed(mm < 25.4 ? 3 : 2);
const both = mm => `${+mm.toFixed(1)} mm (${inch(mm)} in)`;
const DEFAULTS = {
  cell_size: 42, width_cells: 3, depth_cells: 4, body_height: 65, front_height: 26, wall: 2,
  hole_pattern: "hexagon", hole_size: 9, hole_spacing: 2.4, hole_border: 5,
  holes_sides: true, holes_back: true, holes_front: false, voronoi_seed: 7,
  feet: true, stacking_lip: true, diamond_floor: true, magnets: false,
  label_holder: false, label_text: "M4 BOLTS",
};
const ICONS = {
  none: ["Solid", '<rect x="3" y="3" width="30" height="20" rx="1.5"/>'],
  hexagon: ["Hexagon", hexes()],
  round: ["Round", '<circle cx="9" cy="7" r="4.4"/><circle cx="20" cy="7" r="4.4"/><circle cx="14.5" cy="17.5" r="4.4"/><circle cx="25.5" cy="17.5" r="4.4"/>'],
  diamond: ["Diamond", [[9, 8], [21, 8], [15, 17], [27, 17]].map(([x, y]) => `<path d="M${x} ${y - 6}l6 6-6 6-6-6z"/>`).join("")],
  square: ["Square", [5, 14.5, 24].map(x => `<rect x="${x}" y="3" width="7.5" height="8"/><rect x="${x}" y="14" width="7.5" height="8"/>`).join("")],
  slots: ["Slots", [5, 13, 21, 29].map(x => `<rect x="${x - 2}" y="${x / 5 > 4 ? 2 : 14 - x / 2}" width="4.5" height="${x / 5 > 4 ? 22 : 10 + x / 2}" rx="2.2"/>`).join("")],
  voronoi: ["Voronoi", '<path d="M3 3h9l2 6-5 4-6-3zM15 3h9l-1 6-7 0zM27 3h6v8l-6 0-2-3zM3 13l5 3-1 7H3zM11 15l5-4 6 1 1 5-6 6h-7zM25 13h8v10H22z"/>'],
};
function hexes() {
  return [[9, 7], [20, 7], [14.5, 17], [25.5, 17]].map(([x, y]) =>
    `<path d="M${x} ${y - 5.4}l4.6 2.7v5.4l-4.6 2.7-4.6-2.7v-5.4z"/>`).join("");
}
const GROUPS = [
  ["Presets", [{ kind: "presets" }]],
  ["Size", [
    num("cell_size", "Cell size", 25, 100, 0.5, "mm"),
    num("width_cells", "Width", 1, 6, 1, "cells"), num("depth_cells", "Depth", 2, 6, 1, "cells"),
    num("body_height", "Height to stacking seat", 49, 154, 1, "mm"),
    num("front_height", "Front wall height", 16, 60, 1, "mm"), num("wall", "Wall thickness", 1.2, 3.2, 0.2, "mm"),
    { kind: "hint", id: "sizehint" }]],
  ["Wall holes", [
    { kind: "pattern" },
    num("hole_size", "Hole width", 3, 20, 0.5, "mm"), num("hole_spacing", "Web between holes", 1.2, 8, 0.2, "mm"),
    num("hole_border", "Solid border", 3, 15, 0.5, "mm"), num("voronoi_seed", "Voronoi variation", 1, 99, 1, ""),
    tick("holes_sides", "Holes in both sides"), tick("holes_back", "Holes in the back"), tick("holes_front", "Holes in the front"),
    { kind: "hint", id: "holehint" }]],
  ["Gridfinity", [
    tick("feet", "Gridfinity feet"), tick("stacking_lip", "Stacking lip"),
    tick("diamond_floor", "Diamond floor texture"), tick("magnets", "Magnet pockets, 6 × 2 mm")]],
  ["Label", [tick("label_holder", "Slide-in label holder"), { kind: "text", key: "label_text", label: "Label text" }]],
];

// Storage keys keep the project's first name, so saved settings and presets still load
const KEY = "stack-bin-modeler-v1";
const PRESETS_KEY = "stack-bin-modeler-presets-v1";
const stored = (key, empty) => { try { return JSON.parse(localStorage.getItem(key)) ?? empty; } catch { return empty; } };
const NUMS = GROUPS.flatMap(g => g[1]).filter(c => c.kind === "num");
const TICKS = GROUPS.flatMap(g => g[1]).filter(c => c.kind === "tick");
const snap = (c, v) => +(Math.round((Math.min(c.max, Math.max(c.min, v)) - c.min) / c.step) * c.step + c.min).toFixed(2);
// Stored settings may come from an older version: keep what is still valid, default the rest
function valid(values) {
  const out = { ...DEFAULTS };
  for (const k in DEFAULTS) if (typeof values?.[k] === typeof DEFAULTS[k]) out[k] = values[k];
  for (const c of NUMS) out[c.key] = snap(c, out[c.key]);
  out.label_text = out.label_text.slice(0, 24);
  if (!ICONS[out.hole_pattern]) out.hole_pattern = DEFAULTS.hole_pattern;
  return out;
}
const state = valid(stored(KEY, {}));

$("form").innerHTML = GROUPS.map(([title, items]) => `<fieldset><legend>${title}</legend>${items.map(c =>
  c.kind === "num" ? `<div class="row" data-for="${c.key}"><label for="${c.key}">${c.label}</label><output class="inch" id="${c.key}_in" for="${c.key}"></output>
    <span class="num"><input id="${c.key}" type="number" inputmode="decimal" min="${c.min}" max="${c.max}" step="${c.step}">${c.unit}</span>
    <input type="range" id="${c.key}_r" aria-label="${c.label}" min="${c.min}" max="${c.max}" step="${c.step}"></div>` :
  c.kind === "tick" ? `<label class="check" data-for="${c.key}"><input type="checkbox" id="${c.key}">${c.label}</label>` :
  c.kind === "text" ? `<label class="text" data-for="${c.key}">${c.label}<input id="${c.key}" maxlength="24"></label>` :
  c.kind === "presets" ? `<div class="preset"><select id="preset_pick" aria-label="Load a preset"></select><button type="button" id="preset_delete">Delete</button>
    <input id="preset_name" maxlength="60" placeholder="Name for these settings" aria-label="Preset name"><button type="button" id="preset_save">Save</button></div>
    <div class="files"><button type="button" id="preset_export">Save to file</button><button type="button" id="preset_import">Open file</button>
    <button type="button" id="preset_export_all">Save all presets to one file</button></div>
    <input type="file" id="preset_file" accept=".json,application/json" hidden>
    <p class="hint" id="preset_note" role="status"></p>` :
  c.kind === "hint" ? `<p class="hint" id="${c.id}"></p>` :
  `<div class="pats" role="radiogroup" aria-label="Hole pattern">${Object.entries(ICONS).map(([v, [name, svg]]) =>
    `<label><input type="radio" name="hole_pattern" value="${v}"><svg viewBox="0 0 36 26" aria-hidden="true">${svg}</svg>${name}</label>`).join("")}</div>`
).join("")}</fieldset>`).join("");

function sync(skip) {
  for (const c of NUMS) { if (skip !== c.key) $(c.key).value = state[c.key]; $(c.key + "_r").value = state[c.key];
    if (c.unit === "mm") $(c.key + "_in").textContent = inch(state[c.key]) + " in"; }
  for (const c of TICKS) $(c.key).checked = state[c.key];
  if (skip !== "label_text") $("label_text").value = state.label_text;
  document.querySelector(`[name=hole_pattern][value=${state.hole_pattern}]`).checked = true;
  const show = (key, on) => document.querySelector(`[data-for=${key}]`).hidden = !on;
  const holes = state.hole_pattern !== "none";
  for (const k of ["hole_size", "hole_spacing", "hole_border", "holes_sides", "holes_back", "holes_front"]) show(k, holes);
  show("voronoi_seed", state.hole_pattern === "voronoi");
  show("magnets", state.feet);
  show("label_text", state.label_holder);
  $("holes_front").disabled = state.label_holder;
  $("savecard").hidden = !state.label_holder;
  $("stack").disabled = !(state.feet && state.stacking_lip && state.depth_cells > 2);
  refreshName();
  showPresetState();
  const long = Math.max(state.width_cells, state.depth_cells) * state.cell_size - 0.5;
  $("sizehint").textContent = [
    state.cell_size !== 42 && `Stacks only with bins and baseplates that also use ${both(state.cell_size)} cells. Standard Gridfinity is ${both(42)}.`,
    long > 256 && `At ${both(long)}, this is longer than a ${both(256)} print bed.`].filter(Boolean).join(" ");
  $("sizehint").hidden = !$("sizehint").textContent;
  $("holehint").hidden = !holes;
  $("holehint").textContent = (state.hole_pattern === "voronoi" ? `Openings vary around ${both(state.hole_size)}, some larger.` : `Parts narrower than ${both(state.hole_size)} can fall through.`) +
    (state.label_holder ? " The label holder replaces the front holes." : "");
}

$("form").addEventListener("input", e => {
  const t = e.target, key = t.name === "hole_pattern" ? t.name : t.id.replace(/_r$/, "");
  const c = NUMS.find(n => n.key === key);
  if (c) {
    // While typing, wait for a usable number; the field is tidied on change
    if (t.value === "" || +t.value < c.min || +t.value > c.max) return;
    state[key] = snap(c, +t.value);
  } else if (!(key in DEFAULTS)) return;       // preset controls look after themselves
  else state[key] = t.type === "checkbox" ? t.checked : t.value;
  sync(t.type === "range" ? null : key);
  queue(t.type === "range" ? 120 : 200);
});
$("form").addEventListener("change", e => {
  const c = NUMS.find(n => n.key === e.target.id);
  if (c) { if (e.target.value !== "") state[c.key] = snap(c, +e.target.value); sync(); queue(0); }
});
$("form").addEventListener("submit", e => e.preventDefault());
$("reset").onclick = () => { Object.assign(state, DEFAULTS); current = ""; autoName = true; listPresets(); sync(); queue(0); };

// ---------- Presets: [{ name, values }], kept in this browser ----------
let current = "", autoName = true;            // autoName: the name still follows the settings
const NAME_MAX = 60;
// "3x4x65 hexagon 9mm", then whatever differs from the defaults, as far as it fits
function describe(s) {
  const holes = s.hole_pattern !== "none", off = k => s[k] !== DEFAULTS[k];
  const places = [s.holes_sides && "sides", s.holes_back && "back", s.holes_front && !s.label_holder && "front"].filter(Boolean).join("+");
  const extras = [
    off("cell_size") && `${s.cell_size}mm cells`,
    s.label_holder && `label ${s.label_text.trim() || "blank"}`,
    off("wall") && `wall ${s.wall}`,
    off("front_height") && `front ${s.front_height}`,
    holes && places !== "sides+back" && (places ? `holes ${places}` : "no holes"),
    holes && off("hole_spacing") && `web ${s.hole_spacing}`,
    holes && off("hole_border") && `border ${s.hole_border}`,
    s.hole_pattern === "voronoi" && off("voronoi_seed") && `variation ${s.voronoi_seed}`,
    !s.feet && "no feet", !s.stacking_lip && "no lip", !s.diamond_floor && "smooth floor", s.feet && s.magnets && "magnets",
  ].filter(Boolean);
  let name = `${s.width_cells}x${s.depth_cells}x${s.body_height} ${holes ? `${s.hole_pattern} ${s.hole_size}mm` : "solid"}`;
  for (const x of extras) if (name.length + x.length + 2 <= NAME_MAX - 5) name += `, ${x}`;
  return name;
}
const sameValues = (a, b) => { const x = valid(a), y = valid(b); return Object.keys(DEFAULTS).every(k => x[k] === y[k]); };
// The name itself if it is free or already holds these values, else "name (2)" and so on
function freeName(list, name, values) {
  let out = name, n = 1, hit;
  while ((hit = list.find(x => same(x.name, out))) && !sameValues(hit.values, values)) out = `${name.slice(0, NAME_MAX - 5)} (${++n})`;
  return out;
}
const isAuto = (name, values) => name.replace(/ \(\d+\)$/, "") === describe(values);
function setName(name, values) { $("preset_name").value = name; autoName = isAuto(name, values); }
function refreshName() {
  if (autoName) $("preset_name").value = freeName(readPresets(), describe(state), state);
  presetButton();
}
const readPresets = () => { const p = stored(PRESETS_KEY, []); return Array.isArray(p) ? p.filter(x => typeof x?.name === "string" && x.name) : []; };
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const findPreset = name => readPresets().find(p => same(p.name, name));
function writePresets(list) {
  try { localStorage.setItem(PRESETS_KEY, JSON.stringify(list)); return true; }
  catch { presetNote("This browser would not store the preset. Check that it allows site data and is not in private mode.", true); return false; }
}
function presetNote(text, bad, undo) {
  const n = $("preset_note");
  n.textContent = text;
  n.classList.toggle("bad", !!bad);
  if (undo) n.append(" ", Object.assign(document.createElement("button"), { type: "button", className: "link", textContent: "Undo", onclick: undo }));
}
function listPresets() {
  const list = readPresets().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (current && !list.some(p => p.name === current)) current = "";
  $("preset_pick").replaceChildren(new Option(list.length ? "Choose a preset" : "No presets saved yet", ""), ...list.map(p => new Option(p.name, p.name)));
  $("preset_pick").value = current;
  $("preset_pick").disabled = !list.length;
  $("preset_delete").disabled = !current;
  $("preset_export_all").hidden = !list.length;
  refreshName();
}
function presetButton() {
  const name = $("preset_name").value.trim();
  $("preset_save").disabled = !name;
  $("preset_save").textContent = name && findPreset(name) ? "Update" : "Save";
}
function showPresetState() {
  const p = current && findPreset(current);
  if (!p) return presetNote("");
  const changed = !sameValues(p.values, state);
  presetNote(changed ? `Changed since “${p.name}” was saved.` : `Using “${p.name}”.`);
}
function savePreset() {
  const name = $("preset_name").value.trim();
  if (!name) return;
  const list = readPresets(), old = list.find(p => same(p.name, name));
  if (old) Object.assign(old, { name, values: { ...state } }); else list.push({ name, values: { ...state } });
  if (!writePresets(list)) return;
  current = name;
  listPresets();
  presetNote(old ? `Updated “${name}”.` : `Saved “${name}”.`);
}
$("preset_save").onclick = savePreset;
$("preset_name").addEventListener("input", () => { autoName = false; presetButton(); });
$("preset_name").addEventListener("change", e => { if (!e.target.value.trim()) { autoName = true; refreshName(); } });   // cleared: describe again
$("preset_name").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); savePreset(); } });
$("preset_pick").addEventListener("change", e => {
  const p = findPreset(e.target.value);
  current = p?.name ?? "";
  if (p) { Object.assign(state, valid(p.values)); setName(p.name, state); queue(0); }
  listPresets();
  sync();
});
$("preset_delete").onclick = () => {
  const gone = findPreset(current);
  if (!gone || !writePresets(readPresets().filter(p => p.name !== gone.name))) return;
  current = "";
  listPresets();
  presetNote(`Deleted “${gone.name}”.`, false, () => {
    if (!findPreset(gone.name) && !writePresets([...readPresets(), gone])) return;
    current = gone.name;
    listPresets();
    showPresetState();
  });
};

// Preset files hold { type, version, presets: [{ name, values }] }
const FILE_TYPE = "stack-bin-presets";
function exportPresets(presets, name) {
  const file = `stack-bin-${name.normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").toLowerCase() || "preset"}.json`;
  deliver(file, () => JSON.stringify({ type: FILE_TYPE, version: 1, presets }, null, 2) + "\n", "application/json", presetNote);
}
$("preset_export").onclick = () => {
  const name = $("preset_name").value.trim() || describe(state);
  exportPresets([{ name, values: { ...state } }], name);
};
$("preset_export_all").onclick = () => exportPresets(readPresets(), "presets");
$("preset_import").onclick = () => $("preset_file").click();
$("preset_file").addEventListener("change", async e => {
  const file = e.target.files[0];
  if (!file) return;
  let found = [];
  try {
    if (file.size < 5e6) {
      const data = JSON.parse(await file.text());
      if (data?.type === FILE_TYPE && Array.isArray(data.presets)) found = data.presets.filter(p => typeof p?.name === "string" && p.name.trim() && p.values && typeof p.values === "object");
    }
  } catch { /* not JSON: reported below */ }
  e.target.value = "";                        // so the same file can be opened again
  if (!found.length) return presetNote(`${file.name} is not a stack bin preset file.`, true);
  const list = readPresets(), added = [];
  let known = 0;
  for (const p of found) {
    const values = valid(p.values);
    // Never replace a preset that differs: add this one under a free name
    const name = freeName(list, p.name.trim().slice(0, NAME_MAX), values), hit = list.find(x => same(x.name, name));
    if (hit) { known++; added.push(hit); continue; }
    list.push({ name, values });
    added.push(list.at(-1));
  }
  const stored = writePresets(list);
  if (found.length === 1) {
    Object.assign(state, valid(added[0].values));
    current = stored ? added[0].name : "";
    setName(added[0].name, state);
    queue(0);
  }
  listPresets();
  if (found.length === 1) sync();
  if (!stored) return presetNote(found.length === 1 ? "Settings loaded, but this browser would not store the preset." : "This browser would not store these presets.", true);
  const fresh = found.length - known;
  presetNote(found.length === 1 ? `Opened “${added[0].name}”.`
    : (fresh ? `Added ${fresh} preset${fresh === 1 ? "" : "s"}.` : "Nothing new in this file.") + (known ? ` ${known} already here.` : ""));
});
addEventListener("storage", e => { if (e.key === PRESETS_KEY) { listPresets(); showPresetState(); } });   // saved in another tab

// ---------- Engine ----------
let worker, waiting = new Map(), nextId = 0;
const workerUrl = URL.createObjectURL(new Blob([window.WORKER_SOURCE], { type: "text/javascript" }));
function startWorker() {
  worker?.terminate();
  waiting = new Map();
  worker = new Worker(workerUrl);
  worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data); waiting.delete(data.id); };
  worker.onerror = e => { for (const f of waiting.values()) f({ error: e.message || "The geometry engine stopped." }); waiting.clear(); };
}
const ask = defs => new Promise((ok, no) => {
  const id = ++nextId;
  waiting.set(id, d => d.error ? no(new Error(d.error)) : ok(d));
  worker.postMessage({ id, defs });
});

let run = 0, timer = 0, model = null, stacked = false;
function queue(ms) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  clearTimeout(timer);
  setReady(false);
  timer = setTimeout(rebuild, ms);
}
function setReady(on) {
  for (const id of ["save3mf", "savestl", "savecard"]) $(id).disabled = !on;
  $("stage").classList.toggle("busy", !on);
}
async function rebuild() {
  const mine = ++run, s = { ...state };
  if (waiting.size) startWorker();           // drop work that is already out of date
  try {
    const tiers = stacked && s.feet && s.stacking_lip ? Math.min(3, s.depth_cells - 1) : 1;
    const bins = [];
    let inside = null;
    for (let i = 0; i < tiers; i++) {
      const b = await ask({ ...s, part: "bin", depth_cells: s.depth_cells - i });
      bins.push(b.buf);
      inside ??= b.inside;
      if (mine !== run) return;
    }
    const card = s.label_holder ? (await ask({ ...s, part: "label" })).buf : null;
    if (mine !== run) return;
    model = { s, bins, card, inside };
    draw();
    note("Print feet down, no supports.");
    setReady(true);
  } catch (e) {
    if (mine !== run) return;
    model = null;
    setReady(false);
    $("stage").classList.remove("busy");
    note("This combination could not be built: " + e.message, true);
  }
}
const note = (t, bad) => { $("note").textContent = t; $("note").style.color = bad ? "var(--bad)" : ""; };

// ---------- Mesh reading ----------
function readStl(buf) {
  const dv = new DataView(buf), n = dv.getUint32(80, true), pos = new Float32Array(n * 9);
  for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) pos[t * 9 + k] = dv.getFloat32(96 + t * 50 + k * 4, true);
  return pos;
}
function volume(p) {
  let v = 0;
  for (let i = 0; i < p.length; i += 9)
    v += p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) - p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
  return Math.abs(v) / 6000;
}

// ---------- Preview ----------
const renderer = new THREE.WebGLRenderer({ canvas: $("view"), antialias: true, alpha: true });
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 1, 5000);
camera.up.set(0, 0, 1);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = false;
orbit.maxPolarAngle = Math.PI * 0.95;
orbit.addEventListener("change", paint);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8d8573, 1.7));
const sun = new THREE.DirectionalLight(0xfff2dc, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.4;
scene.add(sun, sun.target);
const bench = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.ShadowMaterial({ opacity: 0.22 }));
bench.position.z = -0.05;
bench.receiveShadow = true;
scene.add(bench);
const parts = new THREE.Group();
scene.add(parts);
const matBin = new THREE.MeshStandardMaterial({ color: 0x8b9a63, roughness: 0.75, flatShading: true });
const matCard = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true });

function meshOf(buf, mat) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(readStl(buf), 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}
let framed = "";
function draw() {
  for (const m of parts.children) m.geometry.dispose();
  parts.clear();
  const { s, bins, card, inside } = model;
  const L = s.depth_cells * s.cell_size - 0.5, W = s.width_cells * s.cell_size - 0.5;
  // These follow the label geometry in stack_bin.scad
  const slotZ = (s.feet ? 4.75 : 0) + 1.25 + 1.5;
  bins.forEach((b, i) => {
    const m = meshOf(b, matBin);
    m.position.set(0, i * s.cell_size - L / 2, i * s.body_height);
    parts.add(m);
    if (card) {
      const c = meshOf(card, matCard);
      c.geometry.computeBoundingBox();
      // Darken the raised letters so the caption reads in the preview
      const p = c.geometry.getAttribute("position"), col = new Float32Array(p.count * 3);
      const base = new THREE.Color(0xf3e8cf), ink = new THREE.Color(0x33342d);
      for (let k = 0; k < p.count; k += 3) {
        const raised = Math.max(p.getZ(k), p.getZ(k + 1), p.getZ(k + 2)) > 1.3;
        for (let n = 0; n < 3; n++) (raised ? ink : base).toArray(col, (k + n) * 3);
      }
      c.geometry.setAttribute("color", new THREE.BufferAttribute(col, 3));
      c.rotation.x = Math.PI / 2;
      c.position.set(0, i * s.cell_size - L / 2 + 1.2 + 1.35, i * s.body_height + slotZ + c.geometry.boundingBox.max.y + 0.05);
      parts.add(c);
    }
  });
  const height = bins.length * s.body_height + (s.stacking_lip ? 3.8 : 0);
  const cm3 = bins.reduce((a, b) => a + volume(readStl(b)), 0);
  const el = (tag, text, ...kids) => { const e = document.createElement(tag); e.textContent = text; e.append(...kids); return e; };
  const several = bins.length > 1;
  const sizeRow = (label, d) => {
    const th = el("th", label);
    th.scope = "row";
    return el("tr", "", th, ...d.map(x => el("td", `${x.toFixed(1)} mm`, el("span", `${inch(x)} in`))));
  };
  $("sizes").replaceChildren(
    sizeRow(several ? "Whole stack, outside" : "Outside", [W, L, height]),
    sizeRow(several ? "Largest box, bottom bin" : "Largest box inside", inside));
  const facts = [[`${Math.round(cm3 * 1.24)} g`, "PLA if printed fully solid"]];
  if (several) facts.push([bins.map((_, i) => `${s.width_cells} × ${s.depth_cells - i}`).join(", "), "Bins, width × depth in cells"]);
  $("facts").replaceChildren(...facts.map(([v, k]) => el("div", "", el("dt", k), el("dd", v))));
  const key = [W, L, height].join();
  if (key !== framed) { framed = key; frame(W, L, height); }
  paint();
}
function frame(W, L, h) {
  const r = Math.hypot(W, L, h) / 2;
  const old = camera.position.clone().sub(orbit.target);
  const dir = old.lengthSq() > 1 ? old.normalize() : new THREE.Vector3(0.62, -0.95, 0.62).normalize();
  orbit.target.set(0, 0, h * 0.45);
  const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(16)) * Math.min(1, camera.aspect));
  camera.position.copy(orbit.target).addScaledVector(dir, r / Math.sin(half) * 1.02);
  sun.position.set(-r * 1.6, -r * 1.8, r * 3.4);
  Object.assign(sun.shadow.camera, { left: -r * 1.6, right: r * 1.6, top: r * 1.6, bottom: -r * 1.6, near: 1, far: r * 9 });
  sun.shadow.camera.updateProjectionMatrix();
  orbit.update();
}
let due = 0;
function paint() { due ||= requestAnimationFrame(() => { due = 0; renderer.render(scene, camera); }); }
const sizes = new ResizeObserver(() => {
  const b = $("view").getBoundingClientRect();
  if (!b.width || !b.height) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(b.width, b.height, false);
  camera.aspect = b.width / b.height;
  camera.updateProjectionMatrix();
  paint();
});
sizes.observe($("view"));
$("view").addEventListener("keydown", e => {
  const turn = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!turn) return;
  e.preventDefault();
  const o = camera.position.clone().sub(orbit.target), sp = new THREE.Spherical().setFromVector3(new THREE.Vector3(o.x, o.z, -o.y));
  sp.theta += turn[0] * 0.15; sp.phi = Math.min(3, Math.max(0.1, sp.phi + turn[1] * 0.12));
  const v = new THREE.Vector3().setFromSpherical(sp);
  camera.position.copy(orbit.target).add(new THREE.Vector3(v.x, -v.z, v.y));
  orbit.update();
});
$("stack").onclick = () => {
  stacked = !stacked;
  $("stack").setAttribute("aria-pressed", stacked);
  queue(0);
};

// ---------- Files ----------
function fileName(s, part, ext) {
  return `stack-bin-${s.width_cells}x${s.depth_cells}x${s.body_height}${s.cell_size === 42 ? "" : `-cell${s.cell_size}`}-${s.hole_pattern === "none" ? "solid" : s.hole_pattern}${part}.${ext}`;
}
// The saved files always hold the one bin on screen (the bottom one of a stack)
const as3mf = (m = model) => build3mf([
  { name: "Stack bin", color: "#8B9A63", pos: readStl(m.bins[0]) },
  ...(m.card ? [{ name: "Label card", color: "#E9DDC2", pos: readStl(m.card) }] : [])]);
$("save3mf").onclick = () => { const m = model; deliver(fileName(m.s, "", "3mf"), () => as3mf(m), "model/3mf", note); };
$("savestl").onclick = () => { const m = model; deliver(fileName(m.s, "", "stl"), () => m.bins[0], "model/stl", note); };
$("savecard").onclick = () => { const m = model; deliver(fileName(m.s, "-label", "stl"), () => m.card, "model/stl", note); };

// ---------- Where files go ----------
// Chrome and Edge let a page keep a folder the person picks. Elsewhere files go to Downloads.
let canPick = typeof showDirectoryPicker === "function", folder = null, declined = false;
const projectName = location.protocol === "file:" ? decodeURIComponent(location.pathname.split("/").at(-2) ?? "") : "";
const db = (mode, act) => new Promise((ok, no) => {
  const open = indexedDB.open("stack-bin-modeler", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("kept");
  open.onerror = () => no(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction("kept", mode), r = act(tx.objectStore("kept"));
    tx.oncomplete = () => { open.result.close(); ok(r.result); };
    tx.onerror = tx.onabort = () => { open.result.close(); no(tx.error); };
  };
});
function showFolder() {
  const w = $("where");
  w.textContent = folder ? `Files go to the “${folder.name}” folder.`
    : !canPick ? "Files go to your Downloads folder. Open this page in Chrome or Edge to save to the project folder."
    : declined ? "Files go to your Downloads folder."
    : `Your first save asks for a folder. Pick ${projectName ? `“${projectName}”` : "the project folder"} to keep files with the project.`;
  if (canPick) w.append(" ", Object.assign(document.createElement("button"), {
    type: "button", className: "link", id: "pickfolder", textContent: folder ? "Change" : "Choose folder", onclick: () => pickFolder().catch(() => {}) }));
}
async function pickFolder() {
  try {
    folder = await showDirectoryPicker({ id: "stack-bins", mode: "readwrite" });
    declined = false;
    db("readwrite", s => s.put(folder, "folder")).catch(() => {});   // then it lasts for this visit only
  } catch (e) {
    if (e.name === "AbortError") declined = !folder; else canPick = false;
  }
  showFolder();
  return folder;
}
async function openFolder() {
  if (!canPick) return null;
  if (!folder) return declined ? null : pickFolder();
  const ask = { mode: "readwrite" };
  if (await folder.queryPermission(ask) === "granted" || await folder.requestPermission(ask) === "granted") return folder;
  return null;
}
// Writes without replacing a different file: x.stl, x-2.stl, x-3.stl ...
async function writeInto(dir, name, data) {
  const bytes = new Uint8Array(await new Blob([data]).arrayBuffer()), dot = name.lastIndexOf(".");
  for (let n = 1; ; n++) {
    const out = n === 1 ? name : `${name.slice(0, dot)}-${n}${name.slice(dot)}`;
    let old = null;
    try { old = await (await dir.getFileHandle(out)).getFile(); }
    catch (e) { if (e.name === "TypeMismatchError") continue; if (e.name !== "NotFoundError") throw e; }
    if (old) {
      if (old.size === bytes.length && new Uint8Array(await old.arrayBuffer()).every((b, i) => b === bytes[i])) return out;
      continue;
    }
    const w = await (await dir.getFileHandle(out, { create: true })).createWritable();
    await w.write(bytes);
    await w.close();
    return out;
  }
}
async function deliver(name, make, type, say) {
  let why = "";
  try {
    const dir = await openFolder();
    if (dir) return say(`Saved ${await writeInto(dir, name, make())} to “${dir.name}”.`);
    if (folder) why = ` Chrome was not allowed to write to “${folder.name}”.`;
  } catch (e) {
    why = ` Writing to “${folder?.name}” failed: it may have been moved or renamed. Your next save asks for the folder again.`;
    folder = null;
    db("readwrite", s => s.delete("folder")).catch(() => {});
    showFolder();
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([make()], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  say(`Saved ${name} to Downloads.${why}`, !!why);
}
showFolder();
if (canPick) db("readonly", s => s.get("folder")).then(h => { if (h && !folder) { folder = h; showFolder(); } }).catch(() => {});
window.modeler = { state, as3mf, get model() { return model; } };   // for tests

startWorker();
listPresets();
sync();
queue(0);
