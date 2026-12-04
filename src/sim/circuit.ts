// The circuit model: a list of columns, each column a list of operations on distinct qubits.
// Qubit order follows Qiskit: qubit 0 is the lowest bit of a basis index (the rightmost character).

export const MAX_QUBITS = 8;
export const MIN_QUBITS = 1;

export type SingleKind = 'H' | 'X' | 'Y' | 'Z' | 'S' | 'T' | 'RX' | 'RY' | 'RZ';
export type GateKind = SingleKind | 'SWAP' | 'M';

export const SINGLE_KINDS: readonly SingleKind[] = ['H', 'X', 'Y', 'Z', 'S', 'T', 'RX', 'RY', 'RZ'];
export const ROTATIONS: readonly GateKind[] = ['RX', 'RY', 'RZ'];

export interface Op {
  /** Stable id within a session: used by the UI to track selection and measurement branches. Not serialized. */
  id: string;
  kind: GateKind;
  /** One target for single-qubit gates and M, two for SWAP. */
  targets: number[];
  /** Control qubits: the gate acts only where all of them are 1. Not allowed on M. */
  controls: number[];
  /** Rotation angle in radians, for RX/RY/RZ. */
  angle?: number;
}

export interface Circuit {
  qubits: number;
  /** Columns may be empty while editing: an empty column is the identity. */
  cols: Op[][];
}

let nextId = 1;
export function newId(): string {
  return `op${nextId++}`;
}

export function makeOp(kind: GateKind, targets: number[], controls: number[] = [], angle?: number): Op {
  const op: Op = { id: newId(), kind, targets: [...targets], controls: [...controls] };
  if (isRotation(kind)) op.angle = angle ?? Math.PI / 2;
  return op;
}

export function isRotation(kind: GateKind): kind is 'RX' | 'RY' | 'RZ' {
  return kind === 'RX' || kind === 'RY' || kind === 'RZ';
}

/** All qubits an operation touches. */
export function opQubits(op: Op): number[] {
  return [...op.targets, ...op.controls];
}

/** The vertical span an operation occupies on the diagram (a control line crosses the wires in between). */
export function opSpan(op: Op): [number, number] {
  const qs = opQubits(op);
  return [Math.min(...qs), Math.max(...qs)];
}

export function emptyCircuit(qubits: number): Circuit {
  return { qubits, cols: [] };
}

export function cloneCircuit(c: Circuit): Circuit {
  return { qubits: c.qubits, cols: c.cols.map((col) => col.map((op) => ({ ...op, targets: [...op.targets], controls: [...op.controls] }))) };
}

/** Indices of columns that contain at least one operation, in order. These are the steps. */
export function activeColumns(c: Circuit): number[] {
  const out: number[] = [];
  c.cols.forEach((col, i) => {
    if (col.length > 0) out.push(i);
  });
  return out;
}

/** The structural check for one operation on its own. Returns an error key, or null. */
export function opProblem(op: Op, qubits: number): string | null {
  const qs = opQubits(op);
  if (qs.some((q) => !Number.isInteger(q) || q < 0 || q >= qubits)) return 'badQubit';
  if (new Set(qs).size !== qs.length) return 'repeatedQubit';
  if (op.kind === 'SWAP' ? op.targets.length !== 2 : op.targets.length !== 1) return 'badTargets';
  if (op.kind === 'M' && op.controls.length > 0) return 'controlledMeasure';
  if (isRotation(op.kind) && !Number.isFinite(op.angle)) return 'badAngle';
  return null;
}

/** Can `op` sit in column `col` next to the others (ignoring `ignoreId`)? Spans must not overlap. */
export function fitsInColumn(col: Op[], op: Op, ignoreId?: string): boolean {
  const [lo, hi] = opSpan(op);
  return col.every((other) => {
    if (other.id === ignoreId) return true;
    const [a, b] = opSpan(other);
    return hi < a || b < lo;
  });
}

export function validateCircuit(c: Circuit): string | null {
  if (!Number.isInteger(c.qubits) || c.qubits < MIN_QUBITS || c.qubits > MAX_QUBITS) return 'badQubitCount';
  for (const col of c.cols) {
    for (const op of col) {
      const p = opProblem(op, c.qubits);
      if (p) return p;
      if (!fitsInColumn(col, op, op.id)) return 'overlap';
    }
  }
  return null;
}

export function findOp(c: Circuit, id: string): { col: number; index: number; op: Op } | null {
  for (let i = 0; i < c.cols.length; i++) {
    const j = c.cols[i].findIndex((op) => op.id === id);
    if (j >= 0) return { col: i, index: j, op: c.cols[i][j] };
  }
  return null;
}

/** Drop trailing empty columns. */
export function trimCircuit(c: Circuit): Circuit {
  const cols = [...c.cols];
  while (cols.length && cols[cols.length - 1].length === 0) cols.pop();
  return { qubits: c.qubits, cols };
}

/** Remove every operation that touches a qubit >= n, and set the qubit count. */
export function resizeCircuit(c: Circuit, n: number): Circuit {
  const cols = c.cols.map((col) => col.filter((op) => opQubits(op).every((q) => q < n)));
  return trimCircuit({ qubits: n, cols });
}

export function hasMeasurements(c: Circuit): boolean {
  return c.cols.some((col) => col.some((op) => op.kind === 'M'));
}
