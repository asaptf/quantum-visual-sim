import { describe, expect, it } from 'vitest';
import { makeOp, validateCircuit, type Circuit } from '../src/sim/circuit';
import { classify, pathsTo, stepFlows } from '../src/sim/paths';
import { outcomeDistribution, rng, runCircuit, sample } from '../src/sim/simulate';
import { blochVector, norm2, probabilities } from '../src/sim/state';
import { build, PRESETS, presetById } from '../src/presets';

const S = Math.SQRT1_2;

function finalState(c: Circuit) {
  const r = runCircuit(c);
  return r.states[r.states.length - 1];
}

function expectAmps(c: Circuit, expected: [number, number][], tol = 1e-9) {
  const s = finalState(c);
  expected.forEach(([re, im], i) => {
    expect(s.re[i]).toBeCloseTo(re, 9);
    expect(s.im[i]).toBeCloseTo(im, 9);
  });
  expect(Math.abs(norm2(s) - 1)).toBeLessThan(tol);
}

describe('single-qubit gates', () => {
  it('two H in a row cancel the path to |1⟩', () => {
    expectAmps(presetById('twoH')!.make(), [[1, 0], [0, 0]]);
  });
  it('H|0⟩ = |+⟩', () => {
    expectAmps(build(1, [[['H', 0]]]), [[S, 0], [S, 0]]);
  });
  it('Y|0⟩ = i|1⟩', () => {
    expectAmps(build(1, [[['Y', 0]]]), [[0, 0], [0, 1]]);
  });
  it('S and T are phases on |1⟩', () => {
    expectAmps(build(1, [[['X', 0]], [['S', 0]]]), [[0, 0], [0, 1]]);
    expectAmps(build(1, [[['X', 0]], [['T', 0]]]), [[0, 0], [S, S]]);
  });
  it('rotations follow Qiskit conventions', () => {
    const t = 0.7;
    expectAmps(build(1, [[['RX', 0, [], t]]]), [[Math.cos(t / 2), 0], [0, -Math.sin(t / 2)]]);
    expectAmps(build(1, [[['RY', 0, [], t]]]), [[Math.cos(t / 2), 0], [Math.sin(t / 2), 0]]);
    expectAmps(build(1, [[['RZ', 0, [], t]]]), [[Math.cos(t / 2), -Math.sin(t / 2)], [0, 0]]);
  });
  it('the interferometer gives P(0) = cos²(φ/2)', () => {
    for (const phi of [0, Math.PI / 4, Math.PI / 2, Math.PI]) {
      const p = probabilities(finalState(build(1, [[['H', 0]], [['RZ', 0, [], phi]], [['H', 0]]])));
      expect(p[0]).toBeCloseTo(Math.cos(phi / 2) ** 2, 9);
    }
  });
});

describe('entanglement', () => {
  it('Bell pair: (|00⟩ + |11⟩)/√2', () => {
    expectAmps(presetById('bell')!.make(), [[S, 0], [0, 0], [0, 0], [S, 0]]);
  });
  it('qubit order is Qiskit’s: X on qubit 0 gives index 1 (bitstring 01)', () => {
    expectAmps(build(2, [[['X', 0]]]), [[0, 0], [1, 0], [0, 0], [0, 0]]);
  });
  it('GHZ: (|000⟩ + |111⟩)/√2, and every Bloch vector has length 0', () => {
    const c = presetById('ghz')!.make();
    const p = probabilities(finalState(c));
    expect(p[0]).toBeCloseTo(0.5, 9);
    expect(p[7]).toBeCloseTo(0.5, 9);
    for (let q = 0; q < 3; q++) expect(blochVector(finalState(c), q).r).toBeCloseTo(0, 9);
  });
  it('a product state keeps unit Bloch vectors in the right directions', () => {
    const s = finalState(build(3, [[['H', 0], ['X', 1], ['H', 2]], [['S', 2]]]));
    const b0 = blochVector(s, 0), b1 = blochVector(s, 1), b2 = blochVector(s, 2);
    expect([b0.x, b0.y, b0.z].map((v) => +v.toFixed(9))).toEqual([1, 0, 0]);
    expect([b1.x, b1.y, b1.z].map((v) => +v.toFixed(9))).toEqual([0, 0, -1]);
    expect([b2.x, b2.y, b2.z].map((v) => +v.toFixed(9))).toEqual([0, 1, 0]);
  });
  it('SWAP exchanges qubits; a controlled SWAP only where the control is 1', () => {
    expectAmps(build(2, [[['X', 0]], [['SWAP', [0, 1]]]]), [[0, 0], [0, 0], [1, 0], [0, 0]]);
    const p = probabilities(finalState(build(3, [[['X', 0]], [['SWAP', [0, 1], [2]]]])));
    expect(p[1]).toBeCloseTo(1, 9);
  });
});

