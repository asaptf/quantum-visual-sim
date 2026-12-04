// The state. Up to 3 qubits: one phasor tile per basis state, and every step plays as
// split → travel → recombine head-to-tail → resolve. From 4 qubits: bars (height = probability, colour = phase).

import { t } from '../i18n';
import type { StepFlow } from '../sim/paths';
import { PATHS_MAX_QUBITS } from '../sim/paths';
import type { State } from '../sim/state';
import { arrowPath, clear, easeInOut, h, prefersReducedMotion, s } from './dom';
import { degrees, fmtComplex, ket, pct, phaseColor } from './format';
import { store } from './store';
import { hideTip, showTip } from './tooltip';

let root: HTMLElement;
let body: HTMLElement;
let anim = 0;

export function mountStage(el: HTMLElement): void {
  root = el;
  body = h('div', { class: 'stage-body' });
  el.replaceChildren(
    h('div', { class: 'card-head' }, h('h2', {}, t('stateTitle')), h('p', { class: 'hint' }, t('stateHint'))),
    body,
    h('div', { class: 'legend' }, legendIcon(), h('span', { id: 'legend-text' }), h('span', { class: 'legend-order' }, t('qubitOrder'))),
  );
  render(false);
}

function legendIcon(): SVGSVGElement {
  const svg = s('svg', { width: 70, height: 18, viewBox: '0 0 70 18', 'aria-hidden': 'true' });
  [0, 0.5, 1, 1.5].forEach((f, k) => {
    const re = Math.cos(f * Math.PI), im = Math.sin(f * Math.PI), x = 9 + k * 17;
    svg.appendChild(s('path', { d: arrowPath(x - re * 6, 9 + im * 6, x + re * 6, 9 - im * 6, 4), stroke: phaseColor(re, im), fill: phaseColor(re, im), 'stroke-width': 1.8 }));
  });
  return svg;
}

/** Render the current step. `animate` plays the transition from the previous step. */
export function render(animate: boolean): void {
  cancelAnimationFrame(anim);
  const n = store.s.circuit.qubits;
  root.querySelector('#legend-text')!.textContent = n <= PATHS_MAX_QUBITS ? t('legend') : t('barsHint');
  if (n <= PATHS_MAX_QUBITS) renderTiles(animate);
  else renderBars();
}

// ------------------------------------------------------------------------------------------------
// Tiles

interface Layout { W: number; H: number; R: number; cx: number[]; cy: number[] }

function layout(dim: number): Layout {
  const perRow = Math.min(dim, 4);
  const rows = Math.ceil(dim / perRow);
  const R = dim <= 4 ? 88 : 66;
  const cellW = 1000 / 4;
  const rowH = 2 * R + 112;
  const offset = (1000 - perRow * cellW) / 2;
  const cx: number[] = [], cy: number[] = [];
  for (let i = 0; i < dim; i++) {
    cx.push(offset + cellW * (i % perRow) + cellW / 2);
    cy.push(40 + R + rowH * Math.floor(i / perRow));
  }
  return { W: 1000, H: 40 + rowH * rows - 12, R, cx, cy };
}

let tileSvg: SVGSVGElement | null = null;
let layers: Record<'base' | 'disc' | 'fly' | 'text' | 'hit', SVGGElement>;
let tileDim = 0;

function ensureTileFrame(dim: number): Layout {
  const L = layout(dim);
  if (tileSvg && tileDim === dim && body.contains(tileSvg)) return L;
  tileDim = dim;
  tileSvg = s('svg', { class: 'tiles', viewBox: `0 0 ${L.W} ${L.H}`, role: 'img' });
  layers = { base: s('g'), disc: s('g'), fly: s('g'), text: s('g'), hit: s('g') };
  Object.values(layers).forEach((g) => tileSvg!.appendChild(g));
  body.replaceChildren(tileSvg);
  return L;
}

function kindsAt(step: number): Map<number, string> {
  const flows = store.flows();
  const out = new Map<number, string>();
  if (!flows || step === 0) return out;
  for (const node of flows[step - 1].nodes) out.set(node.index, node.kind);
  return out;
}

function focusIndex(): number | null {
  return store.s.focus;
}

