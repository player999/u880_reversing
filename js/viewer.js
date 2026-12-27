// WebGL2 view of the die: photo tiles underneath, mask polygons on top, rulers and floorplan over both.
import { loadChip, loadWho, WHO, pick, PX, OX, OY, IMG, um2px, px2um } from './chip.js';
export const LAYERS = [ // drawing order, bottom to top; chan belongs to diffusion
  { id: 'diff', c: [0.16, 0.74, 0.46] }, { id: 'depl', c: [0.62, 0.42, 0.95], hatch: 1 }, { id: 'buried', c: [0.98, 0.7, 0.16] },
  { id: 'poly', c: [0.95, 0.27, 0.27] }, { id: 'chan', c: [1, 0.86, 0.3] }, { id: 'contact', c: [0.05, 0.06, 0.12] }, { id: 'metal', c: [0.35, 0.62, 1] }, { id: 'pad', c: [0.92, 0.94, 1], hatch: 2 }];
const BASES = { t34: 0, kr: 1, z80a: 1 }, TILE = 512;
const VT = `#version 300 es
in vec2 q; uniform vec4 r; uniform vec4 v; out vec2 uv; void main(){ uv=q; vec2 w=r.xy+q*r.zw; gl_Position=vec4((w-v.xy)*v.zw,0,1); }`;
const FT = `#version 300 es
precision mediump float; in vec2 uv; uniform sampler2D t; uniform float a, sat; out vec4 o; void main(){ vec3 c=texture(t,uv).rgb; float g=dot(c,vec3(.3,.59,.11)); o=vec4(mix(vec3(g),c,sat)*a,a); }`;
const VG = `#version 300 es
precision highp float; precision highp int; precision highp usampler2D; in float gx; in float gy; in uint id; uniform vec4 v; uniform highp usampler2D st; uniform uint sel; uniform bool plain;
flat out vec2 s; flat out float hit; void main(){ vec2 w=vec2(gx*${(0.1 / PX).toFixed(8)}+${OX}.0, ${OY}.0-gy*${(0.1 / PX).toFixed(8)}); gl_Position=vec4((w-v.xy)*v.zw,0,1);
 s = plain ? vec2(0) : vec2(texelFetch(st, ivec2(int(id)&63,int(id)>>6),0).rg)/255.; hit = !plain && id==sel ? 1.:0.; }`;
const FG = `#version 300 es
precision highp float; flat in vec2 s; flat in float hit; uniform vec3 c; uniform float a; uniform int hatch; uniform bool live, hasSel, chan; out vec4 o;
void main(){ vec3 k=c; float al=a;
 if(live && hatch==0){ float h=s.y; vec3 hi=chan?vec3(1.,.95,.6):mix(c,vec3(1.,.93,.55),.62); k = s.x>.5? hi : c*.32; k=mix(k, vec3(1.), h*.75); al = s.x>.5? min(1.,a*1.25+.2*h) : a*.75; }
 if(hasSel){ if(hit>.5){ k=vec3(1.,.84,.2); al=max(a,.92);} else al*=.38; }
 if(hatch==1){ if(mod(gl_FragCoord.x+gl_FragCoord.y,8.)>2.2) al*=.22; } else if(hatch==2){ if(mod(gl_FragCoord.x-gl_FragCoord.y,12.)>2.) al*=.18; }
 o=vec4(k*al,al); }`;
// "who decided": one colour per category; kind 0 seen by the network, 1 added, 2 removed (hatched), 3 transistor channel
const VW = `#version 300 es
precision highp float; precision highp int; in float gx; in float gy; in uint id; uniform vec4 v; uniform vec3 pal[10]; uniform int force; uniform uint mask; flat out vec3 k; flat out int kind;
void main(){ uint c = force>=0 ? 0u : id&15u; kind = force>=0 ? force : int(id>>4); k=pal[c]; vec2 w=vec2(gx*${(0.1 / PX).toFixed(8)}+${OX}.0, ${OY}.0-gy*${(0.1 / PX).toFixed(8)}); gl_Position=(mask>>c&1u)==1u ? vec4((w-v.xy)*v.zw,0,1) : vec4(2,2,2,1); }`;
const FW = `#version 300 es
precision highp float; flat in vec3 k; flat in int kind; uniform float a; out vec4 o;
void main(){ float al=a; vec3 c=k; if(kind==0) al*=.3; else if(kind==1) al*=.8; else if(kind==2){ if(mod(gl_FragCoord.x+gl_FragCoord.y,8.)>3.) al*=.12; } else c=mix(k,vec3(1.),.22); o=vec4(c*al,al); }`;

