// Small helpers shared by every widget, and the language switch.
export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function h(tag, a = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(a || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (k === 'style' && typeof v === 'object') for (const [p, q] of Object.entries(v)) p.startsWith('--') ? e.style.setProperty(p, q) : e.style[p] = q; else e.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c); return e; }
export const LANGS = ['en', 'de', 'pl', 'uk'];
const base = {}; let dict = {}, dyn = {}; export let lang = 'en';
export const T = k => dict[k] ?? dyn[k] ?? base[k] ?? k;
export const num = (x, d = 0) => new Intl.NumberFormat({ en: 'en-GB', de: 'de-DE', pl: 'pl-PL', uk: 'uk-UA' }[lang], { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: Math.abs(x) >= 10000 ? true : 'min2' }).format(x);
const redraw = []; export const onLang = f => { redraw.push(f); f(); };
export async function setLang(l, push = true) {
  if (!LANGS.includes(l)) l = 'en'; if (!Object.keys(dyn).length) { dyn = (await import('./i18n/en.js')).default; $$('[data-t]').forEach(e => base[e.dataset.t] = e.innerHTML); }
  const d = l === 'en' ? {} : (await import(`./i18n/${l}.js`)).default;
  const apply = () => { lang = l; dict = d; document.documentElement.lang = l; $$('[data-t]').forEach(e => { const s = d[e.dataset.t] ?? base[e.dataset.t]; if (e.innerHTML !== s) e.innerHTML = s; }); document.title = T('title'); $$('.lang button').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === l)); redraw.forEach(f => f()); };
  if (push && document.startViewTransition && !matchMedia('(prefers-reduced-motion:reduce)').matches) await document.startViewTransition(apply).updateCallbackDone; else apply();
  if (push) { try { localStorage.setItem('lang', l); } catch { } const u = new URL(location); l === 'en' ? u.searchParams.delete('lang') : u.searchParams.set('lang', l); history.replaceState(null, '', u); }
}
export const missing = () => Object.keys({ ...base, ...dyn }).filter(k => !(k in dict));
// segmented control: options [[value,label key or text]]
export function seg(opts, val, cb, label) { const g = h('div', { class: 'seg', role: 'group', 'aria-label': label }); opts.forEach(([v, t]) => g.append(h('button', { type: 'button', 'aria-pressed': String(v === val), onclick: () => { $$('button', g).forEach((b, i) => b.setAttribute('aria-pressed', String(opts[i][0] === v))); cb(v); } }, T(t)))); return g; }
export const slider = (min, max, step, val, cb, label) => h('input', { type: 'range', min, max, step, value: val, 'aria-label': label, oninput: e => cb(+e.target.value) });
export const MC = { met: ['#5a9bff', .3], diff: ['#23b26d', .6], poly: ['#ef4646', .55], bur: ['#f2ab1f', .75], cont: ['#101230', .92] };
export const maskSVG = (v, n, extra = '', op = 1, cls = '') => `<svg class="mask ${cls}" viewBox="0 0 ${n} ${n}" preserveAspectRatio="none" aria-hidden="true"><g opacity="${op}">${['diff', 'bur', 'poly', 'cont', 'met'].map(l => `<path d="${v[l]}" fill="${MC[l][0]}" fill-opacity="${MC[l][1]}" fill-rule="evenodd" stroke="${MC[l][0]}" stroke-width="${n / 260}"/>`).join('')}</g>${extra}</svg>`;
let labP; export const labData = () => labP ??= fetch('data/lab.json').then(r => r.json()).then(a => Object.fromEntries(a.map(d => [d.id, d])));
export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
export function verilog(s) { return esc(s).replace(/(\/\/[^\n]*)|\b(module|endmodule|input|output|inout|wire|reg|assign|always|posedge|negedge|begin|end|if|else|case|casez|endcase|default|localparam|parameter|initial|function|endfunction|integer|for)\b|(\b\d*'[bhd][0-9a-fA-F_xz?]+|\b\d+\b)|(`\w+)/g, (m, c, k, n, d) => c ? `<i class="c">${c}</i>` : k ? `<b>${k}</b>` : n ? `<i class="n">${n}</i>` : `<i class="d">${d}</i>`); }
// colours for canvas drawing: light-dark() has to be resolved by the browser
const probe = h('span', { hidden: true }), shade = new Map; document.body.append(probe);
export function ink(name) { const k = name + (document.documentElement.dataset.theme || '') + matchMedia('(prefers-color-scheme:dark)').matches; if (!shade.has(k)) { probe.style.color = `var(${name})`; shade.set(k, getComputedStyle(probe).color); } return shade.get(k); }
