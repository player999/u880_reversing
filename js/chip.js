// Loads the reconstructed chip once: mask geometry (triangles with node numbers) and the transistor table.
let pending;
export const PX = 0.43, OX = 100, OY = 10006, DIE = { w: 4513, h: 4251 }, IMG = { w: 10688, h: 10128 };
export const um2px = (x, y) => [x / PX + OX, OY - y / PX], px2um = (x, y) => [(x - OX) * PX, (OY - y) * PX];
async function read(name) {
  const [meta, bin] = await Promise.all([
    fetch(`data/${name}.json`).then(r => { if (!r.ok) throw Error(name); return r.json(); }),
    fetch(`data/${name}.bin.gz`).then(async r => {
      if (!r.ok) throw Error(name); const b = new Uint8Array(await r.arrayBuffer()); if (b[0] !== 0x1f || b[1] !== 0x8b) return b.buffer; // already unpacked on the way
      return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    })]);
  let o = 0; const geo = {};
  for (const l of meta.layers) {
    const n = l.verts, x = new Uint16Array(bin, o, n), y = new Uint16Array(bin, o + 2 * n, n), id = new Uint16Array(bin, o + 4 * n, n); o += 6 * n + (n % 2 ? 2 : 0);
    const index = new Uint32Array(bin, o, l.index); o += 4 * l.index; geo[l.name] = { x, y, id, index };
  }
  return { meta, geo };
}
// Who decided what: added and removed shapes (vertex id = category + 16 * kind) and the category of every transistor.
export const WHO = [['nn9', '#8fa6cf'], ['nn13', '#3d7bff'], ['twin', '#b07cff'], ['metal', '#ff9a2e'], ['wide', '#1fd0c4'], ['eye', '#f2dc3a'], ['dust', '#ff7ac2'], ['elec', '#ff4040'], ['late', '#8be04e'], ['out', '#ffffff']];
let whoP; export const loadWho = () => whoP ??= read('who').then(({ meta, geo }) => ({ ...meta, geo: geo.who, t: Uint8Array.from(meta.t, Number) })).catch(e => { whoP = null; throw e; });
export const loadChip = () => pending ??= (async () => {
  const { meta, geo } = await read('chip');
  const T = meta.t, name = new Map(meta.nodes.map((s, i) => [s, i]));
  // friendly names: node -> signal, with '~' for the inverted sense
  const sig = new Map(); for (const [k, v] of Object.entries(meta.sig)) { const inv = v[0] === '~', i = name.get(inv ? v.slice(1) : v); if (i && !sig.has(i)) sig.set(i, (inv ? '~' : '') + k); }
  const gates = new Uint16Array(meta.nodes.length), drains = new Uint16Array(meta.nodes.length);
  for (let i = 0; i < T.g.length; i++) { gates[T.g[i]]++; drains[T.d[i]]++; if (T.s[i] !== T.d[i]) drains[T.s[i]]++; }
  return { ...meta, geo, name, sigOf: sig, gates, drains };
})();

// Which triangle of a layer holds the point (GDS units of 0.1 µm)? Returns the id or -1.
export function pick(g, px, py) {
  const { x, y, id, index: I } = g;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i], b = I[i + 1], c = I[i + 2], x0 = x[a], x1 = x[b], x2 = x[c];
    if ((x0 < px && x1 < px && x2 < px) || (x0 > px && x1 > px && x2 > px)) continue;
    const y0 = y[a], y1 = y[b], y2 = y[c]; if ((y0 < py && y1 < py && y2 < py) || (y0 > py && y1 > py && y2 > py)) continue;
    const d1 = (px - x1) * (y0 - y1) - (x0 - x1) * (py - y1), d2 = (px - x2) * (y1 - y2) - (x1 - x2) * (py - y2), d3 = (px - x0) * (y2 - y0) - (x2 - x0) * (py - y0);
    if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return id[a];
  }
  return -1;
}