describe('algorithms', () => {
  it('Grover on 2 qubits finds |11⟩ with certainty', () => {
    const p = probabilities(finalState(presetById('grover2')!.make()));
    expect(p[3]).toBeCloseTo(1, 9);
  });
  it('Grover on 3 qubits: P(101) = 0.945 after two iterations, as in the book', () => {
    const p = probabilities(finalState(presetById('grover3')!.make()));
    expect(p[0b101]).toBeCloseTo(0.9453125, 6);
  });
  it('QFT on 3 qubits equals the discrete Fourier transform for every basis input', () => {
    const qft = presetById('qft3')!.make().cols.slice(1); // drop the input-preparation column
    for (let x = 0; x < 8; x++) {
      const prep = [0, 1, 2].filter((q) => (x >> q) & 1).map((q) => makeOp('X', [q]));
      const s = finalState({ qubits: 3, cols: [prep, ...qft] });
      for (let y = 0; y < 8; y++) {
        const a = (2 * Math.PI * x * y) / 8;
        expect(s.re[y]).toBeCloseTo(Math.cos(a) / Math.sqrt(8), 9);
        expect(s.im[y]).toBeCloseTo(Math.sin(a) / Math.sqrt(8), 9);
      }
    }
  });
  it('QFT preset finds period 4: peaks at 0, 2, 4, 6', () => {
    const p = probabilities(finalState(presetById('qft3')!.make()));
    [0, 2, 4, 6].forEach((y) => expect(p[y]).toBeCloseTo(0.25, 9));
  });
  it('Deutsch–Jozsa (balanced) and Bernstein–Vazirani read the answer in one call', () => {
    const dj = outcomeDistribution(presetById('deutschJozsa')!.make());
    expect(dj.outcomes).toHaveLength(1);
    expect(dj.outcomes[0].key).toBe('·1101');
    const bv = outcomeDistribution(presetById('bernsteinVazirani')!.make());
    expect(bv.outcomes).toEqual([{ key: '·101101', p: expect.closeTo(1, 9) }]);
  });
  it('teleportation: qubit 2 ends in the state qubit 0 started in, for every branch', () => {
    const c = presetById('teleport')!.make();
    const m = c.cols[4]; // the column with both measurements
    for (const a of [0, 1] as const) for (const b of [0, 1] as const) {
      const r = runCircuit(c, { [m[0].id]: a, [m[1].id]: b });
      const v = blochVector(r.states[r.states.length - 1], 2);
      const t = (2 * Math.PI) / 3; // RY(t)|0⟩ has Bloch vector (sin t, 0, cos t)
      expect(v.x).toBeCloseTo(Math.sin(t), 9);
      expect(v.y).toBeCloseTo(0, 9);
      expect(v.z).toBeCloseTo(Math.cos(t), 9);
    }
  });
});

