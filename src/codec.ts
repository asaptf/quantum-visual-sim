// The circuit in a URL: "3/h0,h1/x1c0/m0,m1"
//   first segment: qubit count; then one segment per column (an empty segment is an empty column);
//   operations in a column are joined by ',';
//   operation = name + target qubit(s) + optional 'c' + control qubits + optional '_' + angle in radians.
//   Names: h x y z s t rx ry rz sw m. Qubits are single digits (at most 8 qubits).

import {
  fitsInColumn, isRotation, makeOp, MAX_QUBITS, MIN_QUBITS, opProblem, trimCircuit, type Circuit, type GateKind, type Op,
} from './sim/circuit';

const NAMES: Record<GateKind, string> = {
  H: 'h', X: 'x', Y: 'y', Z: 'z', S: 's', T: 't', RX: 'rx', RY: 'ry', RZ: 'rz', SWAP: 'sw', M: 'm',
};
const KINDS = Object.fromEntries(Object.entries(NAMES).map(([k, v]) => [v, k as GateKind]));

function formatAngle(a: number): string {
  return String(Number(a.toFixed(6)));
}

export function encodeCircuit(c: Circuit): string {
  const t = trimCircuit(c);
  const cols = t.cols.map((col) =>
    col.map((op) => {
      let s = NAMES[op.kind] + op.targets.join('');
      if (op.controls.length) s += 'c' + op.controls.join('');
      if (isRotation(op.kind)) s += '_' + formatAngle(op.angle ?? 0);
      return s;
    }).join(','),
  );
  return [String(t.qubits), ...cols].join('/');
}

const TOKEN = /^(rx|ry|rz|sw|h|x|y|z|s|t|m)(\d+)(?:c(\d+))?(?:_(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?))?$/;

/** Parse a circuit; returns null for anything malformed rather than guessing. */
export function decodeCircuit(text: string): Circuit | null {
  const parts = text.trim().split('/');
  const qubits = Number(parts[0]);
  if (!Number.isInteger(qubits) || qubits < MIN_QUBITS || qubits > MAX_QUBITS) return null;
  if (parts.length > 1 + 500) return null;
  const cols: Op[][] = [];
  for (const seg of parts.slice(1)) {
    const col: Op[] = [];
    for (const tok of seg ? seg.split(',') : []) {
      const m = TOKEN.exec(tok);
      if (!m) return null;
      const kind = KINDS[m[1]];
      const targets = [...m[2]].map(Number);
      const controls = m[3] ? [...m[3]].map(Number) : [];
      if (isRotation(kind) !== (m[4] !== undefined)) return null;
      const op = makeOp(kind, targets, controls, m[4] !== undefined ? Number(m[4]) : undefined);
      if (opProblem(op, qubits) || !fitsInColumn(col, op)) return null;
      col.push(op);
    }
    if (col.length) cols.push(col); // an empty column is not a step; the editor never keeps one
  }
  return trimCircuit({ qubits, cols });
}
