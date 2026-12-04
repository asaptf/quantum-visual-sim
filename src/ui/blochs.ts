// One 3D Bloch sphere per qubit. A single-qubit gate on an unentangled qubit turns the arrow
// along its real rotation axis; anything else eases straight (entanglement shows as a shrinking arrow).

import { t, num } from '../i18n';
import type { Op } from '../sim/circuit';
import { blochVector } from '../sim/state';
import { createBlochSphere, type BlochSphere, type Vec3 } from './bloch3d';
import { h, prefersReducedMotion } from './dom';
import { store } from './store';

let grid: HTMLElement;
let spheres: BlochSphere[] = [];
let captions: HTMLElement[] = [];
let view: { yaw: number; pitch: number } | null = null;

const S = Math.SQRT1_2;

/** The rotation a single-qubit gate performs on the Bloch sphere (axis, angle), or null. */
export function gateRotation(op: Op): { axis: Vec3; angle: number } | null {
  if (op.controls.length || op.kind === 'SWAP' || op.kind === 'M') return null;
  const a = op.angle ?? 0;
  switch (op.kind) {
    case 'H': return { axis: { x: S, y: 0, z: S }, angle: Math.PI };
    case 'X': return { axis: { x: 1, y: 0, z: 0 }, angle: Math.PI };
    case 'Y': return { axis: { x: 0, y: 1, z: 0 }, angle: Math.PI };
    case 'Z': return { axis: { x: 0, y: 0, z: 1 }, angle: Math.PI };
    case 'S': return { axis: { x: 0, y: 0, z: 1 }, angle: Math.PI / 2 };
    case 'T': return { axis: { x: 0, y: 0, z: 1 }, angle: Math.PI / 4 };
    case 'RX': return { axis: { x: 1, y: 0, z: 0 }, angle: a };
    case 'RY': return { axis: { x: 0, y: 1, z: 0 }, angle: a };
    case 'RZ': return { axis: { x: 0, y: 0, z: 1 }, angle: a };
  }
}

export function mountBlochs(el: HTMLElement): void {
  grid = h('div', { class: 'bloch-grid' });
  el.replaceChildren(h('div', { class: 'card-head' }, h('h2', {}, t('blochTitle'))), grid, h('p', { class: 'hint' }, t('blochHint')));
  rebuild();
}

function rebuild(): void {
  spheres.forEach((sp) => sp.destroy());
  spheres = [];
  captions = [];
  grid.replaceChildren();
  const n = store.s.circuit.qubits;
  grid.dataset.n = String(n);
  for (let q = 0; q < n; q++) {
    const box = h('div', { class: 'bloch-box' });
    const cap = h('p', { class: 'bloch-cap' });
    grid.appendChild(h('figure', { class: 'bloch' }, box, cap));
    const sp = createBlochSphere(box, {
      label: `q${q}`,
      reducedMotion: prefersReducedMotion(),
      onViewChange: (yaw, pitch) => {
        view = { yaw, pitch };
        spheres.forEach((o, i) => { if (i !== q) o.setView(yaw, pitch); });
      },
    });
    if (view) sp.setView(view.yaw, view.pitch);
    spheres.push(sp);
    captions.push(cap);
  }
  render(false);
}

export function render(animate: boolean): void {
  const n = store.s.circuit.qubits;
  if (spheres.length !== n) { rebuild(); return; }
  const run = store.run();
  const step = store.s.step;
  const v = run.states[step];
  const prev = step > 0 ? run.states[step - 1] : null;
  const col = step > 0 ? store.s.circuit.cols[step - 1] : [];
  const duration = animate ? 1500 / store.s.speed : 0;
  for (let q = 0; q < n; q++) {
    const b = blochVector(v, q);
    let rotation: { axis: Vec3; angle: number } | undefined;
    if (animate && prev) {
      const before = blochVector(prev, q);
      const op = col.find((o) => o.targets.includes(q) || o.controls.includes(q));
      // A controlled gate acts only on part of the state, so it is never a rigid turn of this qubit.
      const rot = op && op.controls.length === 0 && op.targets.length === 1 && op.targets[0] === q ? gateRotation(op) : null;
      // Only a lone qubit really rotates rigidly; if its length changes, it's entanglement: ease straight.
      if (rot && Math.abs(before.r - b.r) < 1e-6) rotation = rot;
    }
    spheres[q].setVector({ x: b.x, y: b.y, z: b.z }, duration ? { duration, rotation } : undefined);
    const r = b.r;
    captions[q].textContent = r > 0.995 ? t('blochPure', { r: num(1) }) : r < 0.005 ? t('blochZero') : t('blochMixed', { r: num(r) });
  }
}
