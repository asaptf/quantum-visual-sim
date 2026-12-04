import { en } from './en';
import { ru } from './ru';
import { es } from './es';

export type Lang = 'en' | 'ru' | 'es';
export const LANGS: Lang[] = ['en', 'ru', 'es'];
export type Dict = typeof en;
export type Key = keyof Dict;

const DICTS: Record<Lang, Dict> = { en, ru, es };

let current: Lang = 'en';

export function setLang(l: Lang): void {
  current = l;
  document.documentElement.lang = l;
}
export function getLang(): Lang {
  return current;
}

/** Translate a key; `{name}` placeholders are filled from `vars`. */
export function t(key: Key, vars: Record<string, string | number> = {}): string {
  const s = DICTS[current][key] ?? en[key];
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/** Pick the starting language: saved choice, then the browser's languages, then English. */
export function detectLang(): Lang {
  let saved: string | null = null;
  try { saved = localStorage.getItem('lang'); } catch { /* storage blocked: fall back to the browser language */ }
  if (saved && (LANGS as string[]).includes(saved)) return saved as Lang;
  for (const l of navigator.languages ?? [navigator.language]) {
    const code = l.slice(0, 2).toLowerCase();
    if ((LANGS as string[]).includes(code)) return code as Lang;
  }
  return 'en';
}

/** Numbers with the decimal separator of the language. */
export function num(x: number, digits = 2): string {
  const s = x.toFixed(digits);
  return current === 'en' ? s : s.replace('.', ',');
}

export const BOOK: Record<Lang, { title: string; url: string }> = {
  en: { title: 'Not Faster, Just Different', url: 'https://www.amazon.com/dp/B0HTKGCNWL' },
  ru: { title: 'Не быстрее, а иначе', url: 'https://play.google.com/store/books/details?id=DDI3EgAAQBAJ' },
  es: { title: 'No más rápido, sino distinto', url: 'https://www.amazon.es/dp/B0HTKPNNJ3' },
};
