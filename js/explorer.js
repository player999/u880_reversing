import { $, $$, h, T, onLang, num, seg, slider, ink } from './ui.js';
import { DieViewer, LAYERS } from './viewer.js';
import { sim, PROGRAMS } from './simctl.js';
import { PX, WHO } from './chip.js';
let V, UI; const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches, small = matchMedia('(max-width:800px)').matches;
const css = c => `rgb(${c.map(x => Math.round(x * 255)).join(' ')})`;

export function hero(host) {
  const v = new DieViewer(host, { interactive: false, rulers: false }); if (v.dead) { host.style.background = 'center/cover url(img/die.webp)'; return; }
  const sec = $('#top'), steps = $$('.hero-steps li'); for (const k of ['diff', 'buried', 'poly', 'contact', 'metal']) v.layers[k].on = true; const cl = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a))), ez = x => x * x * (3 - 2 * x); let started = false, stage = -1, at = -1, raf = 0;
  const f = () => { // the picture glides after the scroll position, so one turn of the wheel does not make it jump
    cancelAnimationFrame(raf); const r = sec.getBoundingClientRect(), to = cl(-r.top, 0, r.height - innerHeight); at = at < 0 || reduce || r.bottom < 0 || Math.abs(to - at) < .002 ? to : at + (to - at) * .16; if (at !== to) raf = requestAnimationFrame(f); const p = at, W = v.W || 1, H = v.H || 1, wide = W > H * 1.1;
    const z = ez(cl(p, .02, .62)), s0 = wide ? (H - 80) / 11200 : Math.max(W / 10500, H * .62 / 9900), s1 = Math.max(W, H) / 2300, x0 = 5344, y0 = 5064, x1 = 8150, y1 = 5650; // register file and address latch
    const s = Math.exp(Math.log(s0) + (Math.log(s1) - Math.log(s0)) * z), o = wide ? W * (.21 - .05 * z) / s : 0, up = wide ? -28 / s * (1 - z) : H * .17 / s * (1 - z); v.view = { x: x0 + (x1 - x0) * z - o, y: y0 + (y1 - y0) * z + up, s }; v.fitted = false;
    const m = cl(p, .1, .46), l = cl(p, .54, .68); v.baseOp = 1 - .93 * ez(m); v.sat = 1; ['diff', 'buried', 'poly', 'contact', 'metal'].forEach((k, i) => v.layers[k].op = ez(cl(m, i * .13, i * .13 + .48)) * { diff: .62, buried: .7, poly: .72, contact: .95, metal: .42 }[k]);
    v.live = l > .3; if (v.live && !started && !reduce && r.bottom > 80 && !UI?.ran) { started = true; sim.run(true, 14); } const st = l > .3 ? 2 : m > .3 ? 1 : 0; if (st !== stage) { stage = st; steps.forEach((e, i) => e.classList.toggle('on', i === st)); }
    host.parentElement.style.setProperty('--p', p); v.dirty();
  };
  addEventListener('scroll', f, { passive: true }); addEventListener('resize', f); f(); v.ready.then(f);
  attach(v); let vis = true; new IntersectionObserver(e => { vis = e.at(-1).isIntersecting; if (!vis && started && !UI?.ran) { sim.run(false); started = false; } }).observe(sec);
}
function attach(v) { // live node states with a short glow after every change
  let heat; sim.addEventListener('frame', () => { const f = sim.frame; heat ??= new Uint8Array(f.v.length); for (let i = 0; i < heat.length; i++) heat[i] = Math.max(f.act[i], heat[i] * .72); if (v.visible !== false && v.live) v.states(f.v, heat); }); const cool = () => { if (v.visible !== false && v.live && heat && sim.frame) { let any = 0; for (let i = 0; i < heat.length; i++) any |= heat[i] = heat[i] * .86; if (any) v.states(sim.frame.v, heat); } }; setInterval(cool, 60);
}

