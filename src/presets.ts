// Circuits from the book. Each one follows the book's code (Qiskit qubit order).

import { makeOp, type Circuit, type GateKind, type Op } from './sim/circuit';

const PI = Math.PI;

type Spec = [GateKind, number | number[], number[]?, number?];

function op([kind, t, controls, angle]: Spec): Op {
  return makeOp(kind, Array.isArray(t) ? t : [t], controls ?? [], angle);
}

/** Build a circuit from columns of compact specs. */
export function build(qubits: number, cols: Spec[][]): Circuit {
  return { qubits, cols: cols.map((col) => col.map(op)) };
}

const all = (n: number, kind: GateKind): Spec[] => Array.from({ length: n }, (_, q) => [kind, q] as Spec);

export interface Preset {
  id: string;
  /** Book chapter the circuit comes from. */
  chapter: number;
  make: () => Circuit;
}

export const PRESETS: Preset[] = [
  // Chapter 7: two H in a row. The two paths to |1⟩ cancel.
  { id: 'twoH', chapter: 7, make: () => build(1, [[['H', 0]], [['H', 0]]]) },
  // Chapter 7: the Mach–Zehnder interferometer, H · phase · H. P(0) = cos²(φ/2).
  { id: 'interferometer', chapter: 7, make: () => build(1, [[['H', 0]], [['RZ', 0, [], PI / 3]], [['H', 0]]]) },
  // Chapter 6: the Bell pair.
  { id: 'bell', chapter: 6, make: () => build(2, [[['H', 0]], [['X', 1, [0]]]]) },
  // Chapter 6: GHZ on three qubits.
  { id: 'ghz', chapter: 6, make: () => build(3, [[['H', 0]], [['X', 1, [0]]], [['X', 2, [1]]]]) },
  // Chapter 7: the Elitzur–Vaidman bomb tester. A measurement in the middle destroys interference.
  { id: 'bomb', chapter: 7, make: () => build(1, [[['H', 0]], [['M', 0]], [['H', 0]], [['M', 0]]]) },
  // Chapter 7.4: 32 equal paths, Z marks the secret 10110 (qubit 0 is the rightmost bit), H brings
  // every path back: all wrong answers cancel and one measurement reads all five bits.
  {
    id: 'paths32', chapter: 7,
    make: () => build(5, [[['H', 0], ['H', 1], ['H', 2], ['H', 3], ['H', 4]], [['Z', 1], ['Z', 2], ['Z', 4]],
      [['H', 0], ['H', 1], ['H', 2], ['H', 3], ['H', 4]]]),
  },
  // Chapter 8: Deutsch–Jozsa on 4 bits with the balanced oracle f(x) = x0 ⊕ x2 ⊕ x3; qubit 4 is the answer qubit.
  {
    id: 'deutschJozsa', chapter: 8,
    make: () => build(5, [
      [['X', 4]],
      all(5, 'H'),
      [['X', 4, [0]]], [['X', 4, [2]]], [['X', 4, [3]]],
      all(4, 'H'),
      all(4, 'M'),
    ]),
  },
  // Chapter 8: Bernstein–Vazirani with the book's secret 101101; qubit 6 is the answer qubit.
  {
    id: 'bernsteinVazirani', chapter: 8,
    make: () => {
      const secret = '101101';
      const n = secret.length;
      const oracle: Spec[][] = [];
      [...secret].reverse().forEach((bit, i) => { if (bit === '1') oracle.push([['X', n, [i]]]); });
      return build(n + 1, [[['X', n]], all(n + 1, 'H'), ...oracle, all(n, 'H'), all(n, 'M')]);
    },
  },
  // Chapter 9: Grover on two qubits, looking for |11⟩. One iteration finds it with certainty.
  {
    id: 'grover2', chapter: 9,
    make: () => build(2, [
      all(2, 'H'),
      [['Z', 1, [0]]],                 // oracle: a minus on |11⟩
      all(2, 'H'), all(2, 'Z'), [['Z', 1, [0]]], all(2, 'H'), // diffuser
    ]),
  },
  // Chapter 9 / 21: Grover on three qubits, looking for |101⟩, two iterations (P ≈ 0.945).
  {
    id: 'grover3', chapter: 9,
    make: () => {
      const iteration: Spec[][] = [
        [['X', 1]], [['Z', 2, [0, 1]]], [['X', 1]],          // oracle: a minus on |101⟩
        all(3, 'H'), all(3, 'X'), [['Z', 2, [0, 1]]], all(3, 'X'), all(3, 'H'), // reflection about the mean
      ];
      return build(3, [all(3, 'H'), ...iteration, ...iteration]);
    },
  },
  // Chapter 10: the QFT on three qubits finds a period. Input x ∈ {1, 5} (period 4) → peaks at 0, 2, 4, 6.
  {
    id: 'qft3', chapter: 10,
    make: () => build(3, [
      [['X', 0], ['H', 2]],
      // QFT, as Qiskit's QFTGate: H on the top qubit, controlled phases, then reverse the order with SWAP
      [['H', 2]], [['S', 1, [2]]], [['T', 0, [2]]],
      [['H', 1]], [['S', 0, [1]]],
      [['H', 0]],
      [['SWAP', [0, 2]]],
    ]),
  },
  // Chapter 6: teleportation. Qubit 0 carries RY(2π/3)|0⟩ to qubit 2. The corrections are controlled
  // by the measured qubits, which is the same as acting on the classical results.
  {
    id: 'teleport', chapter: 6,
    make: () => build(3, [
      [['RY', 0, [], (2 * PI) / 3], ['H', 1]],
      [['X', 2, [1]]],
      [['X', 1, [0]]],
      [['H', 0]],
      [['M', 0], ['M', 1]],
      [['X', 2, [1]]],
      [['Z', 2, [0]]],
    ]),
  },
];

export function presetById(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id);
}
