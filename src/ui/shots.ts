// Measurement: run the circuit N times and compare the counts with the exact probabilities.

import { t } from '../i18n';
import { sample } from '../sim/simulate';
import { h } from './dom';
import { pct } from './format';
import { store } from './store';
import { hideTip, showTip } from './tooltip';

let root: HTMLElement;

export function mountShots(el: HTMLElement): void {
  root = el;
  render();
}

function run(): void {
  const d = store.distribution();
  if (d.truncated || d.outcomes.length === 0) return;
  store.set({ counts: sample(d, store.s.shots) }, 'shots');
}

export function render(): void {
  const d = store.distribution();
  const counts = store.s.counts;
  const shots = store.s.shots;
  const input = h('input', {
    type: 'number', min: 1, max: 100000, step: 1, value: shots, class: 'shots-input', 'aria-label': t('shots'),
    onchange: (e: Event) => {
      const v = Math.round(Number((e.target as HTMLInputElement).value));
      store.set({ shots: Math.min(100000, Math.max(1, Number.isFinite(v) ? v : 1000)) }, 'other');
    },
  });
  const head = h('div', { class: 'card-head' },
    h('h2', {}, t('shotsTitle')),
    h('div', { class: 'head-tools' },
      h('label', { class: 'shots-label' }, input, h('span', {}, t('shots'))),
      h('button', { class: 'pill', onclick: run, disabled: d.truncated }, counts ? t('rerun') : t('run'))));

  // Small registers that read every qubit show all outcomes, so a 100% bar has its zeros beside it.
  // Larger ones (or partial readouts) list only outcomes with non-zero probability.
  const n = store.s.circuit.qubits;
  const full = n <= 4 && d.measured.every(Boolean);
  const keys = full
    ? Array.from({ length: 1 << n }, (_, i) => i.toString(2).padStart(n, '0'))
    : d.outcomes.map((o) => o.key);
  const exact = new Map(d.outcomes.map((o) => [o.key, o.p]));
  let maxFrac = Math.max(...d.outcomes.map((o) => o.p), 0);
  if (counts) for (const v of counts.values()) maxFrac = Math.max(maxFrac, v / shots);
  const top = maxFrac * 1.15 || 1; // headroom for the count label above the tallest bar
  const dense = keys.length > 32;
  const hist = h('div', { class: 'hist' + (dense ? ' dense' : '') });
  keys.forEach((key, i) => {
    const p = exact.get(key) ?? 0;
    const c = counts?.get(key) ?? 0;
    const frac = counts ? c / shots : 0;
    const col = h('div', { class: 'hcol', style: `--d:${Math.min(i * 25, 600)}ms` },
      h('div', { class: 'hbar-wrap' },
        h('div', { class: 'hbar' + (counts ? ' filled' : ''), style: `height:${(frac / top) * 100}%` }),
        h('div', { class: 'hexact', style: `bottom:${(p / top) * 100}%` }),
        counts && !dense ? h('div', { class: 'hcount', style: `bottom:${(Math.max(frac, p) / top) * 100}%` }, String(c)) : null),
      dense ? null : h('div', { class: 'hlabel' }, key));
    col.setAttribute('role', 'img');
    col.setAttribute('aria-label', `${key}: ${t('exact')} ${pct(p)}${counts ? `, ${t('counts')} ${c} / ${shots}` : ''}`);
    col.addEventListener('pointermove', (e) => showTip(e, `<b>${key}</b><br>${t('exact')}: ${pct(p)}${counts ? `<br>${t('counts')}: ${c} / ${shots} = ${pct(frac)}` : ''}`));
    col.addEventListener('pointerleave', hideTip);
    hist.appendChild(col);
  });

  const notes: string[] = [];
  if (d.truncated) notes.push(t('truncated'));
  if (d.implicit) notes.push(t('implicitNote'));
  else if (d.measured.some((m) => !m)) notes.push(t('unmeasuredNote'));
  notes.push(t('shotsHint'));
  root.replaceChildren(head, hist,
    h('div', { class: 'hist-legend' }, h('span', { class: 'lg-bar' }), h('span', {}, t('counts')), h('span', { class: 'lg-exact' }), h('span', {}, t('exact'))),
    h('p', { class: 'hint' }, notes.join(' ')));
}
