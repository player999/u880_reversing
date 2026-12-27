// One simulated chip for the whole page: the worker computes, everyone interested subscribes to its frames.
import { loadChip } from './chip.js';
const hex = s => s.trim().split(/\s+/).map(x => parseInt(x, 16));
export const PROGRAMS = {
  hello: hex('31 00 80 21 10 00 7e b7 28 05 d3 01 23 18 f7 76 48 45 4c 4c 4f 2c 20 31 39 38 34 21 0a 00 '),
  fib: hex('31 00 80 11 00 00 21 01 00 06 14 c5 d5 e5 eb cd 1c 00 e1 d1 eb 19 eb c1 eb 10 f0 76 0e 00 11 e8 03 cd 3a 00 11 64 00 cd 3a 00 11 0a 00 cd 3a 00 7d c6 30 d3 01 3e 20 d3 01 c9 3e 2f 3c b7 ed 52 30 fa 19 fe 30 20 03 cb 41 c8 0e 01 d3 01 c9 '),
  primes: hex('31 00 80 0e 02 06 02 78 b9 28 09 79 90 28 1e 30 fb 04 18 f3 79 16 2f 14 d6 0a 30 fb c6 3a 5f 7a fe 30 28 02 d3 01 7b d3 01 3e 20 d3 01 0c 79 fe 20 38 d2 76 ') };
class Ctl extends EventTarget {
  running = false; rate = 60; program = 'hello'; out = ''; trace = []; half = 0; frame = null; tok = 0;
  async start() {
    return this.boot ??= loadChip().then(c => new Promise((ok, no) => {
      this.chip = c; this.w = new Worker(new URL('./simworker.js', import.meta.url), { type: 'module' }); this.w.onerror = no;
      this.w.onmessage = ({ data: m }) => { if (m.k === 'ready') return ok(this); this.frame = m; this.half = m.half; if (m.tok === this.tok) this.running = m.run; this.out += String.fromCharCode(...m.out.map(x => x & 127)); for (let i = 0; i < m.trace.length; i += 4) this.trace.push([m.trace[i], m.trace[i + 1] | m.trace[i + 2] << 8, m.trace[i + 3]]); if (this.trace.length > 400) this.trace.splice(0, this.trace.length - 400); this.dispatchEvent(new Event('frame')); };
      this.w.postMessage({ k: 'init', chip: { nodes: c.nodes, t: c.t, cap: c.cap }, prog: PROGRAMS[this.program] });
    }));
  }
  async load(p) { this.program = p; this.out = ''; this.trace = []; await this.start(); this.w.postMessage({ k: 'prog', prog: Array.isArray(p) ? p : PROGRAMS[p] }); }
  async run(on, rate) { const id = ++this.tok; await this.start(); if (id !== this.tok) return; if (rate) this.rate = rate; if (on && this.frame && !this.frame.r.ht) await this.load(this.program); if (id !== this.tok) return; this.running = on; this.w.postMessage({ k: 'run', on, rate: this.rate, tok: id }); this.dispatchEvent(new Event('state')); }
  async step(n = 1) { const id = ++this.tok; await this.start(); this.running = false; this.w.postMessage({ k: 'step', n, tok: id }); this.dispatchEvent(new Event('state')); }
  sig(name) { const s = this.chip?.sig[name]; if (!s || !this.frame) return 0; const inv = s[0] === '~'; return this.frame.v[this.chip.name.get(inv ? s.slice(1) : s)] ^ (inv ? 1 : 0); }
  bits(p, n) { let x = 0; for (let i = 0; i < n; i++) x |= this.sig(p + i) << i; return x; }
}
export const sim = new Ctl();
