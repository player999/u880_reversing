import { h, T, onLang, labData, maskSVG, verilog, seg, $ } from './ui.js';
const S = (s, vb, cls = '') => h('div', { class: 'svgbox ' + cls, html: `<svg viewBox="${vb}" role="img">${s}</svg>` });
// transistor symbols: x,y = centre of the channel
const E = (x, y, g = 26) => `<path d="M${x} ${y - 24}v12h-9v24h9v12M${x - 15} ${y - 12}v24M${x - 15} ${y}h${-g}"/>`;
const D = (x, y) => `<path d="M${x} ${y - 24}v12h-9v24h9v12"/><path d="M${x - 9} ${y - 12}v24" stroke-width="5"/><path d="M${x - 15} ${y - 12}v24M${x - 15} ${y}h-10v24h25"/>`;
export async function five(m) {
  const L = await labData(), d = L.inv; onLang(() => {
    const sch = S(`<g class="wire"><path d="M130 14v14"/>${D(130, 52)}<path d="M130 76v24M70 100h120M130 88h64"/>${E(70, 124)}${E(190, 124)}<path d="M70 148v16h120v-16M130 164v12M118 176h24M123 181h14M127 186h6"/></g><text x="138" y="20">VCC</text><text x="198" y="92">A1 ↑</text><text x="-12" y="152">ab_</text><text x="-12" y="166">float</text><text x="140" y="152">¬AL1</text>`, '-14 0 270 200', 'sch');
    const cards = [['fv.1', h('img', { src: 'lab/inv_t34.webp', alt: T('fv.1a'), loading: 'lazy' })], ['fv.2', h('div', { html: maskSVG(d.v.v5, 2 * d.h) })], ['fv.3', sch], ['fv.4', h('pre', { html: 'drive_A1 =\n  ~(ab_float\n    | ~AL1)' })], ['fv.5', h('pre', { html: verilog('if (rise & access\n    & (t[1] | opcode_in))\n  a_out <= address;\n\na_oe <= run;') })]];
    m.replaceChildren(h('ol', { class: 'strip' }, ...cards.map(([k, e]) => h('li', {}, h('div', { class: 'fig' }, e), h('b', {}, T(k)), h('p', {}, T(k + 's'))))));
  });
}
export function process(m) {
  let step = 7; const ST = ['diff', 'depl', 'buried', 'poly', 'contact', 'metal', 'pad'], C = { diff: '#23b26d', depl: '#9d6bf2', buried: '#f2ab1f', poly: '#ef4646', contact: '#101230', metal: '#5a9bff', pad: '#8e95c9' };
  const draw = () => {
    const on = k => step > ST.indexOf(k), o = (k, s) => `<g class="lyr${on(k) ? ' on' : ''}${ST[step - 1] === k ? ' now' : ''}">${s}</g>`, r = (x, y, w, H, f, e = '') => `<rect x="${x}" y="${y}" width="${w}" height="${H}" fill="${f}" ${e}/>`;
    // plan view
    const plan = `<text class="lb" x="8" y="20">${T('pr.top')}</text>` + r(60, 34, 520, 116, 'var(--field)', 'rx="4"') + o('diff', r(96, 62, 380, 60, C.diff, 'opacity=".75"')) + o('depl', r(336, 50, 84, 84, C.depl, 'opacity=".45"')) + o('buried', r(288, 56, 40, 72, C.buried, 'opacity=".85"')) + o('poly', r(196, 42, 40, 100, C.poly, 'opacity=".85"') + r(296, 46, 112, 88, C.poly, 'opacity=".7"')) + o('contact', r(126, 80, 24, 24, C.contact) + r(436, 80, 24, 24, C.contact)) + o('metal', r(116, 34, 44, 116, C.metal, 'opacity=".6"') + r(426, 34, 154, 116, C.metal, 'opacity=".6"')) + o('pad', `<rect x="500" y="50" width="66" height="84" fill="none" stroke="${C.pad}" stroke-width="5" stroke-dasharray="9 5"/>`);
    // cross-section
    const g = 262, ox = (x, w) => `<path d="M${x} ${g + 10}h${w}v-24h${-w}z" fill="var(--ox)"/>`, np = on('poly');
    const sec = `<text class="lb" x="8" y="182">${T('pr.side')}</text>` + r(60, g, 520, 66, 'var(--si)', 'rx="4"') + `<text class="lb" x="74" y="${g + 52}">p-Si</text>` + o('diff', ox(60, 36) + ox(476, 104)) + o('depl', r(336, g, 72, 7, C.depl)) +
      (np ? `<g class="lyr on">${[[96, 100], [236, 100], [408, 68]].map(([x, w]) => r(x, g, w, 17, C.diff, 'rx="3"')).join('')}</g>` : '') + (step >= 1 ? r(96, g - 4, on('buried') ? 192 : 380, 4, 'var(--ox)') + (on('buried') ? r(330, g - 4, 146, 4, 'var(--ox)') : '') : '') + o('buried', `<path d="M288 ${g - 10}v10h40v-10" fill="none" stroke="${C.buried}" stroke-width="3"/>`) + o('poly', r(196, g - 22, 40, 18, C.poly) + `<path d="M296 ${g}v-22h112v18h-78v4z" fill="${C.poly}"/>`) +
      (step >= 5 ? `<path d="M60 ${g - 14}h36v-16h90v-10h60v10h40v-10h132v10h58v16h104v-34H60z" fill="var(--ox)" opacity=".55"/>` : '') + o('contact', r(126, g - 48, 24, 48, 'var(--panel)') + r(436, g - 48, 24, 48, 'var(--panel)')) + o('metal', `<path d="M112 ${g - 48}h52v-12h-52zM126 ${g - 48}h24v48h-24zM422 ${g - 48}h158v-12H422zM436 ${g - 48}h24v48h-24z" fill="${C.metal}"/>`) + o('pad', `<path d="M60 ${g - 48}h52v-12h52v12h258v-12h78v-12H60z" fill="${C.pad}" opacity=".55"/><path d="M566 ${g - 60}h14v-12h-14z" fill="${C.pad}" opacity=".55"/>`) +
      (step >= 6 ? `<g class="lb"><text x="122" y="${g - 78}">GND</text><text x="206" y="${g - 78}">IN</text><text x="290" y="${g - 78}">OUT</text><text x="426" y="${g - 78}">VCC</text></g>` : '');
    m.querySelector('.svgbox svg').innerHTML = plan + sec; m.querySelector('.p-text').replaceChildren(h('b', {}, `${step}. ${T('l.' + ST[step - 1])}`), h('p', {}, T('pr.' + step)));
    m.querySelectorAll('.p-steps button').forEach((b, i) => { b.setAttribute('aria-pressed', i + 1 === step); b.classList.toggle('done', i < step); });
  };
  onLang(() => { m.replaceChildren(h('div', { class: 'proc' }, S('', '0 0 640 336'), h('div', {}, h('div', { class: 'p-steps', role: 'group', 'aria-label': T('l.masks') }, ...ST.map((k, i) => h('button', { type: 'button', style: { '--c': C[k] }, onclick: () => { step = i + 1; draw(); } }, h('i'), h('span', {}, T('l.' + k))))), h('div', { class: 'p-text', 'aria-live': 'polite' }), h('button', { class: 'btn ghost small', type: 'button', onclick: () => { let i = 0; const go = () => { step = ++i; draw(); if (i < 7) setTimeout(go, 1300); }; go(); } }, T('pr.play'))))); draw(); });
}
