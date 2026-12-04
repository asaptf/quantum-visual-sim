import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { decodeCircuit, encodeCircuit } from '../src/codec';
import { angleSource, toQasm, toQiskit } from '../src/export';
import { build, PRESETS, presetById } from '../src/presets';
import { hasMeasurements, makeOp, type Circuit } from '../src/sim/circuit';
import { rng, runCircuit } from '../src/sim/simulate';

describe('URL codec', () => {
  it('drops empty columns, so every column is a step', () => {
    const c = decodeCircuit('1//h0')!;
    expect(c.cols.length).toBe(1);
    expect(c.cols[0][0].kind).toBe('H');
  });

  it('round-trips huge angles written with an exponent', () => {
    const c = build(1, [[['RX', 0, [], 1e21]]]);
    expect(decodeCircuit(encodeCircuit(c))?.cols[0][0].angle).toBe(1e21);
  });

  it('round-trips every preset', () => {
    for (const p of PRESETS) {
      const c = p.make();
      const text = encodeCircuit(c);
      const back = decodeCircuit(text)!;
      expect(back).not.toBeNull();
      expect(encodeCircuit(back)).toBe(text);
      const a = runCircuit(c).states.at(-1)!, b = runCircuit(back).states.at(-1)!;
      a.re.forEach((v, i) => expect(b.re[i]).toBeCloseTo(v, 6));
    }
  });
  it('is compact and readable', () => {
    expect(encodeCircuit(presetById('bell')!.make())).toBe('2/h0/x1c0');
    expect(encodeCircuit(build(1, [[['RY', 0, [], 1.5]], [], [['M', 0]]]))).toBe('1/ry0_1.5//m0');
  });
  it('rejects malformed or unsafe input instead of guessing', () => {
    for (const bad of ['', '0', '9/h0', '2/h2', '2/q0', '2/x0c0', '2/h0,x0', '2/rx0', '2/h0_1', '3/x1,x2c0', '2/mc01', 'abc']) {
      expect(decodeCircuit(bad), bad).toBeNull();
    }
  });
});

describe('export', () => {
  it('writes angles as multiples of π when they are', () => {
    expect(angleSource(Math.PI / 4)).toBe('pi/4');
    expect(angleSource(-Math.PI)).toBe('-pi');
    expect(angleSource((2 * Math.PI) / 3)).toBe('2*pi/3');
    expect(angleSource(1.5)).toBe('1.5');
  });
  it('Bell pair in Qiskit and OpenQASM 3', () => {
    const c = presetById('bell')!.make();
    expect(toQiskit(c)).toContain('qc = QuantumCircuit(2)\nqc.h(0)\nqc.cx(0, 1)\n');
    expect(toQiskit(c)).toContain('qc.measure_all()');
    expect(toQasm(c)).toBe(
      'OPENQASM 3.0;\ninclude "stdgates.inc";\n\nqubit[2] q;\nbit[2] c;\n\nh q[0];\ncx q[0], q[1];\nc = measure q;\n',
    );
  });
  it('controlled and multi-controlled gates', () => {
    const c = build(4, [[['Z', 2, [0, 1]]], [['T', 0, [2]]], [['X', 3, [0, 1, 2]]], [['H', 3, [0, 1]]], [['M', 0]]]);
    const py = toQiskit(c);
    expect(py).toContain('qc.ccz(0, 1, 2)');
    expect(py).toContain('qc.cp(pi/4, 2, 0)');
    expect(py).toContain('qc.mcx([0, 1, 2], 3)');
    expect(py).toContain('qc.append(HGate().control(2), [0, 1, 3])');
    expect(py).toContain('qc.measure(0, 0)');
    const qasm = toQasm(c);
    expect(qasm).toContain('ctrl(2) @ z q[0], q[1], q[2];');
    expect(qasm).toContain('cp(pi/4) q[2], q[0];');
    expect(qasm).toContain('c[0] = measure q[0];');
  });
});

// Cross-check against real Qiskit when it is installed. Point QISKIT_PYTHON at a Python that has it
// (for example a virtualenv); otherwise this block is skipped.
const PY = process.env.QISKIT_PYTHON ?? 'python3';
function hasQiskit(): boolean {
  try {
    execFileSync(PY, ['-c', 'import qiskit'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
const haveQiskit = hasQiskit();

function qiskitStatevector(c: Circuit): { re: number[]; im: number[] } {
  const body = toQiskit(c).split('# Run it')[0].replace('qc.measure_all()', '');
  const script = `${body}\nfrom qiskit.quantum_info import Statevector\nimport json\nsv = Statevector(qc).data\nprint(json.dumps({"re": [z.real for z in sv], "im": [z.imag for z in sv]}))\n`;
  return JSON.parse(execFileSync(PY, ['-c', script], { encoding: 'utf8' }));
}

describe.skipIf(!haveQiskit)('agrees with Qiskit', () => {
  it('presets without measurements and random circuits give the same state vector', { timeout: 120000 }, () => {
    const circuits = PRESETS.map((p) => p.make()).filter((c) => !hasMeasurements(c));
    const random = rng(2026);
    const kinds = ['H', 'X', 'Y', 'Z', 'S', 'T', 'RX', 'RY', 'RZ', 'SWAP'] as const;
    for (let k = 0; k < 6; k++) {
      const n = 3 + (k % 3);
      const cols = Array.from({ length: 14 }, () => {
        const qs = [...Array(n).keys()].sort(() => random() - 0.5);
        const kind = kinds[Math.floor(random() * kinds.length)];
        const nt = kind === 'SWAP' ? 2 : 1;
        const nc = Math.floor(random() * 3);
        return [makeOp(kind, qs.slice(0, nt), qs.slice(nt, nt + nc), random() * 6 - 3)];
      });
      circuits.push({ qubits: n, cols });
    }
    for (const c of circuits) {
      const ours = runCircuit(c).states.at(-1)!;
      const theirs = qiskitStatevector(c);
      theirs.re.forEach((v, i) => {
        expect(ours.re[i]).toBeCloseTo(v, 7);
        expect(ours.im[i]).toBeCloseTo(theirs.im[i], 7);
      });
    }
  });
});
