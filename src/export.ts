// Export to Qiskit (Python) and OpenQASM 3. Qubit k is measured into classical bit k.

import { activeColumns, hasMeasurements, isRotation, type Circuit, type Op } from './sim/circuit';

/** An angle as Python/QASM source: a multiple of π when it is one, otherwise a decimal. */
export function angleSource(a: number, pi = 'pi'): string {
  for (const den of [1, 2, 3, 4, 6, 8, 12, 16]) {
    const num = Math.round((a / Math.PI) * den);
    if (num !== 0 && Math.abs((num * Math.PI) / den - a) < 1e-9) {
      const n = num === 1 ? pi : num === -1 ? `-${pi}` : `${num}*${pi}`;
      return den === 1 ? n : `${n}/${den}`;
    }
  }
  return Math.abs(a) < 1e-12 ? '0' : String(Number(a.toFixed(10)));
}

function ops(c: Circuit): Op[] {
  return activeColumns(c).flatMap((i) => c.cols[i]);
}

const LIB: Record<string, string> = {
  H: 'HGate', X: 'XGate', Y: 'YGate', Z: 'ZGate', S: 'SGate', T: 'TGate', RX: 'RXGate', RY: 'RYGate', RZ: 'RZGate', SWAP: 'SwapGate',
};

export function toQiskit(c: Circuit): string {
  const measured = hasMeasurements(c);
  const imports = new Set<string>();
  let usesPi = false;
  const lines: string[] = [];
  const list = (qs: number[]) => (qs.length === 1 ? String(qs[0]) : `[${qs.join(', ')}]`);

  for (const op of ops(c)) {
    const t = op.targets, cs = op.controls, k = cs.length;
    const ang = isRotation(op.kind) ? angleSource(op.angle ?? 0) : '';
    if (ang.includes('pi')) usesPi = true;
    const lower = op.kind.toLowerCase();
    if (op.kind === 'M') { lines.push(`qc.measure(${t[0]}, ${t[0]})`); continue; }
    if (k === 0) {
      if (op.kind === 'SWAP') lines.push(`qc.swap(${t[0]}, ${t[1]})`);
      else lines.push(`qc.${lower}(${ang ? ang + ', ' : ''}${t[0]})`);
      continue;
    }
    // Controlled forms Qiskit has a short method for
    if (k === 1 && ['X', 'Y', 'Z', 'H', 'S'].includes(op.kind)) { lines.push(`qc.c${lower}(${cs[0]}, ${t[0]})`); continue; }
    if (k === 1 && isRotation(op.kind)) { lines.push(`qc.c${lower}(${ang}, ${cs[0]}, ${t[0]})`); continue; }
    if (k === 1 && op.kind === 'SWAP') { lines.push(`qc.cswap(${cs[0]}, ${t[0]}, ${t[1]})`); continue; }
    if (k === 2 && op.kind === 'X') { lines.push(`qc.ccx(${cs[0]}, ${cs[1]}, ${t[0]})`); continue; }
    if (k === 2 && op.kind === 'Z') { lines.push(`qc.ccz(${cs[0]}, ${cs[1]}, ${t[0]})`); continue; }
    if (op.kind === 'X') { lines.push(`qc.mcx(${list(cs)}, ${t[0]})`); continue; }
    // Controlled phases: Z = P(π), S = P(π/2), T = P(π/4)
    if (op.kind === 'Z' || op.kind === 'S' || op.kind === 'T') {
      usesPi = true;
      const phi = op.kind === 'Z' ? 'pi' : op.kind === 'S' ? 'pi/2' : 'pi/4';
      lines.push(k === 1 ? `qc.cp(${phi}, ${cs[0]}, ${t[0]})` : `qc.mcp(${phi}, ${list(cs)}, ${t[0]})`);
      continue;
    }
    imports.add(LIB[op.kind]);
    lines.push(`qc.append(${LIB[op.kind]}(${ang}).control(${k}), [${[...cs, ...t].join(', ')}])`);
  }

  const head = [
    '# Exported from Otherwise, the simulator for "Not Faster, Just Different".',
    '# Qubit order as in Qiskit: qubit 0 is the rightmost bit of a result.',
  ];
  if (usesPi) head.push('from math import pi');
  head.push('from qiskit import QuantumCircuit');
  if (imports.size) head.push(`from qiskit.circuit.library import ${[...imports].sort().join(', ')}`);
  head.push('', measured ? `qc = QuantumCircuit(${c.qubits}, ${c.qubits})` : `qc = QuantumCircuit(${c.qubits})`);
  const tail = ['', '# Run it: pip install qiskit qiskit-aer', 'from qiskit_aer import AerSimulator', ''];
  if (!measured) tail.splice(1, 0, 'qc.measure_all()', '');
  tail.push('print(AerSimulator().run(qc, shots=1000).result().get_counts())');
  return [...head, ...lines, ...tail].join('\n') + '\n';
}

export function toQasm(c: Circuit): string {
  const measured = hasMeasurements(c);
  const q = (i: number) => `q[${i}]`;
  const lines = ['OPENQASM 3.0;', 'include "stdgates.inc";', '', `qubit[${c.qubits}] q;`, `bit[${c.qubits}] c;`, ''];
  for (const op of ops(c)) {
    const t = op.targets, cs = op.controls, k = cs.length;
    const args = [...cs, ...t].map(q).join(', ');
    const lower = op.kind.toLowerCase();
    const ang = isRotation(op.kind) ? `(${angleSource(op.angle ?? 0)})` : '';
    if (op.kind === 'M') { lines.push(`c[${t[0]}] = measure ${q(t[0])};`); continue; }
    let g: string;
    if (k === 0) g = (op.kind === 'SWAP' ? 'swap' : lower) + ang;
    else if (k === 1 && ['X', 'Y', 'Z', 'H'].includes(op.kind)) g = `c${lower}`;
    else if (k === 1 && isRotation(op.kind)) g = `c${lower}${ang}`;
    else if (k === 1 && op.kind === 'SWAP') g = 'cswap';
    else if (k === 1 && op.kind === 'S') g = 'cp(pi/2)';
    else if (k === 1 && op.kind === 'T') g = 'cp(pi/4)';
    else if (k === 2 && op.kind === 'X') g = 'ccx';
    else g = `ctrl(${k}) @ ${op.kind === 'SWAP' ? 'swap' : lower}${ang}`;
    lines.push(`${g} ${args};`);
  }
  if (!measured) lines.push('c = measure q;');
  return lines.join('\n') + '\n';
}
