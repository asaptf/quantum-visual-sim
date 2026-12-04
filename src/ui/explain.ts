// The explainer: why does this basis state get the amplitude it has? Path by path, then head to tail.

import { t } from '../i18n';
import { pathsTo, PATHS_MAX_QUBITS, type FlowNode, type StepFlow } from '../sim/paths';
import { arrowPath, h, s } from './dom';
import { fmtComplex, fmtSigned, ket, pct, phaseColor } from './format';
import { store } from './store';

let root: HTMLElement;

export function mountExplain(el: HTMLElement): void {
  root = el;
  render();
}

/** If the user hasn't picked a state: the first cancelled one, else the likeliest with several paths. */
export function autoFocus(flow: StepFlow): number {
  const cancelled = flow.nodes.find((nd) => nd.kind === 'cancelled');
  if (cancelled) return cancelled.index;
  const multi = flow.nodes.filter((nd) => nd.incoming >= 2).sort((a, b) => b.mag - a.mag);
  if (multi.length) return multi[0].index;
  return [...flow.nodes].sort((a, b) => b.mag - a.mag)[0].index;
}

export function render(): void {
  const n = store.s.circuit.qubits;
  const step = store.s.step;
  if (n > PATHS_MAX_QUBITS) {
    root.replaceChildren(
      h('div', { class: 'explain-head' }, h('p', { class: 'eyebrow' }, t('whyStart')), h('p', { class: 'explain-sub' }, t('explainTooBig', { n, m: 1 << n }))));
    return;
  }
  const flows = store.flows()!;
  if (step === 0 || flows.length === 0) {
    root.replaceChildren(
      h('div', { class: 'explain-head' }, h('p', { class: 'eyebrow' }, t('whyStart')), h('h2', { class: 'explain-title' }, t('startTitle')), h('p', { class: 'explain-sub' }, t('subStart'))));
    return;
  }
  const flow = flows[step - 1];
  const focus = store.s.focus !== null && store.s.focus < flow.dim ? store.s.focus : autoFocus(flow);
  const node = flow.nodes[focus];
  const k = ket(focus, n);
  const title = {
    cancelled: t('whyCancelled', { ket: k }), constructive: t('whyAgree', { ket: k }), partial: t('whyPartial', { ket: k }),
    single: t('whySingle', { ket: k }), empty: t('whyEmpty', { ket: k }),
  }[node.kind];
  const sum = fmtComplex(node.re, node.im);
  const p = pct(node.mag * node.mag);
  const sub = {
    cancelled: t('subCancelled', { n: node.incoming }), constructive: t('subAgree', { n: node.incoming, sum, p }),
    partial: t('subPartial', { n: node.incoming, sum, p }), single: t('subSingle'), empty: t('subEmpty'),
  }[node.kind];

  const tabs = h('div', { class: 'otabs', role: 'tablist' }, ...flow.nodes.map((nd) =>
    h('button', {
      class: 'otab' + (nd.index === focus ? ' on' : '') + ` k-${nd.kind}`, role: 'tab', 'aria-selected': nd.index === focus ? 'true' : 'false',
      onclick: () => store.set({ focus: nd.index }, 'focus'),
    }, h('span', { class: 'otab-ket' }, ket(nd.index, n)), h('span', { class: 'otab-meta' }, tagText(nd), ' · ', pct(nd.mag * nd.mag)))));

  const mode = store.s.explainMode;
  const modeSeg = h('div', { class: 'seg dark' },
    h('button', { class: mode === 'step' ? 'on' : '', onclick: () => store.set({ explainMode: 'step' }, 'other') }, t('thisStep')),
    h('button', { class: mode === 'start' ? 'on' : '', onclick: () => store.set({ explainMode: 'start' }, 'other') }, t('fromStart')));

  const head = h('div', { class: 'explain-head' },
    h('div', {},
      h('p', { class: 'eyebrow' }, t('whyStart')),
      h('h2', { class: 'explain-title' }, title),
      h('p', { class: 'explain-sub' }, mode === 'step' ? sub : '')),
    h('div', { class: 'explain-controls' }, modeSeg, tabs));

  root.replaceChildren(head, mode === 'step' ? stepView(flow, node, n, step) : startView(flows, focus, n, step));
}

function tagText(nd: FlowNode): string {
  return { cancelled: t('tagCancelled'), constructive: t('tagAgree'), partial: t('tagPartial'), single: t('tagSingle'), empty: t('tagEmpty') }[nd.kind];
}

