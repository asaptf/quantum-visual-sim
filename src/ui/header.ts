// Header: brand, examples, language, export, share, the book link. Plus the export dialog and a toast.

import { toQasm, toQiskit } from '../export';
import { BOOK, getLang, LANGS, t, type Lang } from '../i18n';
import { PRESET_TEXT } from '../i18n/presets';
import { PRESETS } from '../presets';
import { h, s } from './dom';
import { addressFor } from '../links';
import { store } from './store';

let root: HTMLElement;
let menuOpen = false;

export function logo(size = 26): SVGSVGElement {
  return s('svg', { width: size, height: size, viewBox: '0 0 26 26', 'aria-hidden': 'true', class: 'logo' },
    s('path', { d: 'M3 13 C 8 3, 14 3, 13 13 S 18 23, 23 13', fill: 'none', stroke: '#2A2550', 'stroke-width': 2.2, 'stroke-linecap': 'round' }),
    s('path', { d: 'M3 13 C 8 23, 14 23, 13 13 S 18 3, 23 13', fill: 'none', stroke: '#E0B548', 'stroke-width': 2.2, 'stroke-linecap': 'round' }));
}

let wired = false;

export function mountHeader(el: HTMLElement, onLang: (l: Lang) => void): void {
  root = el;
  renderHeader(onLang);
  // build() remounts every view when the language changes; document listeners are added only once.
  if (wired) return;
  wired = true;
  document.addEventListener('pointerdown', (e) => {
    if (menuOpen && !(e.target as Element).closest('.menu, .menu-btn')) { menuOpen = false; renderHeader(onLang); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menuOpen) { menuOpen = false; renderHeader(onLang); } });
}

export function renderHeader(onLang: (l: Lang) => void): void {
  const lang = getLang();
  const current = store.s.presetId ? PRESET_TEXT[store.s.presetId]?.[lang].title : null;
  const menu = menuOpen ? h('div', { class: 'menu', role: 'menu' },
    h('p', { class: 'menu-title' }, t('presetsTitle')),
    ...PRESETS.map((p) => h('button', {
      class: 'menu-item' + (store.s.presetId === p.id ? ' on' : ''), role: 'menuitem',
      onclick: () => {
        menuOpen = false;
        store.load(p.make(), { presetId: p.id });
        renderHeader(onLang);
      },
    }, h('span', { class: 'mi-title' }, PRESET_TEXT[p.id][lang].title), h('span', { class: 'mi-ch' }, t('chapter', { n: p.chapter })),
      h('span', { class: 'mi-note' }, PRESET_TEXT[p.id][lang].note)))) : null;

  root.replaceChildren(
    h('a', { class: 'brand', href: './', 'aria-label': t('appName') }, logo(), h('span', { class: 'brand-name' }, t('appName')), h('span', { class: 'brand-tag' }, t('tagline'))),
    h('div', { class: 'menu-wrap' },
      h('button', { class: 'menu-btn', 'aria-haspopup': 'menu', 'aria-expanded': menuOpen ? 'true' : 'false', onclick: () => { menuOpen = !menuOpen; renderHeader(onLang); } },
        h('span', {}, t('presets')), current ? h('b', {}, current) : null, h('span', { class: 'chev' }, '⌄')),
      menu),
    h('div', { class: 'spacer' }),
    h('div', { class: 'seg', role: 'group', 'aria-label': t('language') }, ...LANGS.map((l) =>
      h('button', { class: l === lang ? 'on' : '', 'aria-pressed': l === lang ? 'true' : 'false', onclick: () => onLang(l) }, l.toUpperCase()))),
    h('button', { class: 'pill ghost', onclick: openExport }, t('export')),
    h('button', { class: 'pill', onclick: share }, t('share')),
    h('a', { class: 'book-link', href: BOOK[lang].url, target: '_blank', rel: 'noopener', title: BOOK[lang].title }, `${t('getBook')} ↗`),
  );
}

export function shareUrl(): string {
  // No language: whoever opens a shared link gets their own.
  return location.origin + location.pathname + addressFor(store.s.circuit, store.s.presetId, null);
}

async function share(): Promise<void> {
  const url = shareUrl();
  try {
    await navigator.clipboard.writeText(url);
    toast(t('linkCopied'));
  } catch {
    prompt(t('share'), url);
  }
}

export function toast(text: string): void {
  const el = h('div', { class: 'toast', role: 'status' }, text);
  document.body.appendChild(el);
  setTimeout(() => el.classList.add('out'), 1800);
  setTimeout(() => el.remove(), 2300);
}

export function openExport(): void {
  let tab: 'py' | 'qasm' = 'py';
  const code = h('code');
  const pre = h('pre', { class: 'code' }, code);
  const tabs = h('div', { class: 'seg' });
  const copyBtn = h('button', { class: 'pill' }, t('copy'));
  const dl = h('button', { class: 'pill ghost' }, t('download'));
  const text = () => (tab === 'py' ? toQiskit(store.s.circuit) : toQasm(store.s.circuit));
  const draw = () => {
    code.textContent = text();
    tabs.replaceChildren(
      h('button', { class: tab === 'py' ? 'on' : '', onclick: () => { tab = 'py'; draw(); } }, t('qiskit')),
      h('button', { class: tab === 'qasm' ? 'on' : '', onclick: () => { tab = 'qasm'; draw(); } }, t('qasm')));
  };
  copyBtn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text()); copyBtn.textContent = t('copied'); setTimeout(() => (copyBtn.textContent = t('copy')), 1400); } catch { /* clipboard blocked */ }
  });
  dl.addEventListener('click', () => {
    const blob = new Blob([text()], { type: 'text/plain' });
    const a = h('a', { href: URL.createObjectURL(blob), download: tab === 'py' ? 'circuit.py' : 'circuit.qasm' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  const dialog = h('dialog', { class: 'dialog', 'aria-label': t('exportTitle') },
    h('div', { class: 'dialog-head' }, h('h2', {}, t('exportTitle')), tabs,
      h('button', { class: 'icon-btn', 'aria-label': t('close'), onclick: () => dialog.close() }, '✕')),
    pre,
    h('div', { class: 'dialog-foot' }, dl, copyBtn));
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  document.body.appendChild(dialog);
  draw();
  dialog.showModal();
}
