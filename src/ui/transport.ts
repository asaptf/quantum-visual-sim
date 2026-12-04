// The floating transport bar: back, play, forward, a scrubber with one tick per step, speed.

import { t } from '../i18n';
import { h, s } from './dom';
import { columnLabel } from './captions';
import { store } from './store';

let root: HTMLElement;
let playing = false;
let timer = 0;

export function isPlaying(): boolean { return playing; }

let wired = false;

export function mountTransport(el: HTMLElement): void {
  root = el;
  render();
  if (wired) return; // remounted on language change; keep a single key handler
  wired = true;
  document.addEventListener('keydown', (e) => {
    const target = e.target instanceof Element ? e.target : document.body;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (target.closest('input, textarea, select, [contenteditable], dialog')) return;
    // A focused button keeps Space for itself; the step keys still work after clicking one.
    if (e.key === ' ' && target.closest('button, a, [role=button]')) return;
    const keys: Record<string, () => void> = {
      ArrowRight: () => { stop(); forward(); },
      ArrowLeft: () => { stop(); back(); },
      ' ': toggle,
      Home: () => { stop(); store.set({ step: 0 }, 'step'); },
      End: () => { stop(); store.set({ step: store.totalSteps() }, 'step'); },
    };
    const act = keys[e.key];
    if (act) { e.preventDefault(); act(); }
  });

}

export function forward(): void {
  if (store.s.step < store.totalSteps()) store.set({ step: store.s.step + 1 }, 'step');
}
export function back(): void {
  if (store.s.step > 0) store.set({ step: store.s.step - 1 }, 'step');
}

export function stop(): void {
  if (!playing) return;
  playing = false;
  clearTimeout(timer);
  render();
}

function toggle(): void {
  if (playing) { stop(); return; }
  if (store.totalSteps() === 0) return;
  playing = true;
  if (store.s.step >= store.totalSteps()) store.set({ step: 0 }, 'step');
  render();
  tick();
}

function tick(): void {
  if (!playing) return;
  if (store.s.step >= store.totalSteps()) { stop(); return; }
  forward();
  // one step animation plus a breath
  timer = window.setTimeout(tick, (1700 + 900) / store.s.speed);
}

const icon = (d: string) => s('svg', { width: 18, height: 18, viewBox: '0 0 18 18', 'aria-hidden': 'true' }, s('path', { d, fill: 'currentColor' }));

export function render(): void {
  const total = store.totalSteps();
  const step = store.s.step;
  const cols = store.s.circuit.cols;
  const ticks = h('div', { class: 'ticks' });
  const showLabels = total <= 18;
  for (let k = 0; k <= total; k++) {
    const tk = h('button', {
      class: 'tick' + (k <= step ? ' done' : '') + (k === step ? ' now' : ''),
      style: `left:${total ? (k / total) * 100 : 0}%`,
      'aria-label': k === 0 ? t('start') : t('jumpToStep', { n: k }),
      onclick: () => { stop(); store.set({ step: k }, 'step'); },
    }, showLabels ? h('span', {}, k === 0 ? t('start') : columnLabel(cols[k - 1])) : null);
    ticks.appendChild(tk);
  }
  const fill = h('div', { class: 'scrub-fill', style: `width:${total ? (step / total) * 100 : 0}%` });
  const speed = h('input', {
    type: 'range', min: 0.25, max: 2, step: 0.25, value: store.s.speed, 'aria-label': t('speed'),
    oninput: (e: Event) => { store.set({ speed: Number((e.target as HTMLInputElement).value) }, 'other'); speedVal.textContent = `${store.s.speed}×`; },
  });
  const speedVal = h('span', { class: 'speed-val' }, `${store.s.speed}×`);
  root.replaceChildren(
    h('div', { class: 'tcontrols' },
      h('button', { class: 'tbtn', 'aria-label': t('back'), title: `${t('back')} (←)`, disabled: step === 0, onclick: () => { stop(); back(); } }, icon('M4 3h2v12H4zM15 3 7 9l8 6z')),
      h('button', { class: 'tbtn play', 'aria-label': playing ? t('pause') : t('play'), title: `${playing ? t('pause') : t('play')} (Space)`, disabled: total === 0, onclick: toggle },
        icon(playing ? 'M5 3h3v12H5zM10 3h3v12h-3z' : 'M5 3l11 6-11 6z')),
      h('button', { class: 'tbtn', 'aria-label': t('forward'), title: `${t('forward')} (→)`, disabled: step >= total, onclick: () => { stop(); forward(); } }, icon('M12 3h2v12h-2zM3 3l8 6-8 6z'))),
    h('div', { class: 'scrub' + (showLabels ? '' : ' compact') }, h('div', { class: 'scrub-track' }), fill, ticks),
    h('div', { class: 'tmeta' },
      h('span', { class: 'stepnum' }, t('stepOf', { k: step, n: total })),
      h('label', { class: 'speed' }, h('span', {}, t('speed')), speed, speedVal)),
  );
}
