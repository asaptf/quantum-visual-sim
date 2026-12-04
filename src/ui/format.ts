// Phase colours and number formatting shared by the views.

import { num } from '../i18n';

/**
 * Phase → colour on a cyclic ring: 0 indigo-violet, π/2 teal, π amber, 3π/2 rose.
 * So a plus amplitude is indigo and a minus is amber: the book's two colours.
 */
export function phaseColor(re: number, im: number, alpha = 1, dark = false): string {
  let ph = Math.atan2(im, re);
  if (ph < 0) ph += 2 * Math.PI;
  const hue = 278 - (ph * 180) / Math.PI;
  const lift = Math.max(0, Math.cos(ph - Math.PI)); // amber reads better a little lighter
  const L = dark ? 0.78 + 0.08 * lift : 0.55 + 0.17 * lift;
  const C = dark ? 0.13 : 0.16;
  return `oklch(${L.toFixed(3)} ${C} ${hue.toFixed(1)} / ${alpha})`;
}

/** A complex number for people: "0.5", "−0.354i", "0.5 − 0.5i". */
export function fmtComplex(re: number, im: number, digits = 3): string {
  const r = (x: number) => {
    const s = num(Math.abs(x), digits).replace(/[.,]?0+$/, '');
    return s === '' ? '0' : s;
  };
  const tiny = 0.5 * 10 ** -digits;
  const sign = (x: number) => (x < 0 ? '−' : '');
  if (Math.abs(im) < tiny && Math.abs(re) < tiny) return '0';
  if (Math.abs(im) < tiny) return sign(re) + r(re);
  if (Math.abs(re) < tiny) return `${sign(im)}${r(im)}i`;
  return `${sign(re)}${r(re)} ${im < 0 ? '−' : '+'} ${r(im)}i`;
}

/** A signed real part for the ledger: "+0.25", "−0.25". */
export function fmtSigned(re: number, im: number): string {
  const s = fmtComplex(re, im, 3);
  if (s.startsWith('−')) return s;
  return Math.abs(im) > 5e-4 && Math.abs(re) > 5e-4 ? `+(${s})` : `+${s}`;
}

export function pct(p: number): string {
  if (p > 0 && p < 0.001) return '<0.1%';
  const v = p * 100;
  const r1 = Math.round(v * 10) / 10;
  return (v >= 10 || Number.isInteger(r1) ? num(Math.round(v), 0) : num(r1, 1)) + '%';
}

export function degrees(re: number, im: number): string {
  let d = (Math.atan2(im, re) * 180) / Math.PI;
  if (Math.abs(d) < 0.05) d = 0;
  return `${num(d, Math.abs(d - Math.round(d)) < 0.05 ? 0 : 1)}°`;
}

/** An angle in radians as a fraction of π where possible: "π/2", "2π/3", "1.20". */
export function fmtAngle(a: number): string {
  for (const den of [1, 2, 3, 4, 6, 8, 12, 16]) {
    const n = Math.round((a / Math.PI) * den);
    if (Math.abs((n * Math.PI) / den - a) < 1e-6) {
      if (n === 0) return '0';
      const top = n === 1 ? 'π' : n === -1 ? '−π' : `${n < 0 ? '−' : ''}${Math.abs(n)}π`;
      return den === 1 ? top : `${top}/${den}`;
    }
  }
  return num(a, 2);
}

/** Parse an angle typed by a person: "pi/4", "π/2", "-3pi/4", "1.2", "45°". */
export function parseAngle(text: string): number | null {
  const s = text.trim().toLowerCase().replace(/\s+/g, '').replace(/π/g, 'pi').replace(/−/g, '-').replace(',', '.');
  if (!s) return null;
  let m = /^(-?\d*\.?\d*)°$/.exec(s);
  if (m && m[1] !== '' && m[1] !== '-') return (Number(m[1]) * Math.PI) / 180;
  m = /^(-?)(\d*\.?\d*)\*?pi(?:\/(\d*\.?\d+))?$/.exec(s);
  if (m) {
    const k = m[2] === '' ? 1 : Number(m[2]);
    const d = m[3] ? Number(m[3]) : 1;
    if (!Number.isFinite(k) || !Number.isFinite(d) || d === 0) return null;
    return ((m[1] ? -1 : 1) * k * Math.PI) / d;
  }
  if (/^-?\d*\.?\d+$/.test(s)) return Number(s);
  return null;
}

export function ket(index: number, n: number): string {
  return `|${index.toString(2).padStart(n, '0')}⟩`;
}