function drawTiles(L: Layout, v: State, opts: { arrows?: boolean; discScale?: number; discAlpha?: number; tags?: boolean } = {}): void {
  const n = v.n, dim = 1 << n;
  clear(layers.base); clear(layers.disc); clear(layers.text); clear(layers.hit);
  const kinds = opts.tags === false ? new Map() : kindsAt(store.s.step);
  const focus = focusIndex();
  for (let j = 0; j < dim; j++) {
    const x = L.cx[j], y = L.cy[j], R = L.R;
    const re = v.re[j], im = v.im[j], m = Math.hypot(re, im);
    const kind = kinds.get(j);
    layers.base.appendChild(s('line', { class: 'tile-axis', x1: x - R, x2: x + R, y1: y, y2: y }));
    layers.base.appendChild(s('line', { class: 'tile-axis', x1: x, x2: x, y1: y - R, y2: y + R }));
    layers.base.appendChild(s('circle', { class: 'tile-ring' + (focus === j ? ' focus' : '') + (kind === 'cancelled' ? ' cancelled' : ''), cx: x, cy: y, r: R }));
    if (m > 1e-9) {
      layers.disc.appendChild(s('circle', { cx: x, cy: y, r: m * R * (opts.discScale ?? 1), fill: phaseColor(re, im, 0.14 * (opts.discAlpha ?? 1)) }));
      if (opts.arrows !== false) {
        const col = phaseColor(re, im);
        layers.disc.appendChild(s('path', { class: 'amp-arrow', d: arrowPath(x, y, x + re * R, y - im * R, 13), stroke: col, fill: col }));
      }
    }
    const p = m * m;
    layers.text.appendChild(s('text', { class: 'ket', x, y: y + R + 30 }, ket(j, n)));
    layers.text.appendChild(s('text', { class: 'prob' + (p < 1e-9 ? ' zero' : ''), x, y: y + R + 66 }, pct(p)));
    layers.text.appendChild(s('text', { class: 'ampv', x, y: y + R + 88 }, fmtComplex(re, im)));
    if (kind && kind !== 'empty' && kind !== 'single' && store.s.step > 0) {
      const label = kind === 'cancelled' ? t('tagCancelled') : kind === 'constructive' ? t('tagAgree') : t('tagPartial');
      layers.text.appendChild(s('text', { class: `tag tag-${kind}`, x, y: y - R - 14 }, label));
    }
    const hit = s('circle', { class: 'tile-hit', cx: x, cy: y, r: R + 6, tabindex: 0, role: 'button', 'aria-label': `${ket(j, n)} ${pct(p)}` });
    hit.addEventListener('click', () => store.set({ focus: j }, 'focus'));
    hit.addEventListener('keydown', (e) => { const k = (e as KeyboardEvent).key; if (k === 'Enter' || k === ' ') { e.preventDefault(); store.set({ focus: j }, 'focus'); } });
    hit.addEventListener('pointerenter', (e) => showTip(e as PointerEvent, tipHtml(j, n, re, im)));
    hit.addEventListener('pointermove', (e) => showTip(e as PointerEvent, tipHtml(j, n, re, im)));
    hit.addEventListener('pointerleave', hideTip);
    layers.hit.appendChild(hit);
  }
}

function tipHtml(j: number, n: number, re: number, im: number): string {
  const m = Math.hypot(re, im);
  return `<b>${ket(j, n)}</b><br>${t('amplitude')}: ${fmtComplex(re, im)}<br>${t('probability')}: ${pct(m * m)}` +
    (m > 1e-9 ? `<br>${t('phase')}: ${degrees(re, im)}` : '');
}

function renderTiles(animate: boolean): void {
  const run = store.run();
  const step = store.s.step;
  const v = run.states[step];
  const dim = 1 << v.n;
  const L = ensureTileFrame(dim);
  clear(layers.fly);
  const flows = store.flows();
  if (!animate || step === 0 || !flows || prefersReducedMotion()) {
    drawTiles(L, v);
    return;
  }
  playStep(L, run.states[step - 1], v, flows[step - 1]);
}

function angleLerp(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * t;
}