describe('invariants', () => {
  it('the norm stays 1 at every step of every preset and of random circuits', () => {
    const random = rng(42);
    const kinds = ['H', 'X', 'Y', 'Z', 'S', 'T', 'RX', 'RY', 'RZ'] as const;
    const circuits = PRESETS.map((p) => p.make());
    for (let k = 0; k < 40; k++) {
      const n = 1 + Math.floor(random() * 8);
      const cols = Array.from({ length: 12 }, () => {
        const q = Math.floor(random() * n);
        const kind = kinds[Math.floor(random() * kinds.length)];
        const other = (q + 1 + Math.floor(random() * (n - 1))) % n;
        const controls = n > 1 && random() < 0.4 ? [other] : [];
        return [makeOp(kind, [q], controls, random() * 7)];
      });
      circuits.push({ qubits: n, cols });
    }
    for (const c of circuits) {
      expect(validateCircuit(c)).toBeNull();
      for (const s of runCircuit(c).states) expect(Math.abs(norm2(s) - 1)).toBeLessThan(1e-9);
    }
  });
  it('exact distributions sum to 1, and shots follow them', () => {
    for (const p of PRESETS) {
      const d = outcomeDistribution(p.make());
      expect(d.outcomes.reduce((t, o) => t + o.p, 0)).toBeCloseTo(1, 9);
    }
    const d = outcomeDistribution(presetById('bell')!.make());
    expect(d.outcomes.map((o) => o.key)).toEqual(['00', '11']);
    const counts = sample(d, 10000, rng(7));
    expect(counts.get('00')! + counts.get('11')!).toBe(10000);
    expect(Math.abs(counts.get('00')! - 5000)).toBeLessThan(250);
  });
  it('a measurement in the middle destroys interference (bomb tester)', () => {
    const d = outcomeDistribution(presetById('bomb')!.make());
    expect(d.outcomes).toEqual([{ key: '0', p: expect.closeTo(0.5, 9) }, { key: '1', p: expect.closeTo(0.5, 9) }]);
    // without the measurement, H·H always gives 0
    expect(outcomeDistribution(presetById('twoH')!.make()).outcomes).toEqual([{ key: '0', p: expect.closeTo(1, 9) }]);
  });
});

describe('paths', () => {
  it('the edges into each node sum to the next state', () => {
    for (const id of ['twoH', 'bell', 'ghz', 'grover2', 'grover3', 'qft3', 'teleport', 'bomb']) {
      const c = presetById(id)!.make();
      const run = runCircuit(c);
      stepFlows(c, run).forEach((f, k) => {
        const next = run.states[k + 1];
        f.nodes.forEach((node) => {
          expect(node.re).toBeCloseTo(next.re[node.index], 9);
          expect(node.im).toBeCloseTo(next.im[node.index], 9);
        });
      });
    }
  });
  it('two H: the two paths into |1⟩ cancel, the two into |0⟩ add up', () => {
    const c = presetById('twoH')!.make();
    const flows = stepFlows(c, runCircuit(c));
    expect(flows[1].nodes[0].kind).toBe('constructive');
    expect(flows[1].nodes[1].kind).toBe('cancelled');
    const to1 = pathsTo(flows, 2, 1);
    expect(to1.count).toBe(2);
    const sum = to1.paths!.reduce((t, p) => t + p.re, 0);
    expect(sum).toBeCloseTo(0, 12);
  });
  it('the sum over complete paths equals the final amplitude', () => {
    const c = presetById('grover2')!.make();
    const run = runCircuit(c);
    const flows = stepFlows(c, run);
    const last = run.states[run.states.length - 1];
    for (let j = 0; j < 4; j++) {
      const r = pathsTo(flows, flows.length, j, 10000);
      const re = r.paths!.reduce((t, p) => t + p.re, 0);
      const im = r.paths!.reduce((t, p) => t + p.im, 0);
      expect(re).toBeCloseTo(last.re[j], 9);
      expect(im).toBeCloseTo(last.im[j], 9);
    }
  });
});

describe('path classification', () => {
  it('calls a node cancelled only when its arrows really oppose', () => {
    expect(classify(2, 1e-17, 0.5)).toBe('cancelled');
    // Two tiny arrows pointing the same way: tiny sum, but nothing cancels.
    expect(classify(2, 5e-8, 5e-8)).toBe('constructive');
  });
});

describe('chapter 7.4: thirty-two paths', () => {
  it('reads the secret 10110 with certainty', () => {
    const d = outcomeDistribution(presetById('paths32')!.make());
    expect(d.outcomes).toHaveLength(1);
    expect(d.outcomes[0].key).toBe('10110');
    expect(d.outcomes[0].p).toBeCloseTo(1, 12);
  });
});
