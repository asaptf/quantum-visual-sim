// Interference as paths. Every step maps basis state i to basis state j with a complex weight T[j][i].
// The amplitude that reaches j is the sum of what arrives along every edge i → j:
//     ψ'[j] = Σ_i T[j][i] · ψ[i]
// When the arrows point the same way the paths add up; when they point opposite ways they cancel.
// Over the whole circuit the final amplitude is a sum over complete paths of products of weights.

import type { Circuit } from './circuit';
import { applyUnitary, type Run } from './simulate';
import { basisState, project } from './state';

export const PATHS_MAX_QUBITS = 3;
const EPS = 1e-9;

export type NodeKind = 'empty' | 'single' | 'constructive' | 'partial' | 'cancelled';

export interface Edge {
  from: number;
  to: number;
  /** The amplitude carried along this edge: T[to][from] · ψ[from]. */
  re: number;
  im: number;
}

export interface FlowNode {
  index: number;
  /** The sum of incoming edges: the new amplitude. */
  re: number;
  im: number;
  /** |sum| and the sum of |edge|: their ratio says how much the incoming paths agreed. */
  mag: number;
  sumMag: number;
  incoming: number;
  kind: NodeKind;
}

export interface StepFlow {
  /** 1-based step number. */
  step: number;
  dim: number;
  /** Row-major transfer matrix: T[to * dim + from]. Includes measurement projection and renormalization. */
  tRe: Float64Array;
  tIm: Float64Array;
  edges: Edge[];
  nodes: FlowNode[];
}

export function classify(incoming: number, mag: number, sumMag: number): NodeKind {
  if (incoming === 0) return 'empty';
  if (incoming === 1) return 'single';
  // Cancelled means the arrows really oppose: a tiny sum of tiny arrows that agree is still constructive.
  if (mag < 1e-7 && mag < 1e-3 * sumMag) return 'cancelled';
  return mag / sumMag > 0.999 ? 'constructive' : 'partial';
}

/** Transfer matrices and edge flows for every step of a run. */
export function stepFlows(c: Circuit, run: Run): StepFlow[] {
  const n = c.qubits;
  const dim = 1 << n;
  const flows: StepFlow[] = [];
  run.activeCols.forEach((ci, k) => {
    const step = k + 1;
    const prev = run.states[k];
    const outcomes = new Map(run.events[step].map((e) => [e.opId, e.outcome]));
    const tRe = new Float64Array(dim * dim);
    const tIm = new Float64Array(dim * dim);
    for (let i = 0; i < dim; i++) {
      const v = basisState(n, i);
      for (const op of c.cols[ci]) {
        if (op.kind === 'M') project(v, op.targets[0], outcomes.get(op.id) ?? 0, false);
        else applyUnitary(v, op);
      }
      for (let j = 0; j < dim; j++) {
        tRe[j * dim + i] = v.re[j];
        tIm[j * dim + i] = v.im[j];
      }
    }
    // A measurement keeps one branch: rescale so the result is a unit vector again.
    let p = 0;
    for (let j = 0; j < dim; j++) {
      let sr = 0, si = 0;
      for (let i = 0; i < dim; i++) {
        const a = tRe[j * dim + i], b = tIm[j * dim + i];
        sr += a * prev.re[i] - b * prev.im[i];
        si += a * prev.im[i] + b * prev.re[i];
      }
      p += sr * sr + si * si;
    }
    const scale = p > 0 ? 1 / Math.sqrt(p) : 1;
    if (scale !== 1) for (let x = 0; x < tRe.length; x++) { tRe[x] *= scale; tIm[x] *= scale; }

    const edges: Edge[] = [];
    const nodes: FlowNode[] = [];
    for (let j = 0; j < dim; j++) {
      let re = 0, im = 0, sumMag = 0, incoming = 0;
      for (let i = 0; i < dim; i++) {
        const a = tRe[j * dim + i], b = tIm[j * dim + i];
        const er = a * prev.re[i] - b * prev.im[i];
        const ei = a * prev.im[i] + b * prev.re[i];
        const m = Math.hypot(er, ei);
        if (m < EPS) continue;
        edges.push({ from: i, to: j, re: er, im: ei });
        re += er; im += ei; sumMag += m; incoming++;
      }
      const mag = Math.hypot(re, im);
      nodes.push({ index: j, re, im, mag, sumMag, incoming, kind: classify(incoming, mag, sumMag) });
    }
    flows.push({ step, dim, tRe, tIm, edges, nodes });
  });
  return flows;
}

export interface FullPath {
  /** Basis states visited: nodes[0] = 0 (the start), nodes[k] = state after step k. */
  nodes: number[];
  re: number;
  im: number;
}

/**
 * All complete paths from |0…0⟩ to `target` after `steps` steps, each with its amplitude
 * (the product of the weights along it). Their sum is the final amplitude of `target`.
 * Returns only the count when there are more than `limit` paths.
 */
export function pathsTo(flows: StepFlow[], steps: number, target: number, limit = 64): { count: number; paths: FullPath[] | null } {
  if (steps === 0) return { count: target === 0 ? 1 : 0, paths: target === 0 ? [{ nodes: [0], re: 1, im: 0 }] : null };
  const dim = flows[0].dim;
  const nz = (f: StepFlow, j: number, i: number) => Math.hypot(f.tRe[j * dim + i], f.tIm[j * dim + i]) > EPS;
  // count[k][j]: number of paths from the start to node j after k steps
  const count: number[][] = [Array.from({ length: dim }, (_, i) => (i === 0 ? 1 : 0))];
  for (let k = 1; k <= steps; k++) {
    const f = flows[k - 1];
    const row = new Array(dim).fill(0);
    for (let j = 0; j < dim; j++) for (let i = 0; i < dim; i++) if (count[k - 1][i] && nz(f, j, i)) row[j] += count[k - 1][i];
    count.push(row);
  }
  const total = count[steps][target];
  if (total === 0 || total > limit) return { count: total, paths: total === 0 ? [] : null };

  const paths: FullPath[] = [];
  const walk = (k: number, j: number, suffix: number[], re: number, im: number) => {
    if (k === 0) {
      paths.push({ nodes: [j, ...suffix], re, im });
      return;
    }
    const f = flows[k - 1];
    for (let i = 0; i < dim; i++) {
      if (!count[k - 1][i] || !nz(f, j, i)) continue;
      const a = f.tRe[j * dim + i], b = f.tIm[j * dim + i];
      walk(k - 1, i, [j, ...suffix], a * re - b * im, a * im + b * re);
    }
  };
  walk(steps, target, [], 1, 0);
  return { count: total, paths };
}
