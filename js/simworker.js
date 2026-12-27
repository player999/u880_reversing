import { Board } from './sim.js';
let b, chip, run = false, rate = 40, prog = [], due = 0, last = 0, budget, sent = 0, trace = [];
const boot = () => { b = new Board(chip); b.mem.set(prog); b.reset(); sent = 0; trace = []; b.sim.act.fill(0); };
const step = () => { const r = b.step(); trace.push(r.m1 | r.mq << 1 | r.iq << 2 | r.rd << 3 | r.wr << 4 | r.rf << 5 | r.ht << 6 | r.ph << 7, r.a & 255, r.a >> 8, r.d); return r; };
const post = r => { const s = b.sim, v = s.v.slice(), act = s.act.slice(); s.act.fill(0); const t = Uint8Array.from(trace); trace = []; const out = b.out.slice(sent).map(x => x[1]); sent = b.out.length; postMessage({ k: 'frame', v, act, r, half: b.half - 32, out, trace: t, run, tok }, [v.buffer, act.buffer, t.buffer]); };
let lastR, tok = 0, timer;
const loop = () => {
  if (!run) return; const now = performance.now(), dt = Math.min(200, now - last); last = now; due = Math.min(due + dt * rate / 1000, rate); const end = now + 24; let n = 0;
  while (due >= 1 && performance.now() < end) { lastR = step(); due--; n++; if (lastR.ht) idle = 0; else if (++idle > 80) { run = false; break; } }
  if (n) post(lastR); clearTimeout(timer); timer = setTimeout(loop, rate < 30 ? 12 : 4);
};
let idle = 0;
onmessage = ({ data: m }) => {
  if (m.k === 'init') { chip = m.chip; prog = m.prog; boot(); lastR = step(); post(lastR); postMessage({ k: 'ready' }); }
  if (m.k === 'prog') { prog = m.prog; boot(); idle = 0; lastR = step(); post(lastR); }
  if (m.k === 'run') { tok = m.tok; if (m.rate) rate = m.rate; if (m.on !== undefined && m.on !== run) { run = m.on; idle = 0; last = performance.now(); due = 1; clearTimeout(timer); if (run) loop(); } }
  if (m.k === 'step') { tok = m.tok; run = false; clearTimeout(timer); for (let i = 0; i < m.n; i++) lastR = step(); post(lastR); }
};