// ------------------------------------------------------------------------------------------------
// One step: incoming paths on the left, the head-to-tail sum on the right.

function stepView(flow: StepFlow, node: FlowNode, n: number, step: number): HTMLElement {
  const prev = store.run().states[step - 1];
  const edges = flow.edges.filter((e) => e.to === node.index);
  const dim = flow.dim;

  // Left: sources → target
  const W = 520, H = Math.max(220, dim * 40 + 40);
  const left = s('svg', { class: 'paths-svg', viewBox: `0 0 ${W} ${H}`, role: 'img' });
  const sy = (i: number) => 30 + ((H - 60) * (i + 0.5)) / dim;
  const tx = W - 70, ty = H / 2;
  edges.forEach((e, k) => {
    const y0 = sy(e.from);
    const w = 1.5 + 9 * Math.hypot(e.re, e.im);
    const col = phaseColor(e.re, e.im, 1, true);
    left.appendChild(s('path', {
      class: 'flow', d: `M96,${y0} C${W * 0.5},${y0} ${W * 0.55},${ty} ${tx - 18},${ty}`,
      stroke: col, 'stroke-width': w, fill: 'none', pathLength: 1, style: `animation-delay:${k * 90}ms`,
    }));
    left.appendChild(s('text', { class: 'flow-label', x: W * 0.42, y: (y0 * 2 + ty) / 3 - 6, fill: col }, `${k + 1}  ${fmtSigned(e.re, e.im)}`));
  });
  for (let i = 0; i < dim; i++) {
    const m = Math.hypot(prev.re[i], prev.im[i]);
    const used = edges.some((e) => e.from === i);
    left.appendChild(s('circle', { cx: 80, cy: sy(i), r: 6, class: 'src' + (used ? ' used' : '') + (m < 1e-9 ? ' zero' : '') }));
    left.appendChild(s('text', { class: 'src-label' + (used ? ' used' : ''), x: 66, y: sy(i) + 4 }, ket(i, n)));
  }
  left.appendChild(s('circle', { cx: tx, cy: ty, r: 18, class: 'dst ' + node.kind }));
  if (node.kind === 'cancelled') left.appendChild(s('path', { d: `M${tx - 7},${ty - 7}L${tx + 7},${ty + 7}M${tx + 7},${ty - 7}L${tx - 7},${ty + 7}`, class: 'dst-x' }));
  left.appendChild(s('text', { class: 'dst-label', x: tx + 26, y: ty + 5 }, ket(node.index, n)));

  const right = chainSvg(edges.map((e) => ({ re: e.re, im: e.im })), node);
  const ledger = edges.length
    ? `${edges.map((e) => fmtSigned(e.re, e.im)).join(' ')} = ${fmtComplex(node.re, node.im)}`
    : '';
  return h('div', { class: 'explain-body' },
    h('div', { class: 'explain-col' }, h('p', { class: 'col-title' }, `1 · ${t('incoming')}`), left),
    h('div', { class: 'explain-col' }, h('p', { class: 'col-title' }, `2 · ${t('headToTail')}`), right,
      h('p', { class: 'ledger' }, ledger)));
}

