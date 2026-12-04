// A state vector of n qubits: 2^n complex amplitudes, stored as two Float64Arrays.
// Index i is a basis state; bit k of i is the value of qubit k (qubit 0 = lowest bit, as in Qiskit).

import type { GateKind } from './circuit';

export interface State {
  n: number;
  re: Float64Array;
  im: Float64Array;
}

export function zeroState(n: number): State {
  const size = 1 << n;
  const s: State = { n, re: new Float64Array(size), im: new Float64Array(size) };
  s.re[0] = 1;
  return s;
}

export function basisState(n: number, index: number): State {
  const size = 1 << n;
  const s: State = { n, re: new Float64Array(size), im: new Float64Array(size) };
  s.re[index] = 1;
  return s;
}

export function copyState(s: State): State {
  return { n: s.n, re: new Float64Array(s.re), im: new Float64Array(s.im) };
}

export function probabilities(s: State): Float64Array {
  const p = new Float64Array(s.re.length);
  for (let i = 0; i < p.length; i++) p[i] = s.re[i] * s.re[i] + s.im[i] * s.im[i];
  return p;
}

export function norm2(s: State): number {
  let t = 0;
  for (let i = 0; i < s.re.length; i++) t += s.re[i] * s.re[i] + s.im[i] * s.im[i];
  return t;
}

/** A 2×2 complex matrix [[a, b], [c, d]] as [aRe, aIm, bRe, bIm, cRe, cIm, dRe, dIm]. */
export type Mat2 = readonly [number, number, number, number, number, number, number, number];

const R = Math.SQRT1_2;

export function gateMatrix(kind: GateKind, angle = 0): Mat2 {
  const c = Math.cos(angle / 2);
  const s = Math.sin(angle / 2);
  switch (kind) {
    case 'H':
      return [R, 0, R, 0, R, 0, -R, 0];
    case 'X':
      return [0, 0, 1, 0, 1, 0, 0, 0];
    case 'Y':
      return [0, 0, 0, -1, 0, 1, 0, 0];
    case 'Z':
      return [1, 0, 0, 0, 0, 0, -1, 0];
    case 'S':
      return [1, 0, 0, 0, 0, 0, 0, 1];
    case 'T':
      return [1, 0, 0, 0, 0, 0, R, R];
    case 'RX': // [[cos, −i·sin], [−i·sin, cos]]
      return [c, 0, 0, -s, 0, -s, c, 0];
    case 'RY': // [[cos, −sin], [sin, cos]]
      return [c, 0, -s, 0, s, 0, c, 0];
    case 'RZ': // diag(e^{−iθ/2}, e^{iθ/2})
      return [c, -s, 0, 0, 0, 0, c, s];
    default:
      throw new Error(`no 2×2 matrix for ${kind}`);
  }
}

/** Apply a 2×2 gate to `target`, only on basis states where every bit of `controlMask` is 1. In place. */
export function applyMat2(s: State, m: Mat2, target: number, controlMask = 0): void {
  const bit = 1 << target;
  const [ar, ai, br, bi, cr, ci, dr, di] = m;
  const { re, im } = s;
  for (let i = 0; i < re.length; i++) {
    if (i & bit || (i & controlMask) !== controlMask) continue;
    const j = i | bit;
    const x0r = re[i], x0i = im[i], x1r = re[j], x1i = im[j];
    re[i] = ar * x0r - ai * x0i + br * x1r - bi * x1i;
    im[i] = ar * x0i + ai * x0r + br * x1i + bi * x1r;
    re[j] = cr * x0r - ci * x0i + dr * x1r - di * x1i;
    im[j] = cr * x0i + ci * x0r + dr * x1i + di * x1r;
  }
}

/** Swap qubits a and b (where every control bit is 1). In place. */
export function applySwap(s: State, a: number, b: number, controlMask = 0): void {
  const ba = 1 << a, bb = 1 << b;
  const { re, im } = s;
  for (let i = 0; i < re.length; i++) {
    // visit each pair once: the index where a = 1 and b = 0
    if (!(i & ba) || i & bb || (i & controlMask) !== controlMask) continue;
    const j = (i & ~ba) | bb;
    const tr = re[i], ti = im[i];
    re[i] = re[j]; im[i] = im[j];
    re[j] = tr; im[j] = ti;
  }
}

/** Probability that qubit q reads 1. */
export function probOne(s: State, q: number): number {
  const bit = 1 << q;
  let p = 0;
  for (let i = 0; i < s.re.length; i++) if (i & bit) p += s.re[i] * s.re[i] + s.im[i] * s.im[i];
  return p;
}

/**
 * Project qubit q onto `outcome` and, if `renormalize`, rescale to unit length.
 * Returns the probability of that outcome (before projection).
 */
export function project(s: State, q: number, outcome: 0 | 1, renormalize = true): number {
  const bit = 1 << q;
  const p1 = probOne(s, q);
  const p = outcome ? p1 : 1 - p1;
  const k = renormalize && p > 0 ? 1 / Math.sqrt(p) : 1;
  for (let i = 0; i < s.re.length; i++) {
    const keep = ((i & bit) !== 0) === (outcome === 1);
    s.re[i] = keep ? s.re[i] * k : 0;
    s.im[i] = keep ? s.im[i] * k : 0;
  }
  return p;
}

/** Bitstring of a basis index with qubit 0 on the right, as Qiskit prints it. */
export function bitstring(index: number, n: number): string {
  return index.toString(2).padStart(n, '0');
}

/** The reduced state of one qubit as a Bloch vector. |r| = 1 for a pure qubit, < 1 when it is entangled. */
export function blochVector(s: State, q: number): { x: number; y: number; z: number; r: number } {
  const bit = 1 << q;
  let p0 = 0, p1 = 0, cr = 0, ci = 0; // ρ01 = Σ a_i · conj(a_{i|bit}) over i with bit q = 0
  for (let i = 0; i < s.re.length; i++) {
    const pr = s.re[i] * s.re[i] + s.im[i] * s.im[i];
    if (i & bit) {
      p1 += pr;
      continue;
    }
    p0 += pr;
    const j = i | bit;
    cr += s.re[i] * s.re[j] + s.im[i] * s.im[j];
    ci += s.im[i] * s.re[j] - s.re[i] * s.im[j];
  }
  const x = 2 * cr, y = -2 * ci, z = p0 - p1;
  return { x, y, z, r: Math.sqrt(x * x + y * y + z * z) };
}
