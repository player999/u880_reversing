// Switch-level simulator of the reconstructed transistor netlist.
// Every node is 0 or 1. Open switches join nodes into groups; a group takes its value from
// GND > VCC > an outside driver > a depletion load > the charge it already holds.
// When a group reaches both rails, node voltages are solved as in a resistor network.
const VTH = 0.36, KUP = 0.2, KFALL = 0.8, KRISE = 0.3, CAP = 0.0135;

class Heap {            // events ordered by time, then newest first
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  static lt(p, q) { return p.t < q.t || (p.t === q.t && p.id < q.id); }
  push(e) { const a = this.a; let i = a.length; a.push(e); while (i) { const p = (i - 1) >> 1; if (!Heap.lt(e, a[p])) break; a[i] = a[p]; i = p; } a[i] = e; }
  pop() { const a = this.a, r = a[0], e = a.pop(); const n = a.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && Heap.lt(a[c + 1], a[c])) c++; if (!Heap.lt(a[c], e)) break; a[i] = a[c]; i = c; } a[i] = e; } return r; }
  clear() { this.a.length = 0; }
}

export class Sim {
  constructor(chip) {
    const n = this.n = chip.nodes.length, T = chip.t; // node 0 is unused, 1 = GND, 2 = VCC
    const id = this.id = new Map(chip.nodes.map((s, i) => [s, i]));
    const sw = [], series = new Map(); this.pull = new Uint8Array(n); this.gl = new Float32Array(n);
    for (let i = 0; i < T.ty.length; i++) {
      const d = T.d[i], g = T.g[i], s = T.s[i], wl = T.wl[i];
      if (T.ty[i] === 'D' && ((d === 2 && s === g) || (s === 2 && d === g))) { this.pull[g] = 1; this.gl[g] += wl; }
      else if (T.ty[i] === 'D' && (g === d || g === s || d === 2 || s === 2)) { if (!series.has(g)) series.set(g, []); series.get(g).push(wl); }
      else sw.push([T.ty[i] === 'E' ? g : 2, d, s, Math.max(wl, 0.05)]);
    }
    for (const [g, L] of series) { this.pull[g] = 1; this.gl[g] += 1 / L.reduce((q, x) => q + 1 / x, 0); }
    for (let i = 0; i < n; i++) if (!this.gl[i]) this.gl[i] = 0.3;
    const m = this.m = sw.length;
    this.g = Int32Array.from(sw, r => r[0]); this.a = Int32Array.from(sw, r => r[1]); this.b = Int32Array.from(sw, r => r[2]); this.wl = Float32Array.from(sw, r => r[3]);
    this.cap = Float32Array.from(chip.cap, c => 1 + CAP * c);
    [this.gs, this.gi] = this.csr(this.g); [this.cs, this.ci] = this.csr(this.a, this.b);
    this.v = new Uint8Array(n); this.v[2] = 1; this.on = new Uint8Array(m); this.force = new Int8Array(n).fill(-1);
    this.dirty = new Uint8Array(n); this.seen = new Uint8Array(n); this.pos = new Int32Array(n); this.q = [];
    this.evid = new Float64Array(n); this.evv = new Uint8Array(n); this.evt = new Float64Array(n); this.ids = 0; this.pq = new Heap(); this.now = 0; this.flips = 0; this.act = new Uint8Array(n);
    for (let t = 0; t < m; t++) if (this.g[t] === 2) this.on[t] = 1;
    for (let k = 3; k < n; k++) this.mark(k);
    this.R = new Float32Array(n); this.V = new Float32Array(n); this.o = new Uint8Array(n); this.done = new Uint8Array(n);
  }
  csr(k1, k2) { const n = this.n, s = new Int32Array(n + 1); for (const x of k1) s[x + 1]++; if (k2) for (const x of k2) s[x + 1]++; for (let j = 0; j < n; j++) s[j + 1] += s[j]; const p = s.slice(), i = new Int32Array(s[n]); k1.forEach((x, t) => i[p[x]++] = t); if (k2) k2.forEach((x, t) => i[p[x]++] = t); return [s, i]; }
  mark(k) { if (!this.dirty[k]) { this.dirty[k] = 1; this.q.push(k); } }
  set(k, v) { this.force[k] = v; this.mark(k); }              // -1 released, 2/3 held at 0/1
  other(t, u) { return this.a[t] === u ? this.b[t] : this.a[t]; }
  flip(u, x) { const s = this; s.v[u] = x; s.flips++; s.act[u] = 255; for (let j = s.gs[u]; j < s.gs[u + 1]; j++) { const t = s.gi[j]; if (s.on[t] === x) continue; s.on[t] = x; if (s.a[t] > 2) s.mark(s.a[t]); if (s.b[t] > 2) s.mark(s.b[t]); } }
  fight(G) {
    const s = this, n = G.length, V = s.V; for (let i = 0; i < n; i++) { V[i] = 0.3; s.pos[G[i]] = i; }
    for (let it = 0; it < 200; it++) {
      let mx = 0;
      for (let i = 0; i < n; i++) {
        const u = G[i]; let a = 1e-6, b = 0; if (s.pull[u]) { a += s.gl[u] * 0.5; b = s.gl[u] * 0.5; } const vu = V[i];
        for (let j = s.cs[u]; j < s.cs[u + 1]; j++) { const t = s.ci[j]; if (!s.on[t]) continue; const z = s.other(t, u), vz = z === 1 ? 0 : z === 2 ? 1 : V[s.pos[z]], lo = Math.min(vu, vz), hi = Math.max(vu, vz); let k = 0.8 - lo - 0.5 * (hi - lo); if (k < 0.002) k = 0.002; k *= s.wl[t]; a += k; b += k * vz; }
        const nv = 0.4 * V[i] + 0.6 * b / a, d = Math.abs(nv - V[i]); if (d > mx) mx = d; V[i] = nv;
      }
      if (mx < 0.0005) break;
    }
    for (let i = 0; i < n; i++) s.o[i] = V[i] > VTH ? 1 : 0;
  }
  resist(G, nv) {       // resistance of the best path from the source of value nv to every node of the group
    const s = this, n = G.length, R = s.R, D = s.done, up = nv ? KUP : 1; for (let i = 0; i < n; i++) { R[i] = 1e9; D[i] = 0; s.pos[G[i]] = i; }
    for (let i = 0; i < n; i++) { const u = G[i]; if (s.force[u] >= 0) R[i] = 0.001; if (nv && s.pull[u]) R[i] = Math.min(R[i], 1 / (s.gl[u] * 0.5)); for (let j = s.cs[u]; j < s.cs[u + 1]; j++) { const t = s.ci[j]; if (s.on[t] && s.other(t, u) === nv + 1) R[i] = Math.min(R[i], 1 / (s.wl[t] * up)); } }
    for (let it = 0; it < n; it++) { let bi = -1; for (let i = 0; i < n; i++) if (!D[i] && (bi < 0 || R[i] < R[bi])) bi = i; if (bi < 0 || R[bi] >= 1e9) break; D[bi] = 1; const u = G[bi]; for (let j = s.cs[u]; j < s.cs[u + 1]; j++) { const t = s.ci[j]; if (!s.on[t]) continue; const z = s.other(t, u); if (z < 3) continue; const i = s.pos[z], r = R[bi] + 1 / (s.wl[t] * up); if (r < R[i]) R[i] = r; } }
  }
  spread(G, nv) {       // charge sharing: distance from the nodes that already hold nv
    const s = this, n = G.length, R = s.R, up = nv ? KUP : 1; for (let i = 0; i < n; i++) { s.pos[G[i]] = i; R[i] = s.v[G[i]] === nv ? 0 : 1e9; }
    for (let it = 0; it < n; it++) { let ch = false; for (let i = 0; i < n; i++) if (R[i] < 1e9) { const u = G[i]; for (let j = s.cs[u]; j < s.cs[u + 1]; j++) { const t = s.ci[j]; if (!s.on[t]) continue; const z = s.other(t, u); if (z < 3) continue; const r = R[i] + 1 / (s.wl[t] * up), p = s.pos[z]; if (r < R[p] - 1e-6) { R[p] = r; ch = true; } } } if (!ch) break; }
  }
  eval() {
    const s = this, q = s.q, vis = [], G = []; s.q = []; for (const k of q) s.dirty[k] = 0;
    for (const k of q) {
      if (k < 3 || s.seen[k]) continue; G.length = 0; G.push(k); s.seen[k] = 1; let gnd = false, vcc = false, pu = false, f = -1, hard = -1, c0 = 0, c1 = 0;
      for (let i = 0; i < G.length; i++) {
        const u = G[i], fu = s.force[u]; if (fu >= 2) hard = fu - 2; else if (fu >= 0) { if (fu === 0) f = 0; else if (f < 0) f = 1; } if (s.pull[u]) pu = true; if (s.v[u]) c1 += s.cap[u]; else c0 += s.cap[u];
        for (let j = s.cs[u]; j < s.cs[u + 1]; j++) { const t = s.ci[j]; if (!s.on[t]) continue; const z = s.other(t, u); if (z === 1) gnd = true; else if (z === 2) vcc = true; else if (!s.seen[z]) { s.seen[z] = 1; G.push(z); } }
      }
      const n = G.length, o = s.o; for (const u of G) vis.push(u); let fl = false;
      if (gnd && vcc && hard < 0) s.fight(G); else { const nv = hard >= 0 ? hard : gnd ? 0 : vcc ? 1 : f >= 0 ? f : pu ? 1 : c1 > c0 ? 1 : 0; fl = hard < 0 && !gnd && !vcc && f < 0 && !pu; for (let i = 0; i < n; i++) o[i] = nv; }
      for (let nv = 0; nv < 2; nv++) {
        let C = 0, any = false; for (let i = 0; i < n; i++) if (o[i] === nv && s.v[G[i]] !== nv) { C += s.cap[G[i]]; any = true; }
        if (!any) { for (let i = 0; i < n; i++) if (o[i] === nv) s.evid[G[i]] = 0; continue; }
        if (fl) s.spread(G, nv); else s.resist(G, nv);
        for (let i = 0; i < n; i++) { const u = G[i]; if (o[i] !== nv) continue; if (s.v[u] === nv) { s.evid[u] = 0; continue; } const t = s.force[u] >= 0 ? s.now : s.now + 0.01 + (s.R[i] >= 1e8 ? 1 : s.R[i]) * C * (nv ? KRISE : KFALL); if (s.evid[u] && s.evv[u] === nv && s.evt[u] <= t) continue; s.evid[u] = ++s.ids; s.evv[u] = nv; s.evt[u] = t; s.pq.push({ t, k: u, id: s.ids }); }
      }
    }
    for (const u of vis) s.seen[u] = 0;
  }
  settle(max = 60000) {
    const s = this; let w = 0; s.now = 0; if (s.q.length) s.eval();
    while (s.pq.size) {
      const e = s.pq.pop(); if (s.evid[e.k] !== e.id) continue;
      if (++w > max) { s.pq.clear(); for (let k = 3; k < s.n; k++) if (s.evid[k]) { s.evid[k] = 0; s.mark(k); } return -1; }
      s.now = e.t; s.evid[e.k] = 0; s.flip(e.k, s.evv[e.k]);
      while (s.pq.size && s.pq.a[0].t <= s.now) { const x = s.pq.pop(); if (s.evid[x.k] !== x.id) continue; s.evid[x.k] = 0; s.flip(x.k, s.evv[x.k]); }
      if (s.q.length) s.eval();
    }
    return w;
  }
}

