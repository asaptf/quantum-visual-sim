// One plain-language sentence (or two) for each step.

import { t } from '../i18n';
import { isRotation, type Op } from '../sim/circuit';
import { fmtAngle, ket, pct } from './format';
import { store } from './store';

const qn = (qs: number[]) => qs.map((q) => `q${q}`).join(', ');

function list(kets: string[]): string {
  return kets.length > 4 ? kets.slice(0, 4).join(' ') + ' …' : kets.join(' ');
}

/** Short label of a column for the scrubber: "H·H", "CX", "RY", "M". */
export function columnLabel(col: Op[]): string {
  const names = col.map((op) => {
    if (op.kind === 'SWAP') return op.controls.length ? 'CSWAP' : 'SWAP';
    if (op.kind === 'M') return 'M';
    return 'C'.repeat(Math.min(op.controls.length, 2)) + op.kind;
  });
  const uniq = [...new Set(names)];
  if (uniq.length === 1 && names.length > 1) return names.length <= 3 ? names.join('·') : `${uniq[0]}×${names.length}`;
  return uniq.join('·');
}

export function caption(step: number): string {
  const c = store.s.circuit;
  if (c.cols.length === 0) return t('capEmpty');
  if (step === 0) return t('capStart', { ket: ket(0, c.qubits) });
  const col = c.cols[step - 1];
  const run = store.run();
  const events = new Map(run.events[step].map((e) => [e.opId, e]));
  const parts: string[] = [];

  // Plain gates of one kind are described together
  const plain = new Map<string, number[]>();
  for (const op of col) {
    if (op.controls.length === 0 && !isRotation(op.kind) && op.kind !== 'SWAP' && op.kind !== 'M') {
      plain.set(op.kind, [...(plain.get(op.kind) ?? []), op.targets[0]]);
    }
  }
  for (const [kind, qs] of plain) parts.push(t(`cap${kind}` as 'capH', { q: qn(qs) }));

  // Several measurements in one column read as one result, highest qubit first (as in the histogram).
  const ms = col.filter((op) => op.kind === 'M').map((op) => events.get(op.id)!).sort((a, b) => b.qubit - a.qubit);
  if (ms.length > 1) {
    const qs = ms.map((e) => e.qubit);
    const range = qs.every((q, i) => i === 0 || q === qs[i - 1] - 1) ? `q${qs[0]}…q${qs[qs.length - 1]}` : qn(qs);
    const sure = ms.every((e) => (e.outcome ? e.p1 : e.p0) > 0.999);
    parts.push(t('capMany', { q: range, bits: ms.map((e) => e.outcome).join('') }) + ' ' + t(sure ? 'capManySure' : 'capManyPick'));
  }
  for (const op of col) {
    if (op.kind === 'M' && ms.length > 1) continue;
    if (op.kind === 'M') {
      const e = events.get(op.id)!;
      parts.push(t('capM', { q: `q${op.targets[0]}`, p0: pct(e.p0), p1: pct(e.p1), o: e.outcome }));
    } else if (op.kind === 'SWAP') {
      const sw = t('capSwap', { a: `q${op.targets[0]}`, b: `q${op.targets[1]}` });
      parts.push(op.controls.length ? `${sw.replace(/\.$/, '')} (${qn(op.controls)} = 1).` : sw);
    } else if (op.controls.length) {
      const g = isRotation(op.kind) ? `${op.kind}(${fmtAngle(op.angle ?? 0)})` : op.kind;
      parts.push(t('capCtrl', { gate: g, q: `q${op.targets[0]}`, c: qn(op.controls) }));
    } else if (isRotation(op.kind)) {
      parts.push(op.kind === 'RZ'
        ? t('capRZ', { angle: fmtAngle(op.angle ?? 0), q: `q${op.targets[0]}` })
        : t('capR', { gate: op.kind, angle: fmtAngle(op.angle ?? 0), q: `q${op.targets[0]}` }));
    }
  }

  const flows = store.flows();
  if (!flows) {
    // Too many qubits to follow single paths, but we can still say when they cancel.
    const live = (v: { re: Float64Array; im: Float64Array }) => {
      let k = 0, best = 0, bp = 0;
      for (let i = 0; i < v.re.length; i++) { const p = v.re[i] ** 2 + v.im[i] ** 2; if (p > 1e-12) k++; if (p > bp) { bp = p; best = i; } }
      return { k, best, bp };
    };
    const before = live(run.states[step - 1]), after = live(run.states[step]);
    if (!col.some((op) => op.kind === 'M') && after.k < before.k) {
      parts.push(t('capMerge', { left: after.k, all: run.states[step].re.length }));
      if (step === c.cols.length && after.bp > 0.999) parts.push(t('capCertain', { ket: ket(after.best, c.qubits) }));
    }
  }
  if (flows) {
    const nodes = flows[step - 1].nodes;
    const n = c.qubits;
    const cancelled = nodes.filter((x) => x.kind === 'cancelled').map((x) => ket(x.index, n));
    const agree = nodes.filter((x) => x.kind === 'constructive').map((x) => ket(x.index, n));
    const partial = nodes.filter((x) => x.kind === 'partial').map((x) => ket(x.index, n));
    if (cancelled.length) parts.push(t('capCancel', { kets: list(cancelled) }));
    if (agree.length && cancelled.length) parts.push(t('capAgree', { kets: list(agree) }));
    if (!cancelled.length && partial.length && partial.length <= 4) parts.push(t('capPartial', { kets: list(partial) }));
    const total = c.cols.length;
    const v = run.states[step];
    if (step === total && cancelled.length) {
      let best = -1, bp = 0;
      for (let i = 0; i < v.re.length; i++) { const p = v.re[i] ** 2 + v.im[i] ** 2; if (p > bp) { bp = p; best = i; } }
      if (bp > 0.999) parts.push(t('capCertain', { ket: ket(best, n) }));
    }
  }
  return parts.join(' ');
}
