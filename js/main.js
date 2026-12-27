import { $, $$, h, T, setLang, onLang, LANGS } from './ui.js';
const W = { five: 'story', process: 'story', nn: 'photo', unet: 'photo', acc: 'photo', prov: 'photo', hidden: 'photo', lab: 'photo', quiz: 'photo', drc: 'photo', m4: 'netlist', gate: 'netlist', bits: 'netlist', orders: 'netlist', ratio: 'netlist', levels: 'netlist', eq: 'rtl', funnel: 'rtl', verify: 'rtl', blocks: 'rtl', before: 'rtl' };
let q = new URL(location).searchParams.get('lang'); try { q ??= localStorage.getItem('lang'); } catch { }
await setLang(LANGS.includes(q) ? q : 'en', false); $$('.lang button').forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));
// light / dark
const root = document.documentElement; try { const t = localStorage.getItem('theme'); if (t) root.dataset.theme = t; } catch { }
$('#theme').addEventListener('click', () => { const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches; const set = () => { root.dataset.theme = dark ? 'light' : 'dark'; try { localStorage.setItem('theme', root.dataset.theme); } catch { } }; document.startViewTransition ? document.startViewTransition(set) : set(); });
// widgets load when they come near the screen
const fail = (e, err) => { console.error(e.dataset.w, err); $('.mount', e)?.replaceChildren(h('p', { class: 'cap' }, T('err'))); };
const near = new IntersectionObserver(es => es.forEach(async e => { if (!e.isIntersecting) return; near.unobserve(e.target); const n = e.target.dataset.w; try { (await import(`./w-${W[n]}.js`))[n]($('.mount', e.target)); } catch (x) { fail(e.target, x); } }), { rootMargin: '900px 0px' });
$$('[data-w]').forEach(e => near.observe(e));
import('./explorer.js').then(m => { m.hero($('#heroDie')); const o = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { o.disconnect(); m.explorer($('#viewer')); } }, { rootMargin: '1200px 0px' }); o.observe($('#viewer')); }).catch(e => console.error(e));
document.addEventListener('click', e => { const b = e.target.closest('[data-goto]'); if (b) import('./explorer.js').then(m => m.goto(...b.dataset.goto.split(',').map(Number))); });
// section highlighted in the menu
const links = $$('.toc a'), spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.toggleAttribute('aria-current', a.hash === '#' + e.target.id)); }), { rootMargin: '-30% 0px -65% 0px' }); $$('main > section[id]').forEach(s => spy.observe(s));
// files and tools
const F = [['f.gds', 'files/u880_masks_v5.gds', 'GDSII', '2.4 MB'], ['f.lyp', 'files/u880_masks_v5.lyp', 'KLayout', '5 KB'], ['f.floor', 'files/u880_floorplan.pdf', 'PDF', '64 KB'], ['f.cdl', 'files/u880.cdl', 'CDL', '0.6 MB'], ['f.sp', 'files/u880_with_capacitances.sp', 'SPICE', '0.6 MB'], ['f.csv', 'files/u880_transistors.csv', 'CSV', '0.4 MB'], ['f.gates', 'files/u880_gates.v', 'Verilog', '0.9 MB'], ['f.rtl', 'files/u880_rtl_die_layout.zip', 'ZIP', ''], ['f.ver', 'files/u880_verilog_modules.zip', 'ZIP', ''], ['f.drc', 'files/nmos_rules.drc', 'KLayout DRC', '5 KB'], ['f.nn', 'files/u880_layer_network.zip', 'ZIP', '']];
const TL = ['KLayout', 'ngspice', 'Icarus Verilog', 'Verilator', 'Yosys', 'Bitwuzla', 'PyTorch', 'OpenCV', 'Python + C++'];
const size = {}; onLang(() => { $('#fileList').replaceChildren(...F.map(([k, u, t, s]) => h('li', {}, h('a', { href: u, download: true }, h('b', {}, T(k + '.h')), h('span', {}, T(k)), h('small', {}, t + (size[u] || s ? ' · ' + (size[u] || s) : '')))))); $('#toolList').replaceChildren(...TL.map((n, i) => h('li', {}, h('b', {}, n), h('span', {}, T('t.' + i))))); });
fetch('files/sizes.json').then(r => r.json()).then(z => { Object.assign(size, z); $$('#fileList small').forEach((e, i) => e.textContent = F[i][2] + ' · ' + size[F[i][1]]); }).catch(() => { });
if (!CSS.supports('animation-timeline: view()')) { const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))), { threshold: .08 }); $$('.widget,.facts,.cards li').forEach(e => { e.classList.add('rv'); io.observe(e); }); }
