// Pure editing operations on a circuit. Each returns a new circuit, or null if the edit is impossible.

import {
  cloneCircuit, findOp, fitsInColumn, makeOp, opProblem, opQubits, opSpan, type Circuit, type Op,
} from './sim/circuit';

export type Tool = 'H' | 'X' | 'Y' | 'Z' | 'S' | 'T' | 'RX' | 'RY' | 'RZ' | 'CNOT' | 'CZ' | 'SWAP' | 'M' | 'CTRL';

/** What part of an operation is being dragged: the whole op, or one of its qubits. */
export type Part = { kind: 'body'; grabQ: number } | { kind: 'qubit'; q: number };

function ensureCols(c: Circuit, upto: number): void {
  while (c.cols.length <= upto) c.cols.push([]);
}

/** Put `op` into column `col`; if it doesn't fit there, insert a fresh column at `col`. */
export function insertOp(c: Circuit, op: Op, col: number): Circuit {
  const next = cloneCircuit(c);
  ensureCols(next, col);
  if (fitsInColumn(next.cols[col], op)) next.cols[col].push(op);
  else next.cols.splice(col, 0, [op]);
  return compact(next);
}

/** Empty columns close up: a circuit is always a dense list of steps. */
export function compact(c: Circuit): Circuit {
  return { qubits: c.qubits, cols: c.cols.filter((col) => col.length > 0) };
}

/** The second qubit for a two-qubit tool dropped on wire q: the one below, or above on the last wire. */
function partner(q: number, n: number): number {
  return q + 1 < n ? q + 1 : q - 1;
}

export function newOpForTool(tool: Exclude<Tool, 'CTRL'>, q: number, n: number): Op | null {
  switch (tool) {
    case 'CNOT':
      return n < 2 ? null : makeOp('X', [partner(q, n)], [q]);
    case 'CZ':
      return n < 2 ? null : makeOp('Z', [partner(q, n)], [q]);
    case 'SWAP':
      return n < 2 ? null : makeOp('SWAP', [q, partner(q, n)].sort((a, b) => a - b));
    default:
      return makeOp(tool, [q]);
  }
}

/** Drop a tool from the dock onto (col, q). */
export function placeTool(c: Circuit, tool: Tool, col: number, q: number): { circuit: Circuit; id: string } | null {
  if (q < 0 || q >= c.qubits || col < 0) return null;
  if (tool === 'CTRL') return addControl(c, col, q);
  const op = newOpForTool(tool, q, c.qubits);
  if (!op) return null;
  return { circuit: insertOp(c, op, col), id: op.id };
}

/** Add a control on wire q to the nearest gate in column col that can take it. */
export function addControl(c: Circuit, col: number, q: number): { circuit: Circuit; id: string } | null {
  const column = c.cols[col] ?? [];
  const candidates = column
    .filter((op) => op.kind !== 'M' && !opQubits(op).includes(q))
    .map((op) => ({ op, dist: Math.min(...opQubits(op).map((x) => Math.abs(x - q))) }))
    .sort((a, b) => a.dist - b.dist);
  for (const { op } of candidates) {
    const grown: Op = { ...op, controls: [...op.controls, q].sort((a, b) => a - b), targets: [...op.targets] };
    if (fitsInColumn(column, grown, op.id)) {
      const next = cloneCircuit(c);
      const i = next.cols[col].findIndex((o) => o.id === op.id);
      next.cols[col][i] = grown;
      return { circuit: next, id: op.id };
    }
  }
  return null;
}

/** Move an operation (or one of its qubits) to column `col`, wire `q`. */
export function moveOp(c: Circuit, id: string, part: Part, col: number, q: number): Circuit | null {
  const found = findOp(c, id);
  if (!found) return null;
  const op = found.op;
  let moved: Op;
  if (part.kind === 'body') {
    const dq = q - part.grabQ;
    moved = { ...op, targets: op.targets.map((x) => x + dq), controls: op.controls.map((x) => x + dq) };
  } else {
    const swap = (x: number) => (x === part.q ? q : x);
    moved = { ...op, targets: op.targets.map(swap), controls: op.controls.map(swap).sort((a, b) => a - b) };
    if (moved.kind === 'SWAP') moved.targets.sort((a, b) => a - b);
  }
  if (opProblem(moved, c.qubits)) return null;
  const without = cloneCircuit(c);
  without.cols[found.col].splice(found.index, 1);
  // Staying in the same column: keep its place if it still fits there (don't insert a new column).
  if (col === found.col && fitsInColumn(without.cols[col], moved)) {
    without.cols[col].push(moved);
    return compact(without);
  }
  return insertOp(without, moved, col);
}

export function deleteOp(c: Circuit, id: string): Circuit {
  const next = cloneCircuit(c);
  for (const col of next.cols) {
    const i = col.findIndex((o) => o.id === id);
    if (i >= 0) col.splice(i, 1);
  }
  return compact(next);
}

export function updateOp(c: Circuit, id: string, patch: Partial<Op>): Circuit | null {
  const found = findOp(c, id);
  if (!found) return null;
  const next = cloneCircuit(c);
  const op: Op = { ...found.op, ...patch };
  if (opProblem(op, c.qubits)) return null;
  next.cols[found.col][found.index] = op;
  return next;
}

/** The span an op would occupy, for previews. */
export function spanOf(op: Op): [number, number] {
  return opSpan(op);
}