/** split → travel → line up head-to-tail → resolve into the new arrow. */
function playStep(L: Layout, prev: State, next: State, flow: StepFlow): void {
  const dim = flow.dim;
  const chain = Array.from({ length: dim }, () => ({ re: 0, im: 0 }));
  const sprites = flow.edges.map((e, k) => {
    const tail = { ...chain[e.to] };
    chain[e.to].re += e.re; chain[e.to].im += e.im;
    const path = s('path', { class: 'fly-arrow' });
    layers.fly.appendChild(path);
    return { e, tail, path, delay: Math.min(0.12, k * 0.008) };
  });
  const D = 1700 / store.s.speed;
  const t0 = performance.now();
  const R = L.R;
  const frame = (now: number) => {
    const T = Math.min(1, (now - t0) / D);
    if (T < 0.7) drawTiles(L, prev, { arrows: T < 0.03, discAlpha: Math.max(0, 1 - T * 3), tags: false });
    else drawTiles(L, next, { arrows: true, discScale: easeInOut((T - 0.7) / 0.3), tags: false });
    if (T >= 0.7) {
      // The resolved arrows fade in over the chains
      layers.disc.querySelectorAll('.amp-arrow').forEach((a) => a.setAttribute('opacity', String(easeInOut((T - 0.7) / 0.3))));
    }
    for (const sp of sprites) {
      const local = Math.max(0, Math.min(1, (T - sp.delay) / 0.55));
      const e = easeInOut(local);
      const from = { re: prev.re[sp.e.from], im: prev.im[sp.e.from] };
      const a0 = Math.atan2(from.im, from.re), a1 = Math.atan2(sp.e.im, sp.e.re);
      const len = (Math.hypot(from.re, from.im) * (1 - e) + Math.hypot(sp.e.re, sp.e.im) * e) * R;
      const ang = angleLerp(a0, a1, e);
      const sx = L.cx[sp.e.from], sy = L.cy[sp.e.from];
      const ex = L.cx[sp.e.to] + sp.tail.re * R, ey = L.cy[sp.e.to] - sp.tail.im * R;
      const lift = sp.e.from === sp.e.to ? 0 : 60 + Math.abs(sp.e.to - sp.e.from) * 12;
      const mx = (sx + ex) / 2, my = Math.min(sy, ey) - lift;
      const x = (1 - e) ** 2 * sx + 2 * (1 - e) * e * mx + e * e * ex;
      const y = (1 - e) ** 2 * sy + 2 * (1 - e) * e * my + e * e * ey;
      const ur = Math.cos(ang), ui = Math.sin(ang);
      const fade = T > 0.7 ? 1 - (T - 0.7) / 0.3 : 1;
      const col = phaseColor(ur, ui, 0.95 * fade);
      sp.path.setAttribute('d', arrowPath(x, y, x + ur * len, y - ui * len, 8));
      sp.path.setAttribute('stroke', col);
      sp.path.setAttribute('fill', col);
    }
    if (T < 1) anim = requestAnimationFrame(frame);
    else {
      clear(layers.fly);
      drawTiles(L, next);
      root.dispatchEvent(new CustomEvent('stepdone'));
    }
  };
  anim = requestAnimationFrame(frame);
}

// ------------------------------------------------------------------------------------------------
// Bars (4+ qubits)

function renderBars(): void {
  tileSvg = null;
  const run = store.run();
  const v = run.states[store.s.step];
  const n = v.n, dim = 1 << n;
  let wrap = body.querySelector<HTMLElement>('.bars');
  if (!wrap || wrap.childElementCount !== dim) {
    wrap = h('div', { class: `bars bars-${dim > 64 ? 'dense' : dim > 16 ? 'mid' : 'wide'}` });
    for (let j = 0; j < dim; j++) {
      const bar = h('div', { class: 'bar' }, h('div', { class: 'bar-fill' }), h('div', { class: 'bar-label' }, dim <= 32 ? j.toString(2).padStart(n, '0') : ''));
      wrap.appendChild(bar);
    }
    body.replaceChildren(h('div', { class: 'bars-scale', id: 'bars-scale' }), wrap);
  }
  let maxP = 0;
  for (let j = 0; j < dim; j++) maxP = Math.max(maxP, v.re[j] ** 2 + v.im[j] ** 2);
  const top = maxP > 0.5 ? 1 : maxP > 0.25 ? 0.5 : maxP > 0.1 ? 0.25 : Math.max(maxP, 1e-6);
  body.querySelector('#bars-scale')!.textContent = pct(top);
  [...wrap.children].forEach((bar, j) => {
    const re = v.re[j], im = v.im[j], p = re * re + im * im;
    const fill = bar.firstElementChild as HTMLElement;
    fill.style.height = `${Math.max(p > 1e-9 ? 1.5 : 0, (p / top) * 100)}%`;
    fill.style.background = p > 1e-9 ? phaseColor(re, im) : 'transparent';
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', `|${j.toString(2).padStart(n, '0')}⟩ ${pct(p)}`);
    (bar as HTMLElement).onpointermove = (e) => showTip(e, tipHtml(j, n, re, im));
    (bar as HTMLElement).onpointerleave = hideTip;
  });
}
