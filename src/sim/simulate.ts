// Running a circuit: step by step for the views, and exactly over all measurement branches for shots.

import { activeColumns, type Circuit, type Op } from './circuit';
import {
  applyMat2, applySwap, copyState, gateMatrix, probabilities, probOne, project, zeroState, type State,
} from './state';

export const EPS = 1e-12;

export function controlMask(op: Op): number {
  return op.controls.reduce((m, q) => m | (1 << q), 0);
}

/** Apply a unitary operation in place. Measurement is handled by the callers. */
export function applyUnitary(s: State, op: Op): void {
  const mask = controlMask(op);
  if (op.kind === 'SWAP') applySwap(s, op.targets[0], op.targets[1], mask);
  else if (op.kind !== 'M') applyMat2(s, gateMatrix(op.kind, op.angle), op.targets[0], mask);
}

export interface MeasureEvent {
  opId: string;
  qubit: number;
  /** Probabilities of 0 and 1 just before this measurement. */
  p0: number;
  p1: number;
  /** The branch the step view follows. */
  outcome: 0 | 1;
  /** True if the requested branch was impossible and the other one was taken. */
  forced: boolean;
}

export interface Run {
  /** Column indices that hold operations: step k applies column activeCols[k-1]. */
  activeCols: number[];
  /** states[0] = |0…0⟩, states[k] = after k steps. */
  states: State[];
  /** events[k] = measurements performed in step k (1-based; events[0] is empty). */
  events: MeasureEvent[][];
}

/** The outcome the step view follows if the user hasn't picked one: the likelier one, 0 on a tie. */
function defaultOutcome(p1: number): 0 | 1 {
  return p1 > 0.5 + 1e-9 ? 1 : 0;
}

/**
 * Run the circuit column by column. Measurements collapse the state onto one branch:
 * `choices[opId]` if given and possible, otherwise the likelier outcome.
 */
export function runCircuit(c: Circuit, choices: Record<string, 0 | 1> = {}): Run {
  const activeCols = activeColumns(c);
  let s = zeroState(c.qubits);
  const states: State[] = [copyState(s)];
  const events: MeasureEvent[][] = [[]];
  for (const ci of activeCols) {
    s = copyState(s);
    const ev: MeasureEvent[] = [];
    for (const op of c.cols[ci]) {
      if (op.kind !== 'M') {
        applyUnitary(s, op);
        continue;
      }
      const q = op.targets[0];
      const p1 = probOne(s, q);
      const p0 = 1 - p1;
      const wanted = choices[op.id] ?? defaultOutcome(p1);
      const possible = (wanted === 1 ? p1 : p0) > EPS;
      const outcome: 0 | 1 = possible ? wanted : wanted === 1 ? 0 : 1;
      project(s, q, outcome);
      ev.push({ opId: op.id, qubit: q, p0, p1, outcome, forced: !possible && op.id in choices });
    }
    states.push(s);
    events.push(ev);
  }
  return { activeCols, states, events };
}

// ---------------------------------------------------------------------------------------------
// Exact outcome distribution and shots

/**
 * Classical outcome of a run: bit k is the last measurement of qubit k, written as a string with
 * qubit 0 on the right. Qubits that are never measured show as '·'.
 * With no measurement gates at all, every qubit is measured at the end (like Qiskit's measure_all).
 */
export interface Distribution {
  /** Outcome keys in index order, with their exact probabilities (zero entries left out). */
  outcomes: { key: string; p: number }[];
  /** Which qubits get measured. */
  measured: boolean[];
  /** True when no measurement gate was placed and all qubits are read at the end. */
  implicit: boolean;
  /** True if the branch limit was hit: then outcomes are missing. */
  truncated: boolean;
}

const MAX_BRANCHES = 4096;

export function outcomeDistribution(c: Circuit): Distribution {
  const n = c.qubits;
  const ops = activeColumns(c).flatMap((ci) => c.cols[ci]);
  const anyM = ops.some((op) => op.kind === 'M');

  if (!anyM) {
    const s = zeroState(n);
    for (const op of ops) applyUnitary(s, op);
    const p = probabilities(s);
    const outcomes: { key: string; p: number }[] = [];
    p.forEach((pi, i) => {
      if (pi > EPS) outcomes.push({ key: i.toString(2).padStart(n, '0'), p: pi });
    });
    return { outcomes, measured: new Array(n).fill(true), implicit: true, truncated: false };
  }

  const measured = new Array(n).fill(false);
  for (const op of ops) if (op.kind === 'M') measured[op.targets[0]] = true;

  // Each branch: its weight, its (normalized) state and the classical bits so far.
  type Branch = { w: number; s: State; bits: number };
  let branches: Branch[] = [{ w: 1, s: zeroState(n), bits: 0 }];
  let truncated = false;
  for (const op of ops) {
    if (op.kind !== 'M') {
      for (const b of branches) applyUnitary(b.s, op);
      continue;
    }
    const q = op.targets[0];
    const next: Branch[] = [];
    for (const b of branches) {
      const p1 = probOne(b.s, q);
      for (const outcome of [0, 1] as const) {
        const p = outcome ? p1 : 1 - p1;
        if (p <= EPS) continue;
        const s = copyState(b.s);
        project(s, q, outcome);
        const bits = outcome ? b.bits | (1 << q) : b.bits & ~(1 << q);
        next.push({ w: b.w * p, s, bits });
      }
    }
    branches = mergeBranches(next);
    if (branches.length > MAX_BRANCHES) {
      truncated = true;
      break;
    }
  }
  const byBits = new Map<number, number>();
  if (!truncated) for (const b of branches) byBits.set(b.bits, (byBits.get(b.bits) ?? 0) + b.w);
  const outcomes = [...byBits.entries()]
    .sort((a, b) => a[0] - b[0])
    .filter(([, p]) => p > EPS)
    .map(([bits, p]) => ({ key: outcomeKey(bits, measured), p }));
  return { outcomes, measured, implicit: false, truncated };
}

/** Branches with the same classical record and the same state can be merged (common after re-measuring). */
function mergeBranches<T extends { w: number; s: State; bits: number }>(bs: T[]): T[] {
  if (bs.length < 64) return bs;
  const out: T[] = [];
  for (const b of bs) {
    const same = out.find((o) => o.bits === b.bits && sameState(o.s, b.s));
    if (same) same.w += b.w;
    else out.push(b);
  }
  return out;
}

function sameState(a: State, b: State): boolean {
  for (let i = 0; i < a.re.length; i++) {
    if (Math.abs(a.re[i] - b.re[i]) > 1e-9 || Math.abs(a.im[i] - b.im[i]) > 1e-9) return false;
  }
  return true;
}

export function outcomeKey(bits: number, measured: boolean[]): string {
  let k = '';
  for (let q = measured.length - 1; q >= 0; q--) k += measured[q] ? ((bits >> q) & 1 ? '1' : '0') : '·';
  return k;
}

/** A small seedable generator (mulberry32), so tests and shared links can be reproducible. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Draw `shots` outcomes from an exact distribution. */
export function sample(d: Distribution, shots: number, random: () => number = Math.random): Map<string, number> {
  const counts = new Map<string, number>();
  const cum: number[] = [];
  let t = 0;
  for (const o of d.outcomes) cum.push((t += o.p));
  for (let k = 0; k < shots; k++) {
    const r = random() * t;
    let lo = 0, hi = cum.length - 1; // first index with cum > r
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] > r) hi = mid;
      else lo = mid + 1;
    }
    const key = d.outcomes[lo].key;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}
