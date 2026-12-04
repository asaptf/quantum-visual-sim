import './styles.css';
import { decodeCircuit, encodeCircuit } from './codec';
import { BOOK, detectLang, getLang, setLang, t, type Lang } from './i18n';
import { PRESET_TEXT } from './i18n/presets';
import { addressFor, readLocation } from './links';
import type { Circuit } from './sim/circuit';
import { mountBlochs, render as renderBlochs } from './ui/blochs';
import { caption } from './ui/captions';
import { h } from './ui/dom';
import { mountExplain, render as renderExplain } from './ui/explain';
import { mountHeader, openExport, renderHeader, toast } from './ui/header';
import { mountScore, render as renderScore } from './ui/score';
import { mountShots, render as renderShots } from './ui/shots';
import { mountStage, render as renderStage } from './ui/stage';
import { createStore, store } from './ui/store';
import { mountTransport, render as renderTransport, stop as stopPlaying } from './ui/transport';

const REPO_URL = 'https://github.com/asaptf/quantum-visual-sim';
const DEFAULT_PRESET = 'grover2';

function fromHash(): Circuit | null {
  const raw = location.hash.slice(1);
  if (!raw) return null;
  try {
    return decodeCircuit(decodeURIComponent(raw));
  } catch {
    return null;
  }
}

const start = readLocation(location.search, location.hash, DEFAULT_PRESET);
// A language in the link (the book's editions use one) beats the saved choice; it stays in the
// address so a reload keeps it, and follows the switcher if the reader changes language.
let urlLang: Lang | null = start.lang;
setLang(urlLang ?? detectLang());
createStore({
  circuit: start.circuit, step: 0, choices: {}, selectedOp: null, focus: null, explainMode: 'step',
  armed: null, speed: 1, presetId: start.presetId, shots: 1000, counts: null,
});

const app = document.getElementById('app')!;
let captionEl: HTMLElement;
let introEl: HTMLElement;

function changeLang(l: Lang): void {
  try { localStorage.setItem('lang', l); } catch { /* storage blocked: the choice lasts this visit */ }
  if (urlLang) urlLang = l;
  setLang(l);
  build();
  syncUrl();
}

function build(): void {
  const header = h('header', { class: 'topbar' });
  introEl = h('section', { class: 'intro' });
  const score = h('section', { class: 'card score-card', 'aria-label': t('circuit') });
  captionEl = h('p', { class: 'caption', 'aria-live': 'polite' });
  const stageInner = h('div');
  const stage = h('section', { class: 'card stage-card' }, captionEl, stageInner);
  const bloch = h('aside', { class: 'card bloch-card' });
  const explain = h('section', { class: 'explain' });
  const shots = h('section', { class: 'card shots-card' });
  const lang = getLang();
  const footer = h('footer', { class: 'footer' },
    h('p', {}, ...t('footer', { book: '\u0000' }).split('\u0000').flatMap((part, i) =>
      i === 0 ? [part] : [h('a', { href: BOOK[lang].url, target: '_blank', rel: 'noopener' }, `«${BOOK[lang].title}»`), part])),
    // The top bar has no room for Export on phones, so it lives here there.
    h('p', {}, h('button', { class: 'text-btn footer-export', onclick: openExport }, t('export')),
      h('a', { href: REPO_URL, target: '_blank', rel: 'noopener' }, t('source'))));
  const transport = h('div', { class: 'transport', role: 'toolbar', 'aria-label': t('play') });
  app.replaceChildren(header, h('main', { class: 'page' }, introEl, score, h('div', { class: 'row' }, stage, bloch), explain, shots, footer), transport);

  mountHeader(header, changeLang);
  mountScore(score);
  mountStage(stageInner);
  mountBlochs(bloch);
  mountExplain(explain);
  mountShots(shots);
  mountTransport(transport);
  renderIntro();
  captionEl.textContent = caption(store.s.step);
  document.title = `${t('appName')} — ${t('tagline')}`;
}

function renderIntro(): void {
  const id = store.s.presetId;
  const text = id ? PRESET_TEXT[id]?.[getLang()] : null;
  introEl.replaceChildren(h('h1', {}, text ? text.title : t('yourCircuit')), ...(text ? [h('p', {}, text.note)] : []));
}

function syncUrl(): void {
  const address = addressFor(store.s.circuit, store.s.presetId, urlLang);
  if (location.search + location.hash !== address) history.replaceState(null, '', location.pathname + address);
}

store.subscribe((ch, prev) => {
  const s = store.s;
  const stepAnim = ch.has('step') && !ch.has('circuit') && s.step === prev.step + 1;
  if (ch.has('circuit')) {
    if (prev.circuit !== s.circuit) stopPlaying();
    if (s.focus !== null && s.focus >= 1 << s.circuit.qubits) store.s.focus = null;
    syncUrl();
    renderShots();
    renderIntro();
    renderHeader(changeLang);
  }
  if (ch.has('circuit') || ch.has('step')) {
    renderScore();
    renderStage(stepAnim);
    renderBlochs(stepAnim);
    renderExplain();
    renderTransport();
    captionEl.textContent = caption(s.step);
  }
  if (ch.has('select') || ch.has('tool')) renderScore();
  if (ch.has('focus')) { renderStage(false); renderExplain(); }
  if (ch.has('other')) renderExplain();
  if (ch.has('shots')) renderShots();
});

window.addEventListener('hashchange', () => {
  const c = fromHash();
  if (c && encodeCircuit(c) !== encodeCircuit(store.s.circuit)) store.load(c, { presetId: null });
});

build();
syncUrl();
if (start.bad) toast(t('badLink'));