export function goto(x, y, w) { $('#die').scrollIntoView({ behavior: 'smooth' }); const go = () => { if (!V) return setTimeout(go, 200); if (V.base === 'none') UI.setBase('t34'); V.mark = { x, y, r: w / 14 }; V.go(x, y, w, 1600); }; setTimeout(go, 400); }
export function showWho() { $('#die').scrollIntoView({ behavior: 'smooth' }); const go = () => { if (!V) return setTimeout(go, 200); V.mark = null; Object.values(V.layers).forEach(l => l.on = false); V.floor.on = false; UI.who(); V.fit(); }; setTimeout(go, 300); }
export function focusBlocks(ids) { $('#die').scrollIntoView({ behavior: 'smooth' }); const go = () => { if (!V) return setTimeout(go, 200); V.focus = new Set(ids); UI.floor(true); const P = V.chip.blocks.filter(b => ids.includes(b.id)).flatMap(b => b.parts.flat()), X = P.map(p => p[0]), Y = P.map(p => p[1]), a = Math.min(...X), b = Math.max(...X), c = Math.min(...Y), d = Math.max(...Y); V.go((a + b) / 2, (c + d) / 2, Math.max(b - a, (d - c) * 1.4) * 1.5, 1600); }; setTimeout(go, 500); }
export function highlight(name, x, y, w) { goto(x, y, w); const f = () => V?.chip ? (['metal', 'poly', 'diff'].forEach(k => UI.layer(k, true)), V.select(V.chip.name.get(name)), UI.info({ node: V.chip.name.get(name), layer: 'metal' })) : setTimeout(f, 300); setTimeout(f, 700); }