// where a block's name fits best: the point farthest from its outline, and the free width there
function anchor(b) {
  if (b.anchor) return b.anchor; let best = { r: -1 };
  for (const P of b.parts) {
    const X = P.map(p => p[0]), Y = P.map(p => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), E = P.map((p, i) => [p, P[(i + 1) % P.length]]), cross = y => E.filter(([a, c]) => (a[1] > y) !== (c[1] > y)).map(([a, c]) => a[0] + (y - a[1]) / (c[1] - a[1]) * (c[0] - a[0])).sort((a, c) => a - c);
    for (let j = 1; j < 24; j++) { const y = y0 + (y1 - y0) * j / 24, C = cross(y); for (let i = 0; i + 1 < C.length; i += 2) { const x = (C[i] + C[i + 1]) / 2, w = C[i + 1] - C[i]; let r = 1e9; for (const [a, c] of E) { const dx = c[0] - a[0], dy = c[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); r = Math.min(r, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)); } if (Math.min(r, w / 5) > best.k || best.r < 0) best = { x, y, w, r, k: Math.min(r, w / 5) }; } }
  }
  return b.anchor = best;
}
export class DieViewer {
  constructor(host, opt = {}) {
    this.host = host; this.opt = opt; this.cv = document.createElement('canvas'); this.ov = document.createElement('canvas'); this.cv.className = 'die-gl'; this.ov.className = 'die-ov'; host.prepend(this.cv, this.ov);
    const gl = this.gl = this.cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) { host.classList.add('no-gl'); this.dead = true; return; }
    this.g2 = this.ov.getContext('2d'); this.view = { x: IMG.w / 2, y: IMG.h / 2, s: 0.05 }; this.base = 't34'; this.baseOp = 1; this.sat = 1;
    this.layers = Object.fromEntries(LAYERS.map(l => [l.id, { on: false, op: 0.6 }])); this.floor = { on: false, op: 0.5 }; this.who = { on: false, op: 0.9, mask: 0x3ff }; this.rulers = opt.rulers ?? true; this.live = false; this.sel = 0; this.measure = null; this.blockName = b => b.id; this.hoverBlock = null;
    this.tiles = new Map(); this.pt = this.prog(VT, FT); this.pg = this.prog(VG, FG); this.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.stData = new Uint8Array(64 * 64 * 2);
    this.st = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.st); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8UI, 64, 64, 0, gl.RG_INTEGER, gl.UNSIGNED_BYTE, this.stData); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host); this.resize(); this.fit(); if (opt.interactive !== false) this.input();
    this.cv.addEventListener('webglcontextlost', e => e.preventDefault()); this.cv.addEventListener('webglcontextrestored', () => location.reload());
    new IntersectionObserver(es => { this.visible = es.at(-1).isIntersecting; this.dirty(); }, { rootMargin: '200px' }).observe(host);
    this.ready = loadChip().then(c => { this.chip = c; this.upload(c); this.dirty(); });
  }
  prog(v, f) { const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u, a: n => gl.getAttribLocation(p, n) }; }
  upload(c) {
    const gl = this.gl, A = this.pg.a; this.buf = {};
    for (const [k, g] of Object.entries(c.geo)) {
      const id = k === 'chan' ? Uint16Array.from(g.id, t => t ? c.t.g[t - 1] : 0) : g.id, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const put = (d, n, int) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); const l = A(n); if (l < 0) return; gl.enableVertexAttribArray(l); int ? gl.vertexAttribIPointer(l, 1, gl.UNSIGNED_SHORT, 0, 0) : gl.vertexAttribPointer(l, 1, gl.UNSIGNED_SHORT, false, 0, 0); };
      put(g.x, 'gx'); put(g.y, 'gy'); put(id, 'id', true); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.index, gl.STATIC_DRAW); this.buf[k] = { vao, n: g.index.length };
    }
    gl.bindVertexArray(null);
  }
  needWho() { // the layer's own file is fetched the first time it is switched on
    if (this.dead || this.whoData || this.whoWait || this.whoFail) return; this.whoWait = true;
    Promise.all([loadWho(), this.ready]).then(([w]) => {
      const gl = this.gl, c = this.chip; this.pw = this.prog(VW, FW); const g = c.geo.chan, ch = { x: g.x, y: g.y, index: g.index, id: Uint16Array.from(g.id, t => 48 + (t ? w.t[t - 1] : 0)) };
      const vao = q => { const o = gl.createVertexArray(); gl.bindVertexArray(o); const put = (d, n, int) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); const l = this.pw.a(n); gl.enableVertexAttribArray(l); int ? gl.vertexAttribIPointer(l, 1, gl.UNSIGNED_SHORT, 0, 0) : gl.vertexAttribPointer(l, 1, gl.UNSIGNED_SHORT, false, 0, 0); }; put(q.x, 'gx'); put(q.y, 'gy'); put(q.id, 'id', true); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, q.index, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao: o, n: q.index.length }; };
      this.whoBuf = { net: ['diff', 'poly', 'metal'].map(k => vao(c.geo[k])), fix: vao(w.geo), chan: vao(ch) }; this.whoData = w; this.onwho?.(); this.dirty();
    }).catch(e => { this.whoFail = true; console.error(e); this.onwho?.(true); }).finally(() => { this.whoWait = false; });
  }
  drawWho(v4) {
    const q = this.who; if (!q.on || q.op <= 0) return; if (!this.whoData) return this.needWho(); const gl = this.gl, { p, u } = this.pw, B = this.whoBuf, run = (b, f) => { gl.uniform1i(u.force, f); gl.bindVertexArray(b.vao); gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_INT, 0); };
    gl.useProgram(p); gl.uniform4f(u.v, ...v4); gl.uniform1f(u.a, q.op); gl.uniform1ui(u.mask, q.mask); gl.uniform3fv(u.pal ?? u['pal[0]'], WHO.flatMap(([, c]) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)));
    B.net.forEach(b => run(b, 0)); run(B.fix, -1); run(B.chan, -1); gl.bindVertexArray(null);
  }
  resize() { const r = this.host.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); if (!r.width) return; const ow = this.W, oh = this.H; this.W = r.width; this.H = r.height; this.dpr = d; for (const c of [this.cv, this.ov]) { c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); } if (this.fitted && (ow !== this.W || oh !== this.H)) this.fit(); this.draw(); }
  fit() { const m = this.rulers ? 44 : 0; this.view = { x: IMG.w / 2, y: IMG.h / 2, s: Math.min((this.W - m) / IMG.w, (this.H - m) / IMG.h) * 0.985 }; this.fitted = true; this.dirty(); }
  dirty() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }
  go(x, y, w, ms = 1100) { // fly to a place; w = visible width in photo pixels
    this.fitted = false; const a = { ...this.view }, s = Math.min(this.W, this.H * 1.3) / w; if (!ms || matchMedia('(prefers-reduced-motion:reduce)').matches) { this.view = { x, y, s }; return this.dirty(); }
    const t0 = performance.now(), l0 = Math.log(a.s), l1 = Math.log(s), far = Math.hypot(x - a.x, y - a.y) * Math.min(a.s, s) / this.W, dip = Math.min(1.6, far * 0.9); cancelAnimationFrame(this.fly);
    const f = t => { const k = Math.min(1, (t - t0) / ms), e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; this.view = { x: a.x + (x - a.x) * e, y: a.y + (y - a.y) * e, s: Math.exp(l0 + (l1 - l0) * e - dip * Math.sin(Math.PI * k)) }; this.dirty(); if (k < 1) this.fly = requestAnimationFrame(f); else this.onview?.(); }; this.fly = requestAnimationFrame(f);
  }
  toWorld(x, y) { return [this.view.x + (x - this.W / 2) / this.view.s, this.view.y + (y - this.H / 2) / this.view.s]; }
  toScreen(x, y) { return [(x - this.view.x) * this.view.s + this.W / 2, (y - this.view.y) * this.view.s + this.H / 2]; }
  zoom(k, x = this.W / 2, y = this.H / 2) { const s = Math.min(24, Math.max(0.02, this.view.s * k)), [wx, wy] = this.toWorld(x, y); this.view = { s, x: wx - (x - this.W / 2) / s, y: wy - (y - this.H / 2) / s }; this.fitted = false; this.clamp(); this.dirty(); }
  clamp() { const v = this.view; v.x = Math.min(IMG.w, Math.max(0, v.x)); v.y = Math.min(IMG.h, Math.max(0, v.y)); }
  input() {
    const el = this.ov, P = new Map(); let moved = 0, last = 0, from, drawn; el.tabIndex = 0;
    const at = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('pointerdown', e => { if (!this.host.classList.contains('active') && e.pointerType !== 'mouse') return; el.setPointerCapture(e.pointerId); P.set(e.pointerId, at(e)); moved = 0; from = at(e); drawn = false; cancelAnimationFrame(this.fly); });
    el.addEventListener('pointermove', e => {
      const p = at(e); this.cur = p; this.oncursor?.(px2um(...this.toWorld(...p))); if (this.tool === 'measure' && this.measure?.b === null) { this.measure.c = this.toWorld(...p); this.dirty(); }
      if (!P.has(e.pointerId)) { if (this.floor.on) { const b = this.blockAt(...this.toWorld(...p)); if (b !== this.hoverBlock) { this.hoverBlock = b; this.dirty(); } } return; }
      const o = P.get(e.pointerId), all = [...P.values()];
      if (P.size === 2) { const q = all.find(z => z !== o), d0 = Math.hypot(o[0] - q[0], o[1] - q[1]), d1 = Math.hypot(p[0] - q[0], p[1] - q[1]); this.zoom(d1 / Math.max(d0, 1), q[0], q[1]); moved = 99; }
      else if (this.tool === 'measure') { moved += Math.abs(p[0] - o[0]) + Math.abs(p[1] - o[1]); if (moved >= 6) { this.measure = { a: this.toWorld(...from), b: this.toWorld(...p) }; drawn = true; this.dirty(); } }
      else { this.view.x -= (p[0] - o[0]) / this.view.s; this.view.y -= (p[1] - o[1]) / this.view.s; moved += Math.abs(p[0] - o[0]) + Math.abs(p[1] - o[1]); this.fitted = false; this.clamp(); this.dirty(); }
      P.set(e.pointerId, p);
    });
    const up = e => { const had = P.delete(e.pointerId); if (e.type === 'pointercancel') return; if (!this.host.classList.contains('active')) { this.activate(); if (!had) return; } if (had && moved < 6) { const p = at(e), t = performance.now(); if (this.tool === 'measure') return this.tapMeasure(p); if (t - last < 300) this.zoom(2, ...p); else this.tap(p); last = t; } };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', () => { this.oncursor?.(null); if (this.hoverBlock) { this.hoverBlock = null; this.dirty(); } });
    el.addEventListener('wheel', e => { if (!this.host.classList.contains('active') && !e.ctrlKey) return; e.preventDefault(); this.zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : e.ctrlKey ? 0.01 : 0.0016)), ...at(e)); }, { passive: false });
    el.addEventListener('keydown', e => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (k) { this.view.x += k[0] * 80 / this.view.s; this.view.y += k[1] * 80 / this.view.s; this.clamp(); this.fitted = false; this.dirty(); } else if (e.key === '+' || e.key === '=') this.zoom(1.4); else if (e.key === '-') this.zoom(1 / 1.4); else if (e.key === '0') this.fit(); else if (e.key === 'Escape') { this.select(0); return; } else return; e.preventDefault(); });
    document.addEventListener('pointerdown', e => { if (!this.host.closest('.viewer, .stage')?.contains(e.target)) this.activate(false); });
  }
  activate(on = true) { this.host.classList.toggle('active', on); this.onactive?.(on); }
  tapMeasure(p) { const w = this.toWorld(...p); if (!this.measure || this.measure.b) this.measure = { a: w, b: null, c: w }; else this.measure.b = w; this.dirty(); }
  tap(p) {
    if (!this.chip) return; const [wx, wy] = this.toWorld(...p), [ux, uy] = px2um(wx, wy), gx = ux * 10, gy = uy * 10, vis = k => this.layers[k]?.on && this.layers[k].op > 0.02; let node = 0, layer = null, tr = 0;
    const t = pick(this.chip.geo.chan, gx, gy); if (t > 0) tr = t;
    const any = LAYERS.some(l => vis(l.id)); let who = null; if (this.who.on && this.whoData) { const w = this.whoData, on = c => c >= 0 && this.who.mask >> c & 1, f = tr ? -1 : pick(w.geo, gx, gy); if (tr && on(w.t[tr - 1])) who = [w.t[tr - 1], 3]; else if (f >= 0 && on(f & 15)) who = [f & 15, f >> 4]; }
    for (const k of ['metal', 'poly', 'diff']) if (vis(k) || !any) { const n = pick(this.chip.geo[k], gx, gy); if (n > 0) { node = n; layer = k; break; } }
    const b = this.floor.on ? this.blockAt(wx, wy) : null; this.select(node); this.onpick?.({ node, layer, tr, who, block: b, x: wx, y: wy });
  }
  select(n) { this.sel = n; this.dirty(); if (!n) this.onpick?.(null); }
  blockAt(x, y) { if (!this.chip) return null; for (const b of this.chip.blocks) for (const P of b.parts) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, d] = P[i], [e, f] = P[j]; if ((d > y) !== (f > y) && x < (e - a) * (y - d) / (f - d) + a) c = !c; } if (c) return b; } return null; }
  states(v, heat) { const d = this.stData; for (let i = 0; i < v.length; i++) { d[2 * i] = v[i] ? 255 : 0; d[2 * i + 1] = heat ? heat[i] : 0; } this.stDirty = true; this.dirty(); }
  tile(src, l, x, y) {
    const k = `${src}/${l}/${x}_${y}`; let t = this.tiles.get(k); if (t) { t.used = this.frame; return t.ok ? t : null; }
    if (this.loading > 24 && l < 5) return null; this.loading = (this.loading || 0) + 1; t = { used: this.frame }; this.tiles.set(k, t);
    fetch(`tiles/${k}.webp`).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => createImageBitmap(b)).then(im => {
      const gl = this.gl; t.tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      t.w = im.width; t.h = im.height; t.ok = true; im.close?.(); this.dirty();
    }).catch(() => { setTimeout(() => this.tiles.delete(k), 4000); }).finally(() => { this.loading--; this.dirty(); });
    if (this.tiles.size > 420) for (const [q, z] of [...this.tiles].sort((a, b) => a[1].used - b[1].used).slice(0, 80)) if (z.ok && z.used < this.frame - 2) { this.gl.deleteTexture(z.tex); this.tiles.delete(q); }
    return null;
  }
  drawBase(src, op, v4) {
    if (!src || src === 'none' || op <= 0) return; const gl = this.gl, { p, u, a } = this.pt; gl.useProgram(p); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(a('q')); gl.vertexAttribPointer(a('q'), 2, gl.FLOAT, false, 0, 0);
    gl.uniform4f(u.v, ...v4); gl.uniform1f(u.a, op); gl.uniform1f(u.sat, this.who.on ? .12 : this.sat); gl.uniform1i(u.t, 0); gl.activeTexture(gl.TEXTURE0);
    const first = BASES[src], want = Math.min(5, Math.max(first, Math.floor(-Math.log2(this.view.s * this.dpr) + 0.35))), [x0, y0] = this.toWorld(0, 0), [x1, y1] = this.toWorld(this.W, this.H);
    // blending a half-transparent photo must not add up levels, so with op<1 only the finest complete level is drawn
    const levels = []; for (let l = 5; l >= want; l--) { const S = TILE * 2 ** l, L = []; let full = true; for (let ty = Math.max(0, Math.floor(y0 / S)); ty <= Math.min(Math.ceil(IMG.h / S) - 1, Math.floor(y1 / S)); ty++) for (let tx = Math.max(0, Math.floor(x0 / S)); tx <= Math.min(Math.ceil(IMG.w / S) - 1, Math.floor(x1 / S)); tx++) { if (l !== 5 && l !== want && l !== want + 1) { const c = this.tiles.get(`${src}/${l}/${tx}_${ty}`); if (c?.ok) L.push([c, tx, ty]); else full = false; continue; } const t = this.tile(src, l, tx, ty); if (t) L.push([t, tx, ty]); else full = false; } levels.push({ l, S, L, full }); }
    let from = 0; levels.forEach((q, i) => { if (q.full) from = i; }); if (op < 1) levels.splice(0, from), levels.length = Math.min(levels.length, 1); else levels.splice(0, from);
    for (const { l, L, S } of levels) for (const [t, tx, ty] of L) { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.uniform4f(u.r, tx * S, ty * S, t.w * 2 ** l, t.h * 2 ** l); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  }
  draw() {
    if (this.dead || !this.W || this.visible === false) return; this.frame = (this.frame || 0) + 1; const gl = this.gl, { x, y, s } = this.view; gl.viewport(0, 0, this.cv.width, this.cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const v4 = [x, y, 2 * s / this.W, -2 * s / this.H]; this.drawBase(this.base, this.baseOp, v4);
    if (this.buf) {
      const { p, u } = this.pg; gl.useProgram(p); gl.uniform4f(u.v, ...v4); gl.uniform1i(u.st, 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.st);
      if (this.stDirty) { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 64, gl.RG_INTEGER, gl.UNSIGNED_BYTE, this.stData); this.stDirty = false; }
      gl.uniform1ui(u.sel, this.sel); gl.uniform1i(u.hasSel, this.sel ? 1 : 0); gl.uniform1i(u.live, this.live ? 1 : 0);
      for (const L of LAYERS) { const q = this.layers[L.id]; if (!q.on || q.op <= 0) continue; const b = this.buf[L.id]; gl.uniform3f(u.c, ...L.c); gl.uniform1f(u.a, q.op); gl.uniform1i(u.hatch, L.hatch || 0); gl.uniform1i(u.chan, L.id === 'chan' ? 1 : 0); gl.uniform1i(u.plain, ['depl', 'buried', 'contact', 'pad', 'marks'].includes(L.id) ? 1 : 0);
        gl.bindVertexArray(b.vao); gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_INT, 0); if (L.id === 'diff' && !this.layers.chan.on) { gl.bindVertexArray(this.buf.chan.vao); gl.drawElements(gl.TRIANGLES, this.buf.chan.n, gl.UNSIGNED_INT, 0); } }
      gl.bindVertexArray(null); this.drawWho(v4);
    }
    this.overlay(); this.onframe?.();
  }
  overlay() {
    const c = this.g2, d = this.dpr, W = this.W, H = this.H; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H); const mono = getComputedStyle(this.host).getPropertyValue('--mono') || 'monospace';
    if (this.floor.on && this.chip) {
      const G = { ctl: '#ffb454', dat: '#5fd3a6', pin: '#6fb1ff', svc: '#c5a3ff' }; c.lineJoin = 'round'; const labels = [];
      for (const b of this.chip.blocks) { const col = G[b.group] || G.svc, hot = b === this.hoverBlock || this.focus?.has(b.id); let big = null, area = 0;
        for (const P of b.parts) { c.beginPath(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; P.forEach(([px, py], i) => { const [q, r] = this.toScreen(px, py); i ? c.lineTo(q, r) : c.moveTo(q, r); x0 = Math.min(x0, q); y0 = Math.min(y0, r); x1 = Math.max(x1, q); y1 = Math.max(y1, r); }); c.closePath(); c.globalAlpha = this.floor.op * (hot ? 0.75 : 0.42); c.fillStyle = col; c.fill(); c.globalAlpha = Math.min(1, this.floor.op + 0.35); c.strokeStyle = hot ? '#fff' : col; c.lineWidth = hot ? 2.5 : 1.2; c.stroke(); if ((x1 - x0) * (y1 - y0) > area) { area = (x1 - x0) * (y1 - y0); big = [x0, y0, x1, y1]; } }
c.globalAlpha = 1; labels.push([b, hot]); }
      const used = []; labels.sort((p, q) => q[1] - p[1] || anchor(q[0]).w - anchor(p[0]).w);
      for (const [b, hot] of labels) {
        const A = anchor(b), w = A.w * this.view.s, hh = A.r * 2 * this.view.s, [cx, cy] = this.toScreen(A.x, A.y); if (cx < 20 || cy < 20 || cx > W - 20 || cy > H - 20 || !hot && (w < 54 || hh < 13)) continue;
        const f = Math.min(15, Math.max(11, w / 9)); c.font = `700 ${f}px B, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; const L = []; for (const q of this.blockName(b).split(' ')) { if (L.length && c.measureText(L.at(-1) + ' ' + q).width < Math.max(w - 8, hot ? 150 : 0)) L[L.length - 1] += ' ' + q; else L.push(q); }
        const lw = Math.max(...L.map(q => c.measureText(q).width)), lh = L.length * f * 1.15; if (!hot && (lw > w * 1.25 || lh > Math.max(hh * 2.2, 20))) continue; const R = [cx - lw / 2, cy - lh / 2, cx + lw / 2, cy + lh / 2]; if (used.some(u => R[0] < u[2] && R[2] > u[0] && R[1] < u[3] && R[3] > u[1])) continue; used.push(R);
        L.forEach((q, i) => { const yy = cy + (i - (L.length - 1) / 2) * f * 1.15; c.lineWidth = 4; c.strokeStyle = 'rgba(10,12,30,.8)'; c.strokeText(q, cx, yy); c.fillStyle = '#fff'; c.fillText(q, cx, yy); });
      }
    }
    if (this.mark) { const [x, y] = this.toScreen(this.mark.x, this.mark.y), r = Math.max(14, this.mark.r * this.view.s); c.strokeStyle = '#ffe36b'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); }
    if (this.measure) { const a = this.toScreen(...this.measure.a), w = this.measure.b || this.measure.c, b = this.toScreen(...w), dx = (w[0] - this.measure.a[0]) * PX, dy = (w[1] - this.measure.a[1]) * PX; c.strokeStyle = 'rgba(10,12,30,.85)'; c.lineWidth = 5; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); c.strokeStyle = '#ffe36b'; c.lineWidth = 2; c.stroke(); for (const p of [a, b]) { c.fillStyle = '#ffe36b'; c.beginPath(); c.arc(...p, 4, 0, 7); c.fill(); } this.tag(`${Math.hypot(dx, dy).toFixed(1)} µm`, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 16, mono); }
    if (this.rulers) this.drawRulers(c, W, H, mono);
  }
  tag(s, x, y, f) { const c = this.g2; c.font = `600 13px ${f}`; c.textAlign = 'center'; c.textBaseline = 'middle'; const w = c.measureText(s).width + 14; c.fillStyle = 'rgba(14,16,38,.92)'; c.beginPath(); c.roundRect(x - w / 2, y - 12, w, 24, 6); c.fill(); c.fillStyle = '#ffe36b'; c.fillText(s, x, y); }
  drawRulers(c, W, H, mono) {
    const R = 26, S = this.view.s / PX, raw = 78 / S, e = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(k => k * e).find(k => k >= raw), dec = step < 1 ? 1 : 0; c.fillStyle = 'rgba(14,16,38,.86)'; c.fillRect(0, 0, W, R); c.fillRect(0, R, R, H - R); c.strokeStyle = 'rgba(200,206,240,.65)'; c.fillStyle = '#d9ddf6'; c.lineWidth = 1; c.font = `11px ${mono}`; c.beginPath();
    const [ux0, uy0] = px2um(...this.toWorld(0, 0)), [ux1, uy1] = px2um(...this.toWorld(W, H)); c.textBaseline = 'middle';
    for (let k = Math.ceil(ux0 / step * 5); k <= ux1 / step * 5; k++) { const u = k * step / 5, x = Math.round(this.toScreen(um2px(u, 0)[0], 0)[0]) + .5; if (x < R) continue; const big = k % 5 === 0; c.moveTo(x, R); c.lineTo(x, R - (big ? 9 : 4)); if (big) { c.textAlign = 'center'; if (x > R + 18 && x < W - 30) c.fillText((u).toFixed(dec), x, 9); } }
    for (let k = Math.ceil(uy1 / step * 5); k <= uy0 / step * 5; k++) { const u = k * step / 5, y = Math.round(this.toScreen(0, um2px(0, u)[1])[1]) + .5; if (y < R) continue; const big = k % 5 === 0; c.moveTo(R, y); c.lineTo(R - (big ? 9 : 4), y); if (big && y > R + 18 && y < H - 18) { c.save(); c.translate(9, y); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.fillText((u).toFixed(dec), 0, 0); c.restore(); } }
    c.stroke(); c.fillStyle = '#0e1026'; c.fillRect(0, 0, R, R); c.fillStyle = '#ffe36b'; c.textAlign = 'center'; c.fillText('µm', R / 2, R / 2);
    const bl = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].findLast(k => k * S <= 150) || 1, w = bl * S, x = W - 18 - w, y = H - 20; c.lineWidth = 5; c.strokeStyle = 'rgba(14,16,38,.85)'; const bar = () => { c.beginPath(); c.moveTo(x, y - 6); c.lineTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y - 6); c.stroke(); }; bar(); c.lineWidth = 2; c.strokeStyle = '#ffe36b'; bar(); const t = bl >= 1000 ? bl / 1000 + ' mm' : bl + ' µm'; c.font = `600 12px ${mono}`; c.lineWidth = 4; c.strokeStyle = 'rgba(14,16,38,.85)'; c.strokeText(t, x + w / 2, y - 14); c.fillStyle = '#ffe36b'; c.fillText(t, x + w / 2, y - 14);
  }
}