/** Arrows laid head to tail from the origin, then the resultant. */
function chainSvg(parts: { re: number; im: number }[], node: { re: number; im: number }): SVGSVGElement {
  const W = 420, H = 260;
  const svg = s('svg', { class: 'chain-svg', viewBox: `0 0 ${W} ${H}`, role: 'img' });
  let x = 0, y = 0, minX = 0, maxX = 0, minY = 0, maxY = 0;
  for (const p of parts) {
    x += p.re; y += p.im;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const span = Math.max(maxX - minX, maxY - minY, 0.25);
  const sc = Math.min((W - 80) / Math.max(maxX - minX, span * 0.5), (H - 70) / Math.max(maxY - minY, span * 0.5), 300);
  const ox = W / 2 - ((minX + maxX) / 2) * sc, oy = H / 2 + ((minY + maxY) / 2) * sc;
  svg.appendChild(s('line', { class: 'axis', x1: 14, x2: W - 14, y1: oy, y2: oy }));
  svg.appendChild(s('line', { class: 'axis', x1: ox, x2: ox, y1: 10, y2: H - 10 }));
  svg.appendChild(s('text', { class: 'axis-label', x: W - 16, y: oy - 6 }, 'Re'));
  svg.appendChild(s('text', { class: 'axis-label', x: ox + 6, y: 18 }, 'Im'));
  x = 0; y = 0;
  const delay = 80;
  const placed: [number, number][] = [];
  parts.forEach((p, k) => {
    const x0 = ox + x * sc, y0 = oy - y * sc;
    x += p.re; y += p.im;
    const x1 = ox + x * sc, y1 = oy - y * sc;
    const col = phaseColor(p.re, p.im, 1, true);
    svg.appendChild(s('path', { class: 'chain-arrow', d: arrowPath(x0, y0, x1, y1, 9), stroke: col, fill: col, style: `animation-delay:${k * delay}ms` }));
    if (parts.length <= 16) {
      // Arrows that retrace each other would stack their numbers: nudge a clashing label down a line.
      const lx = (x0 + x1) / 2 + 7;
      let ly = (y0 + y1) / 2 - 7;
      while (placed.some(([px, py]) => Math.abs(px - lx) < 12 && Math.abs(py - ly) < 12)) ly += 22;
      placed.push([lx, ly]);
      svg.appendChild(s('text', { class: 'chain-num', x: lx, y: ly, style: `animation-delay:${k * delay}ms` }, String(k + 1)));
    }
  });
  const m = Math.hypot(node.re, node.im);
  const dly = `animation-delay:${parts.length * delay + 120}ms`;
  if (m > 1e-7) {
    svg.appendChild(s('path', { class: 'resultant', d: arrowPath(ox, oy, ox + node.re * sc, oy - node.im * sc, 13), style: dly }));
  } else if (parts.length > 1) {
    svg.appendChild(s('circle', { class: 'zero-ring', cx: ox, cy: oy, r: 11, style: dly }));
    svg.appendChild(s('text', { class: 'zero-label', x: ox, y: oy + 32, style: dly }, `${t('sumIs')} = 0`));
  }
  svg.appendChild(s('circle', { cx: ox, cy: oy, r: 3, class: 'origin' }));
  return svg;
}

// ------------------------------------------------------------------------------------------------
// From the start: every complete path through the trellis, summed.

function startView(flows: StepFlow[], focus: number, n: number, step: number): HTMLElement {
  const r = pathsTo(flows, step, focus, 128);
  const dim = flows[0].dim;
  const W = 520, H = Math.max(220, dim * 40 + 40);
  const svg = s('svg', { class: 'paths-svg', viewBox: `0 0 ${W} ${H}`, role: 'img' });
  const xs = (k: number) => 70 + ((W - 100) * k) / Math.max(step, 1);
  const ys = (i: number) => 30 + ((H - 60) * (i + 0.5)) / dim;
  // Faint: every edge of every step
  for (let k = 0; k < step; k++) {
    const f = flows[k];
    for (let j = 0; j < dim; j++) for (let i = 0; i < dim; i++) {
      if (Math.hypot(f.tRe[j * dim + i], f.tIm[j * dim + i]) < 1e-9) continue;
      svg.appendChild(s('line', { class: 'trellis-edge', x1: xs(k), y1: ys(i), x2: xs(k + 1), y2: ys(j) }));
    }
  }
  // Bright: the paths that end in the focus state
  if (r.paths) {
    r.paths.forEach((p, idx) => {
      const d = p.nodes.map((node, k) => `${k ? 'L' : 'M'}${xs(k)},${ys(node)}`).join('');
      svg.appendChild(s('path', { class: 'trellis-path', d, stroke: phaseColor(p.re, p.im, 0.8, true), style: `animation-delay:${idx * 40}ms` }));
    });
  }
  for (let i = 0; i < dim; i++) {
    svg.appendChild(s('text', { class: 'src-label', x: 56, y: ys(i) + 4 }, ket(i, n)));
    for (let k = 0; k <= step; k++) svg.appendChild(s('circle', { class: 'trellis-node' + (k === step && i === focus ? ' focus' : ''), cx: xs(k), cy: ys(i), r: k === step && i === focus ? 6 : 2.5 }));
  }
  const node = flows[step - 1].nodes[focus];
  const text = r.paths ? t('pathsCount', { n: r.count, start: ket(0, n), ket: ket(focus, n) }) : t('tooManyPaths', { n: r.count });
  const right = r.paths ? chainSvg(r.paths.map((p) => ({ re: p.re, im: p.im })), node) : h('div');
  return h('div', { class: 'explain-body' },
    h('div', { class: 'explain-col' }, h('p', { class: 'col-title' }, text), svg),
    h('div', { class: 'explain-col' }, h('p', { class: 'col-title' }, `${t('headToTail')} · ${t('sumIs')} = ${fmtComplex(node.re, node.im)}`), right));
}