const PLACES = [['p.all', 0], ['p.mark', 9890, 9560, 900], ['p.reg', 8200, 5600, 2700], ['p.pla', 3180, 4400, 1500], ['p.alu', 8330, 2700, 2700], ['p.ir', 3270, 1700, 1100], ['p.pad', 1980, 820, 900], ['p.bias', 10090, 4800, 1300]];
export function explorer(root) {
  if (V) return; const host = $('.v-host', root); V = new DieViewer(host, {}); if (V.dead) { root.append(h('p', { class: 'cap' }, T('nogl'))); return; } attach(V); V.sat = 1;
  for (const [k, on, op] of [['diff', 0, .6], ['depl', 0, .6], ['buried', 0, .75], ['poly', 0, .6], ['chan', 0, .85], ['contact', 0, .95], ['metal', 0, .4], ['pad', 0, .5]]) V.layers[k] = { on: !!on, op };
  const panel = h('div', { class: 'v-panel', id: 'vpanel' }), tb = h('div', { class: 'v-tools' }), info = h('div', { class: 'v-info', role: 'status', 'aria-live': 'polite' }), hint = h('div', { class: 'v-hint' }), pos = h('div', { class: 'v-pos' }), leg = h('details', { class: 'v-leg', open: true }), con = h('div', { class: 'v-run' }); root.append(panel, con); host.append(tb, info, leg, hint, pos);
  let floorIn, baseSeg, pick = null; const chk = {};
  V.blockName = b => T('b.' + b.id) === 'b.' + b.id ? b.id.replace('DRV_', '') : T('b.' + b.id);
  UI = {
    who() { V.who.on = true; V.who.mask = 0x3ff; if (V.base === 'none') V.base = 't34'; V.baseOp = Math.min(V.baseOp, .45); draw(); },
    setBase(b) { V.base = b; V.dirty(); draw(); }, floor(on) { V.floor.on = on; if (floorIn) floorIn.checked = on; V.dirty(); }, layer(k, on) { V.layers[k].on = on; if (chk[k]) chk[k].checked = on; V.dirty(); },
    info(p) { pick = p; showInfo(); } };
  V.oncursor = p => { pos.textContent = p ? `x ${p[0].toFixed(1)}  y ${p[1].toFixed(1)} µm` : ''; }; V.onpick = p => UI.info(p); V.onactive = on => { hint.hidden = on; };
  V.onwho = bad => { V.whoBad = bad; legend(); };
  function legend() { // colours of the "who decided" layer; a row switches its category off and on
    leg.hidden = !V.who.on; if (leg.hidden) return; const n = V.whoData?.n;
    leg.replaceChildren(h('summary', {}, T('l.who')), V.whoBad ? h('p', {}, T('w.bad')) : '', h('p', {}, T('w.n')), h('ul', {}, ...WHO.map(([k, c], i) => h('li', {}, h('button', { type: 'button', 'aria-pressed': String(!!(V.who.mask >> i & 1)), onclick: e => { V.who.mask ^= 1 << i; e.currentTarget.setAttribute('aria-pressed', String(!!(V.who.mask >> i & 1))); V.dirty(); } }, h('i', { style: { '--c': c } }), h('span', {}, T('pv.' + k)), h('b', {}, i === 9 ? '' : n ? num(n[i]) : '…'))))),
      h('p', { class: 'k' }, h('i', { style: { '--c': '#cfd6f5' } }), T('w.add'), h('i', { class: 'x', style: { '--c': '#cfd6f5' } }), T('w.rem')), h('p', {}, T('w.tip')));
  }
  const ALL = LAYERS.map(l => l.id);
  function draw() {
    const row = (id, label, c, st, cls = '') => { const cb = h('input', { type: 'checkbox', onchange: e => { st.on = e.target.checked; if (id === 'floor') V.focus = null; if (id === 'who') { V.whoFail = V.whoBad = false; legend(); } V.dirty(); } }); cb.checked = st.on; id === 'floor' ? floorIn = cb : chk[id] = cb; return h('div', { class: 'lay ' + cls }, h('label', {}, cb, h('i', { style: { '--c': c } }), h('span', {}, h('b', {}, label), h('small', {}, T('l.' + id + '.s')))), slider(0, 1, .02, st.op, x => { st.op = x; if (!st.on && x > 0) { st.on = true; cb.checked = true; if (id === 'who') legend(); } V.dirty(); }, T('opacity') + ': ' + label)); };
    panel.replaceChildren(
      h('div', { class: 'grp' }, h('h4', {}, T('v.presets')), h('div', { class: 'chips' }, ...[['v.photo', () => { ALL.forEach(k => V.layers[k].on = false); V.baseOp = 1; V.floor.on = V.who.on = false; if (V.base === 'none') V.base = 't34'; }], ['v.masks', () => { ALL.forEach(k => V.layers[k].on = k !== 'chan'); V.base = 'none'; V.floor.on = V.who.on = false; }], ['v.both', () => { ALL.forEach(k => V.layers[k].on = ['diff', 'poly', 'metal', 'contact', 'buried'].includes(k)); if (V.base === 'none') V.base = 't34'; V.baseOp = .85; V.floor.on = V.who.on = false; }], ['v.floor', () => { V.floor.on = true; V.who.on = false; V.focus = null; }], ['l.who', () => { V.floor.on = false; ALL.forEach(k => V.layers[k].on = false); UI.who(); }]].map(([k, f]) => h('button', { class: 'chip', type: 'button', onclick: () => { f(); draw(); V.dirty(); } }, T(k))))),
      h('div', { class: 'grp' }, h('h4', {}, T('v.base')), seg([['t34', 'v.t34'], ['kr', 'v.kr'], ['z80a', 'v.z80a'], ['none', 'v.none']], V.base, b => { V.base = b; draw(); V.dirty(); }, T('v.base')), h('p', { class: 'mini' }, T('v.' + V.base + '.s')), h('div', { class: 'lay' }, h('span', {}, T('opacity')), slider(0, 1, .02, V.baseOp, x => { V.baseOp = x; V.dirty(); }, T('opacity')))),
      h('div', { class: 'grp' }, h('h4', {}, T('v.layers')), row('floor', T('l.floor'), 'linear-gradient(90deg,#ffb454,#5fd3a6,#6fb1ff)', V.floor), row('who', T('l.who'), 'conic-gradient(#8fa6cf 0 40%,#b07cff 0 55%,#ff9a2e 0 70%,#1fd0c4 0 85%,#ff4040 0)', V.who), ...[...LAYERS].reverse().map(l => row(l.id, T('l.' + l.id), css(l.c), V.layers[l.id]))),
      h('div', { class: 'grp' }, h('h4', {}, T('v.places')), h('div', { class: 'chips' }, ...PLACES.map(([k, x, y, w]) => h('button', { class: 'chip', type: 'button', onclick: () => { V.mark = null; x ? V.go(x, y, w) : (V.fit()); } }, T(k))))));
    const B = (s, label, f, on) => h('button', { type: 'button', title: label, 'aria-label': label, 'aria-pressed': on === undefined ? null : String(on), onclick: f, html: `<svg viewBox="0 0 24 24" aria-hidden="true">${s}</svg>` });
    tb.replaceChildren(B('<path d="M12 5v14M5 12h14"/>', T('z.in'), () => V.zoom(1.6)), B('<path d="M5 12h14"/>', T('z.out'), () => V.zoom(1 / 1.6)), B('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', T('z.fit'), () => { V.mark = null; V.fit(); }),
      B('<path d="M3 16 16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2"/>', T('z.measure'), e => { const on = V.tool !== 'measure'; V.tool = on ? 'measure' : null; if (!on) V.measure = null; else V.activate(); e.currentTarget.setAttribute('aria-pressed', on); hint.hidden = !on; hint.textContent = on ? T('z.mhint') : ''; V.dirty(); }, V.tool === 'measure'),
      B(root.classList.contains('full') ? '<path d="M6 6l12 12M18 6 6 18"/>' : '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>', T('z.full'), () => { const on = root.classList.toggle('full'); document.documentElement.classList.toggle('lock', on); V.activate(on); draw(); }),
      small || root.classList.contains('full') ? B('<path d="M4 7h16M4 12h16M4 17h16"/>', T('v.layers'), () => root.classList.toggle('panel')) : '');
    if (!host.classList.contains('active')) hint.textContent = T(matchMedia('(pointer:coarse)').matches ? 'z.hintT' : 'z.hint'); drawRun(); showInfo(); legend(); V.dirty();
  }
  function showInfo() {
    const p = pick, c = V.chip; if (small && p?.tr) leg.open = false; info.hidden = !p || !(p.node || p.block || p.tr || p.who); if (info.hidden) return; const kids = [h('button', { class: 'x', type: 'button', 'aria-label': T('close'), onclick: () => { pick = null; V.select(0); info.hidden = true; } }, '×')];
    if (p.node) { const n = p.node, s = c.sigOf.get(n), raw = c.nodes[n]; kids.push(h('b', {}, s ? s.replace('~', '¬') : raw.startsWith('PIN_') ? raw.slice(4) : raw === 'GND' || raw === 'VCC' ? raw : T('i.node')), h('p', {}, (s || raw.startsWith('PIN_') || n < 3 ? '' : raw + ' · ') + T('i.conn').replace('{a}', num(c.gates[n])).replace('{b}', num(c.drains[n])))); }
    if (p.tr) { const t = c.t, i = p.tr - 1; kids.push(h('p', {}, h('strong', {}, T(t.ty[i] === 'E' ? 'i.sw' : 'i.load')), ` W ${num(t.w[i], 1)} µm, L ${num(t.l[i], 1)} µm, W/L ${num(t.wl[i], 1)}`)); }
    if (p.who) kids.push(h('p', { class: 'who' }, h('i', { style: { '--c': WHO[p.who[0]][1] } }), T('l.who') + ': ' + T('pv.' + WHO[p.who[0]][0]) + (p.who[1] === 2 ? ' (' + T('w.rem') + ')' : '')));
    if (p.block) kids.push(h('p', {}, T('i.block') + ' ' + V.blockName(p.block))); info.replaceChildren(...kids);
  }
  // the test board
  let term, wave, led, btn, rateI; const RATES = [2, 14, 60, 400, 100000];
  function drawRun() {
    term = h('output', { class: 'term' }, sim.out || ''); wave = h('canvas', { class: 'wave' }); led = h('div', { class: 'leds' }); btn = h('button', { class: 'btn', type: 'button', onclick: go }, T(sim.running ? 'r.pause' : 'r.run'));
    const p = h('select', { 'aria-label': T('r.prog'), onchange: async e => { await sim.load(e.target.value); lit(); } }, ...Object.keys(PROGRAMS).map(k => h('option', { value: k, selected: k === sim.program }, T('r.' + k))));
    rateI = slider(0, 4, 1, Math.max(0, RATES.indexOf(sim.rate)), i => { sim.rate = RATES[i]; if (sim.running) sim.run(true, RATES[i]); }, T('r.speed'));
    con.replaceChildren(h('div', { class: 'r-ctl' }, btn, h('button', { class: 'btn ghost', type: 'button', onclick: () => { lit(); sim.step(1); } }, T('r.step')), h('label', {}, T('r.prog'), p), h('label', {}, T('r.speed'), rateI)), h('div', { class: 'r-out' }, h('div', {}, h('h4', {}, T('r.pins')), wave), h('div', {}, h('h4', {}, T('r.port')), term, led)), h('p', { class: 'mini' }, T('r.note'))); frame();
  }
  const lit = () => { UI.ran = true; V.live = true; let any = ['metal', 'poly', 'diff'].some(k => V.layers[k].on); if (!any) { ['diff', 'poly', 'metal', 'buried', 'contact'].forEach(k => V.layers[k].on = true); V.layers.metal.op = .55; } if (V.baseOp > .15) { V.baseOp = .12; any = false; } if (!any) draw(); };
  const go = () => { const on = !sim.running; if (on) lit(); sim.run(on, RATES[+rateI.value]); };
  sim.addEventListener('state', () => { if (btn) btn.textContent = T(sim.running ? 'r.pause' : 'r.run'); });
  let lastRun; function frame() {
    if (!sim.frame || V.visible === false) return; if (term && term.textContent !== sim.out) term.textContent = sim.out; if (lastRun !== sim.running) { lastRun = sim.running; btn.textContent = T(sim.running ? 'r.pause' : 'r.run'); }
    const r = sim.frame.r, t = [1, 2, 3, 4, 5].find(i => sim.sig('T' + i)), m = [1, 2, 3, 4, 5].find(i => sim.sig('M' + i)); led.textContent = `${r.ht ? '' : 'HALT  '}${t ? 'T' + t : 'T–'}  ${m ? 'M' + m : 'M–'}  A ${r.a.toString(16).padStart(4, '0')}  D ${r.d.toString(16).padStart(2, '0')}  ${num(sim.half)} ½ PHI`; drawWave(wave, sim.trace);
  }
  let rq; sim.addEventListener('frame', () => { rq ??= requestAnimationFrame(() => { rq = null; frame(); }); });
  onLang(draw); if (root.dataset.ready !== '1') root.dataset.ready = 1; window.__v = V; window.__sim = sim;
}
export function drawWave(cv, tr) {
  const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio); if (!W) return; if (cv.width !== W * d) { cv.width = W * d; cv.height = H * d; } const c = cv.getContext('2d'), st = getComputedStyle(cv), n = Math.floor((W - 62) / 8), t = tr.slice(-n), rows = [['PHI', 7], ['M1', 0], ['MREQ', 1], ['RD', 3], ['WR', 4], ['IORQ', 2]], rh = H / 7; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H); c.font = '11px ' + st.fontFamily; c.textBaseline = 'middle'; c.lineWidth = 1.6;
  rows.forEach(([name, b], i) => { const y0 = i * rh + rh * .22, y1 = i * rh + rh * .8; c.fillStyle = st.color; c.fillText(name, 0, (y0 + y1) / 2); c.strokeStyle = ink(b === 7 ? '--muted' : '--sig'); c.beginPath(); t.forEach((q, j) => { const v = q[0] >> b & 1, y = v ? y0 : y1, x = 62 + j * 8; j ? c.lineTo(x, y) : c.moveTo(x, y); c.lineTo(x + 8, y); }); c.stroke(); });
  const y = 6 * rh + rh / 2; c.fillStyle = st.color; c.fillText('A', 0, y); c.strokeStyle = ink('--sig2'); let s = 0; for (let j = 1; j <= t.length; j++) if (j === t.length || t[j][1] !== t[s][1]) { const x0 = 62 + s * 8, x1 = 62 + j * 8; c.strokeRect(x0 + 1.5, y - rh * .33, x1 - x0 - 3, rh * .66); if (x1 - x0 > 34) { c.fillStyle = st.color; c.fillText(t[s][1].toString(16).padStart(4, '0'), x0 + 5, y); } s = j; }
}