const CTL = ['M1n', 'MREQ', 'IORQ', 'RD', 'WR', 'RFSH', 'HALT', 'BUSAK'];
// The chip on a test board: it sees memory and ports only through the package pins.
export class Board {
  constructor(chip) {
    const s = this.sim = new Sim(chip), pin = p => { const k = s.id.get('PIN_' + p) ?? s.id.get(p); if (k === undefined) throw Error('no pin ' + p); return k; };
    this.C = CTL.map(p => pin(p)); this.A = Array.from({ length: 16 }, (_, i) => pin('A' + i)); this.D = Array.from({ length: 8 }, (_, i) => pin('D' + i));
    this.phi = pin('PHI'); this.in = Object.fromEntries(['INT', 'NMI', 'WAIT', 'BUSRQ', 'RESET'].map(p => [p, pin(p)]));
    this.mem = new Uint8Array(65536); this.out = []; this.drv = null; this.wr = null; this.ph = 1; this.half = 0; this.bad = 0; this.port = () => 0xff;
    for (const p in this.in) s.set(this.in[p], 3);
  }
  num(L) { let x = 0; for (let i = 0; i < L.length; i++) x |= this.sim.v[L[i]] << i; return x; }
  put(b) { if (b === this.drv) return false; this.drv = b; this.D.forEach((k, i) => this.sim.set(k, b === null ? -1 : 2 + (b >> i & 1))); return true; }
  step() {
    const s = this.sim; s.set(this.phi, 2 + this.ph); if (s.settle() < 0) this.bad++; let c;
    for (let k = 0; k < 4; k++) {
      c = this.C.map(z => s.v[z]); const [m1, mq, iq, rd, wr, , , ba] = c, a = this.num(this.A); let b = null;
      if (!ba) b = null; else if (!mq && !rd) b = this.mem[a]; else if (!iq && !rd) b = this.port(a); else if (!iq && !m1) b = 0xff;
      if (!this.put(b)) break; if (s.settle() < 0) this.bad++;
    }
    const [m1, mq, iq, rd, wr, rf, ht, ba] = c, a = this.num(this.A), d = this.num(this.D);
    if (!wr && ba) this.wr = [mq ? 'O' : 'W', a, d]; else if (this.wr) { const [k, x, y] = this.wr; if (k === 'W') this.mem[x] = y; else this.out.push([x, y]); this.wr = null; }
    const r = { ph: this.ph, m1, mq, iq, rd, wr, rf, ht, ba, a, d }; this.ph ^= 1; this.half++; return r;
  }
  reset(n = 16) { const s = this.sim; s.set(this.in.RESET, 2); for (let i = 0; i < 2 * n; i++) this.step(); s.set(this.in.RESET, 3); }
}
