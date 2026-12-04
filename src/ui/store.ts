// App state in one place. Views subscribe and re-render; derived data is cached per circuit.

import { activeColumns, cloneCircuit, type Circuit } from '../sim/circuit';
import { PATHS_MAX_QUBITS, stepFlows, type StepFlow } from '../sim/paths';
import { outcomeDistribution, runCircuit, type Distribution, type Run } from '../sim/simulate';

import type { Tool } from '../edit';
export type { Tool };
export const TOOLS: Tool[] = ['H', 'X', 'Y', 'Z', 'S', 'T', 'RX', 'RY', 'RZ', 'CNOT', 'CZ', 'SWAP', 'CTRL', 'M'];

export interface State {
  circuit: Circuit;
  /** Steps applied: 0 … total. */
  step: number;
  /** The measurement branch the step view follows, per measurement op id. */
  choices: Record<string, 0 | 1>;
  selectedOp: string | null;
  /** Basis state the explainer focuses on (null = pick automatically). */
  focus: number | null;
  explainMode: 'step' | 'start';
  armed: Tool | null;
  speed: number;
  presetId: string | null;
  shots: number;
  counts: Map<string, number> | null;
}

export type Change = 'circuit' | 'step' | 'select' | 'focus' | 'tool' | 'lang' | 'shots' | 'other';

type Listener = (changes: Set<Change>, prev: State) => void;

class Store {
  s: State;
  private listeners: Listener[] = [];
  private undoStack: Circuit[] = [];
  private redoStack: Circuit[] = [];
  private cache: { key: string; run: Run; flows: StepFlow[] | null; dist: Distribution | null } | null = null;

  constructor(initial: State) {
    this.s = initial;
  }

  subscribe(l: Listener): void {
    this.listeners.push(l);
  }

  set(patch: Partial<State>, ...changes: Change[]): void {
    const prev = this.s;
    this.s = { ...this.s, ...patch };
    const set = new Set(changes);
    for (const l of this.listeners) l(set, prev);
  }

  /** Replace the circuit, keeping history for undo. */
  edit(next: Circuit, extra: Partial<State> = {}): void {
    this.undoStack.push(cloneCircuit(this.s.circuit));
    if (this.undoStack.length > 200) this.undoStack.shift();
    this.redoStack = [];
    this.applyCircuit(next, extra);
  }

  /** Load a circuit without making it undoable from the previous one (presets, links). */
  load(next: Circuit, extra: Partial<State> = {}): void {
    this.undoStack.push(cloneCircuit(this.s.circuit));
    this.redoStack = [];
    this.applyCircuit(next, { choices: {}, focus: null, selectedOp: null, step: 0, ...extra });
  }

  private applyCircuit(next: Circuit, extra: Partial<State>): void {
    const oldTotal = this.totalSteps();
    const total = activeColumns(next).length;
    // Keep watching the end if we were at the end; otherwise stay where we were.
    const step = extra.step ?? (this.s.step >= oldTotal ? total : Math.min(this.s.step, total));
    this.set({ presetId: null, counts: null, ...extra, circuit: next, step }, 'circuit', 'step');
  }

  undo(): void {
    const c = this.undoStack.pop();
    if (!c) return;
    this.redoStack.push(cloneCircuit(this.s.circuit));
    this.applyCircuit(c, { selectedOp: null });
  }

  redo(): void {
    const c = this.redoStack.pop();
    if (!c) return;
    this.undoStack.push(cloneCircuit(this.s.circuit));
    this.applyCircuit(c, { selectedOp: null });
  }

  canUndo(): boolean { return this.undoStack.length > 0; }
  canRedo(): boolean { return this.redoStack.length > 0; }

  private derived() {
    // Full-precision key: the URL form rounds angles, and two nearby angles must not share a cached run.
    const key = JSON.stringify(this.s.circuit) + '|' + JSON.stringify(this.s.choices);
    if (!this.cache || this.cache.key !== key) {
      const run = runCircuit(this.s.circuit, this.s.choices);
      const flows = this.s.circuit.qubits <= PATHS_MAX_QUBITS ? stepFlows(this.s.circuit, run) : null;
      this.cache = { key, run, flows, dist: null };
    }
    return this.cache;
  }

  run(): Run { return this.derived().run; }
  flows(): StepFlow[] | null { return this.derived().flows; }
  distribution(): Distribution {
    const d = this.derived();
    if (!d.dist) d.dist = outcomeDistribution(this.s.circuit);
    return d.dist;
  }
  totalSteps(): number { return activeColumns(this.s.circuit).length; }
}

export let store: Store;
export function createStore(initial: State): Store {
  store = new Store(initial);
  return store;
}
