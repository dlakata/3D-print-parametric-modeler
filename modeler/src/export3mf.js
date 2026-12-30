// Minimal 3MF writer: one object per part, laid side by side on the bed.
const enc = new TextEncoder();
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };

function zip(files) {
  const out = [], dir = []; let at = 0, dirLen = 0;
  for (const [name, text] of files) {
    const n = enc.encode(name), d = enc.encode(text), head = new DataView(new ArrayBuffer(26));
    // version, flags, method (stored), time, date (1980-01-01), crc, sizes, name length, extra length
    [20, 0, 0, 0, 33].forEach((v, i) => head.setUint16(i * 2, v, true));
    head.setUint32(10, crc32(d), true); head.setUint32(14, d.length, true); head.setUint32(18, d.length, true);
    head.setUint16(22, n.length, true);
    const h = new Uint8Array(head.buffer), offset = new DataView(new ArrayBuffer(14));
    offset.setUint32(10, at, true);
    out.push(Uint8Array.of(0x50, 0x4b, 3, 4), h, n, d);
    dir.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), h, new Uint8Array(offset.buffer), n);
    at += 30 + n.length + d.length; dirLen += 46 + n.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, dirLen, true); end.setUint32(16, at, true);
  const all = [...out, ...dir, new Uint8Array(end.buffer)], buf = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
  let p = 0; for (const b of all) { buf.set(b, p); p += b.length; }
  return buf;
}

function meshXml(pos) {
  const ids = new Map(), verts = [], tris = [];
  for (let t = 0; t < pos.length; t += 9) {
    const v = [0, 3, 6].map(k => {
      const key = `x="${pos[t + k]}" y="${pos[t + k + 1]}" z="${pos[t + k + 2]}"`;
      if (!ids.has(key)) { ids.set(key, verts.length); verts.push(`<vertex ${key}/>`); }
      return ids.get(key);
    });
    if (v[0] !== v[1] && v[1] !== v[2] && v[0] !== v[2]) tris.push(`<triangle v1="${v[0]}" v2="${v[1]}" v3="${v[2]}"/>`);
  }
  return `<mesh><vertices>${verts.join("")}</vertices><triangles>${tris.join("")}</triangles></mesh>`;
}

export function build3mf(parts) {
  let y = 0;
  const box = p => { let a = 1e9, b = -1e9; for (let i = 1; i < p.length; i += 3) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); } return [a, b]; };
  const items = parts.map((p, i) => {
    const [a, b] = box(p.pos), shift = i === 0 ? -a : y - b;   // later parts go in front of the first
    y = i === 0 ? -6 : y - (b - a) - 6;
    return `<item objectid="${i + 2}" transform="1 0 0 0 1 0 0 0 1 0 ${shift} 0"/>`;
  });
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><basematerials id="1">${
    parts.map(p => `<base name="${p.name}" displaycolor="${p.color}FF"/>`).join("")}</basematerials>${
    parts.map((p, i) => `<object id="${i + 2}" type="model" name="${p.name}" pid="1" pindex="${i}">${meshXml(p.pos)}</object>`).join("")}</resources><build>${items.join("")}</build></model>`;
  return zip([
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`],
    ["3D/3dmodel.model", model]]);
}
