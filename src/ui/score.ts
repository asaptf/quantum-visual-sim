// The circuit editor: wires, gates, the playhead, drag & drop, click to place, select, delete.

import { deleteOp, moveOp, placeTool, updateOp, type Part } from '../edit';
import { t } from '../i18n';
import { findOp, isRotation, type Op } from '../sim/circuit';
import { clear, h, s } from './dom';
import { fmtAngle, parseAngle, pct } from './format';
import { controlDot, gateBox, plusTarget, swapCross, toolIcon } from './glyphs';
import { EPS } from '../sim/simulate';
import { store, TOOLS, type Tool } from './store';

const LEFT = 78, COL_W = 64, ROW_H = 58, TOP = 34, PAD_B = 22;

const colX = (c: number) => LEFT + COL_W * c + COL_W / 2;
const rowY = (q: number) => TOP + ROW_H * q + ROW_H / 2;

type Drag =
  | { mode: 'tool'; tool: Tool; pointerId: number }
  | { mode: 'op'; id: string; part: Part; startX: number; startY: number; moved: boolean; pointerId: number };

let root: HTMLElement;
let svg: SVGSVGElement;
let scroller: HTMLElement;
let hintEl: HTMLElement;
let popover: HTMLElement;
/** What the popover was built for; while that stays the same, it is updated in place, not rebuilt. */
let popoverKey = '';
let ghost: HTMLElement | null = null;
let drag: Drag | null = null;
let hoverCell: { col: number; q: number; outside: boolean } | null = null;
let lastPlaced: string | null = null;

let wired = false;

export function mountScore(el: HTMLElement): void {
  root = el;
  const n = store.s.circuit.qubits;
  const head = h('div', { class: 'card-head' },
    h('h2', {}, t('circuit')),
    h('div', { class: 'head-tools' },
      h('div', { class: 'stepper', role: 'group', 'aria-label': t('qubitsN', { n }) },
        h('button', { class: 'icon-btn', id: 'q-minus', title: t('removeQubit'), 'aria-label': t('removeQubit'), onclick: () => changeQubits(-1) }, '−'),
        h('span', { id: 'q-count' }),
        h('button', { class: 'icon-btn', id: 'q-plus', title: t('addQubit'), 'aria-label': t('addQubit'), onclick: () => changeQubits(1) }, '+')),
      h('button', { class: 'icon-btn', id: 'undo', title: t('undo') + ' (⌘Z)', 'aria-label': t('undo'), onclick: () => store.undo() }, undoIcon()),
      h('button', { class: 'icon-btn', id: 'redo', title: t('redo') + ' (⇧⌘Z)', 'aria-label': t('redo'), onclick: () => store.redo() }, undoIcon(true)),
      h('button', { class: 'text-btn', id: 'clear', onclick: () => store.edit({ qubits: store.s.circuit.qubits, cols: [] }, { selectedOp: null, step: 0 }) }, t('clear'))));
  scroller = h('div', { class: 'score-scroll' });
  svg = s('svg', { class: 'score', role: 'application', 'aria-label': t('circuit') });
  scroller.appendChild(svg);
  // The popover lives on the card, not in the scroller: a horizontally scrolling box clips vertically too.
  popover = h('div', { class: 'popover', hidden: true });
  hintEl = h('p', { class: 'hint score-hint' });
  const dock = h('div', { class: 'dock', role: 'toolbar', 'aria-label': t('gatesLabel') });
  for (const tool of TOOLS) {
    if (tool === 'RX' || tool === 'CNOT' || tool === 'M') dock.appendChild(h('span', { class: 'dock-sep' }));
    const b = h('button', { class: 'dock-btn', 'data-tool': tool, title: t(`gate_${tool}` as never), 'aria-label': t(`gate_${tool}` as never) }, toolIcon(tool, 38));
    b.addEventListener('pointerdown', (e) => startToolDrag(e, tool));
    b.addEventListener('click', () => store.set({ armed: store.s.armed === tool ? null : tool, selectedOp: null }, 'tool'));
    dock.appendChild(b);
  }
  el.replaceChildren(head, scroller, dock, hintEl, popover);
  scroller.addEventListener('scroll', () => { if (!popover.hidden) renderPopover(); });

  svg.addEventListener('pointermove', onMove);
  svg.addEventListener('pointerleave', () => { if (!drag && hoverCell) { hoverCell = null; render(); } });
  svg.addEventListener('click', onClickEmpty);
  render();
  if (wired) return; // remounted on language change; window/document listeners stay single
  wired = true;
  // Only the pointer that started a drag may move or drop it (a second finger must not).
  window.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.pointerId) onDragMove(e); });
  window.addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.pointerId) onDragEnd(e); });
  window.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.pointerId) endDrag(); });
  document.addEventListener('keydown', onKey);
  document.addEventListener('pointerdown', (e) => {
    if (store.s.selectedOp && !popover.contains(e.target as Node) && !(e.target as Element).closest?.('[data-op]')) {
      store.set({ selectedOp: null }, 'select');
    }
  });
}

function undoIcon(redo = false): SVGSVGElement {
  return s('svg', { width: 16, height: 16, viewBox: '0 0 16 16', style: redo ? 'transform:scaleX(-1)' : '' },
    s('path', { d: 'M5 3 2 6l3 3M2.5 6H10a4 4 0 0 1 0 8H7', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
}

function changeQubits(d: number): void {
  const n = store.s.circuit.qubits + d;
  if (n < 1 || n > 8) return;
  const c = store.s.circuit;
  const cols = c.cols.map((col) => col.filter((op) => [...op.targets, ...op.controls].every((q) => q < n))).filter((col) => col.length);
  store.edit({ qubits: n, cols }, { selectedOp: null, focus: null });
}

// ------------------------------------------------------------------------------------------------
// Rendering

export function render(): void {
  const { circuit, step, armed, selectedOp } = store.s;
  const n = circuit.qubits;
  const run = store.run();
  const ncols = Math.max(circuit.cols.length + 2, 9);
  const W = LEFT + COL_W * ncols + 16;
  const H = TOP + ROW_H * n + PAD_B;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('width', String(W));
  svg.setAttribute('height', String(H));
  svg.classList.toggle('armed', !!armed);
  clear(svg);

  root.querySelector('#q-count')!.textContent = n === 1 ? t('qubit1') : t('qubitsN', { n });
  (root.querySelector('#q-minus') as HTMLButtonElement).disabled = n <= 1;
  (root.querySelector('#q-plus') as HTMLButtonElement).disabled = n >= 8;
  (root.querySelector('#undo') as HTMLButtonElement).disabled = !store.canUndo();
  (root.querySelector('#redo') as HTMLButtonElement).disabled = !store.canRedo();
  root.querySelectorAll<HTMLButtonElement>('.dock-btn').forEach((b) => {
    const tool = b.dataset.tool as Tool;
    b.classList.toggle('on', armed === tool);
    b.disabled = n < 2 && (tool === 'CNOT' || tool === 'CZ' || tool === 'SWAP' || tool === 'CTRL');
  });

  // Playhead: the column just applied glows; the ones still ahead are dimmed.
  if (step > 0 && step <= circuit.cols.length) {
    svg.appendChild(s('rect', { class: 'playhead', x: colX(step - 1) - 27, y: TOP - 4, width: 54, height: ROW_H * n + 8, rx: 16 }));
  }
  // Step numbers: click to jump.
  circuit.cols.forEach((_, c) => {
    const tnum = s('text', { class: 'colnum' + (c < step ? ' done' : ''), x: colX(c), y: 18, tabindex: 0, role: 'button', 'aria-label': t('jumpToStep', { n: c + 1 }) }, String(c + 1));
    tnum.addEventListener('click', (e) => { e.stopPropagation(); store.set({ step: c + 1 }, 'step'); });
    tnum.addEventListener('keydown', (e) => { const k = (e as KeyboardEvent).key; if (k === 'Enter' || k === ' ') { e.preventDefault(); store.set({ step: c + 1 }, 'step'); } });
    svg.appendChild(tnum);
  });

  for (let q = 0; q < n; q++) {
    svg.appendChild(s('line', { class: 'wire', x1: LEFT - 6, x2: W - 10, y1: rowY(q), y2: rowY(q) }));
    svg.appendChild(s('text', { class: 'qlabel', x: 10, y: rowY(q) + 5 }, `q${q}`));
    svg.appendChild(s('text', { class: 'qinit', x: 38, y: rowY(q) + 5 }, '|0⟩'));
  }

  // Drop target preview
  if (hoverCell && !hoverCell.outside && (drag || armed)) {
    svg.appendChild(s('rect', { class: 'drop-cell', x: colX(hoverCell.col) - 24, y: rowY(hoverCell.q) - 24, width: 48, height: 48, rx: 12 }));
  }

  const events = new Map(run.events.flat().map((e) => [e.opId, e]));
  circuit.cols.forEach((col, c) => {
    const future = c >= step;
    for (const op of col) {
      const g = drawOp(op, c);
      g.classList.toggle('future', future);
      g.classList.toggle('selected', op.id === selectedOp);
      if (op.id === lastPlaced) g.classList.add('pop');
      if (drag?.mode === 'op' && drag.moved && drag.id === op.id) g.classList.add('dragging');
      const ev = events.get(op.id);
      if (ev && !future) g.appendChild(measureBadge(op, c, ev.outcome, ev.p0, ev.p1));
      svg.appendChild(g);
    }
  });
  lastPlaced = null;

  hintEl.textContent = drag ? t('hintDrag') : armed ? t('hintArmed', { gate: armed }) : circuit.cols.length ? t('hintEdit') : t('hintEmpty');
  renderPopover();
}

function drawOp(op: Op, c: number): SVGGElement {
  const x = colX(c);
  const g = s('g', { class: 'op', 'data-op': op.id });
  const qs = [...op.targets, ...op.controls];
  const lo = Math.min(...qs), hi = Math.max(...qs);
  if (hi > lo) g.appendChild(s('line', { class: 'vline', x1: x, x2: x, y1: rowY(lo), y2: rowY(hi) }));
  const part = (el: SVGElement, p: Part) => {
    el.addEventListener('pointerdown', (e) => startOpDrag(e as PointerEvent, op, p));
    el.classList.add('grab');
    g.appendChild(el);
  };
  if (op.kind === 'SWAP') {
    op.targets.forEach((q) => {
      const hit = s('g', {}, s('rect', { x: x - 16, y: rowY(q) - 16, width: 32, height: 32, class: 'hit' }), swapCross(x, rowY(q)));
      part(hit, { kind: 'qubit', q });
    });
  } else {
    const q = op.targets[0];
    let body: SVGElement;
    if (op.kind === 'X' && op.controls.length) body = plusTarget(x, rowY(q));
    else if (op.kind === 'Z' && op.controls.length) body = s('g', {}, s('rect', { x: x - 14, y: rowY(q) - 14, width: 28, height: 28, class: 'hit' }), controlDot(x, rowY(q)));
    else body = gateBox(op.kind, x, rowY(q), op.angle);
    part(body, { kind: 'body', grabQ: q });
  }
  for (const cq of op.controls) {
    part(s('g', {}, s('rect', { x: x - 14, y: rowY(cq) - 14, width: 28, height: 28, class: 'hit' }), controlDot(x, rowY(cq))), { kind: 'qubit', q: cq });
  }
  return g;
}

function measureBadge(op: Op, c: number, outcome: 0 | 1, p0: number, p1: number): SVGGElement {
  const x = colX(c) + 15, y = rowY(op.targets[0]) + 17;
  const both = p0 > EPS && p1 > EPS; // same cut-off as the simulator, so every listed branch can be followed
  const g = s('g', { class: 'mbadge' + (both ? ' flippable' : ''), role: both ? 'button' : null, tabindex: both ? 0 : null });
  g.appendChild(s('title', {}, `${t('outcomeFollowed')}: ${outcome} (${pct(outcome ? p1 : p0)})${both ? ' · ' + t('measureFlip') : ''}`));
  g.appendChild(s('rect', { x: x - 9, y: y - 9, width: 18, height: 18, rx: 9 }));
  g.appendChild(s('text', { x, y: y + 1 }, String(outcome)));
  if (both) {
    const flip = (e: Event) => {
      e.stopPropagation();
      store.set({ choices: { ...store.s.choices, [op.id]: outcome ? 0 : 1 }, counts: store.s.counts }, 'circuit');
    };
    g.addEventListener('pointerdown', (e) => e.stopPropagation());
    g.addEventListener('click', flip);
    g.addEventListener('keydown', (e) => { const k = (e as KeyboardEvent).key; if (k === 'Enter' || k === ' ') { e.preventDefault(); flip(e); } });
  }
  return g;
}

// ------------------------------------------------------------------------------------------------
// Geometry

function cellAt(clientX: number, clientY: number): { col: number; q: number; outside: boolean } {
  const r = svg.getBoundingClientRect();
  const x = ((clientX - r.left) / r.width) * svg.viewBox.baseVal.width;
  const y = ((clientY - r.top) / r.height) * svg.viewBox.baseVal.height;
  const n = store.s.circuit.qubits;
  const outside = y < TOP - 40 || y > TOP + ROW_H * n + 40 || x < 0 || x > r.width + 40 || clientY < r.top - 30 || clientY > r.bottom + 30;
  const col = Math.max(0, Math.min(store.s.circuit.cols.length, Math.floor((x - LEFT) / COL_W)));
  const q = Math.max(0, Math.min(n - 1, Math.floor((y - TOP) / ROW_H)));
  return { col, q, outside };
}

// ------------------------------------------------------------------------------------------------
// Click to place

function onMove(e: PointerEvent): void {
  if (drag || !store.s.armed) return;
  const cell = cellAt(e.clientX, e.clientY);
  if (!hoverCell || cell.col !== hoverCell.col || cell.q !== hoverCell.q) {
    hoverCell = cell;
    render();
  }
}

function onClickEmpty(e: MouseEvent): void {
  const tool = store.s.armed;
  if (!tool || (e.target as Element).closest('[data-op]')) return;
  const cell = cellAt(e.clientX, e.clientY);
  place(tool, cell.col, cell.q);
}

function place(tool: Tool, col: number, q: number): void {
  const r = placeTool(store.s.circuit, tool, col, q);
  if (!r) { shake(); return; }
  lastPlaced = r.id;
  store.edit(r.circuit, { selectedOp: isRotation(findOp(r.circuit, r.id)?.op.kind ?? 'H') ? r.id : store.s.selectedOp });
}

function shake(): void {
  svg.classList.remove('shake');
  void svg.getBoundingClientRect();
  svg.classList.add('shake');
}

// ------------------------------------------------------------------------------------------------
// Drag & drop

function startToolDrag(e: PointerEvent, tool: Tool): void {
  if ((e.currentTarget as HTMLButtonElement).disabled || e.button !== 0) return;
  drag = { mode: 'tool', tool, pointerId: e.pointerId };
  // A click (no movement) is handled by the button's click handler; the ghost appears once we move.
}

function startOpDrag(e: PointerEvent, op: Op, part: Part): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  drag = { mode: 'op', id: op.id, part, startX: e.clientX, startY: e.clientY, moved: false, pointerId: e.pointerId };
}

function makeGhost(tool: Tool | Op): void {
  ghost?.remove();
  const icon = typeof tool === 'string' ? toolIcon(tool, 44) : toolIcon(opTool(tool), 44);
  ghost = h('div', { class: 'drag-ghost' }, icon);
  document.body.appendChild(ghost);
}

function opTool(op: Op): Tool {
  if (op.kind === 'X' && op.controls.length) return 'CNOT';
  if (op.kind === 'Z' && op.controls.length) return 'CZ';
  return op.kind;
}

function onDragMove(e: PointerEvent): void {
  if (!drag) return;
  if (drag.mode === 'op' && !drag.moved) {
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 5) return;
    drag.moved = true;
    const found = findOp(store.s.circuit, drag.id);
    if (found) makeGhost(found.op);
    store.set({ selectedOp: null }, 'select');
  }
  if (drag.mode === 'tool' && !ghost) {
    makeGhost(drag.tool);
    document.body.classList.add('dragging-tool');
  }
  if (ghost) {
    ghost.style.transform = `translate(${e.clientX - 22}px, ${e.clientY - 22}px)`;
    const cell = cellAt(e.clientX, e.clientY);
    ghost.classList.toggle('delete', drag.mode === 'op' && cell.outside);
    ghost.classList.toggle('away', drag.mode === 'tool' && cell.outside);
    if (!hoverCell || cell.col !== hoverCell.col || cell.q !== hoverCell.q || cell.outside !== hoverCell.outside) {
      hoverCell = cell;
      render();
    }
  }
}

function onDragEnd(e: PointerEvent): void {
  const d = drag;
  if (!d) return;
  const cell = cellAt(e.clientX, e.clientY);
  const hadGhost = !!ghost;
  endDrag();
  if (d.mode === 'tool') {
    if (hadGhost && !cell.outside) place(d.tool, cell.col, cell.q);
    return;
  }
  if (!d.moved) {
    // A click on a gate selects it (or deselects it).
    store.set({ selectedOp: store.s.selectedOp === d.id ? null : d.id, armed: null }, 'select', 'tool');
    return;
  }
  if (cell.outside) {
    store.edit(deleteOp(store.s.circuit, d.id), { selectedOp: null });
    return;
  }
  const next = moveOp(store.s.circuit, d.id, d.part, cell.col, cell.q);
  if (next) store.edit(next);
  else { shake(); render(); }
}

function endDrag(): void {
  drag = null;
  hoverCell = null;
  ghost?.remove();
  ghost = null;
  document.body.classList.remove('dragging-tool');
  render();
}

// ------------------------------------------------------------------------------------------------
// The popover for a selected gate: angle, controls, delete.

function renderPopover(): void {
  const id = store.s.selectedOp;
  const found = id ? findOp(store.s.circuit, id) : null;
  if (!found || drag) { popover.hidden = true; popoverKey = ''; return; }
  const { op, col } = found;
  const top = Math.max(...[...op.targets, ...op.controls]);
  const wasOpen = !popover.hidden;
  popover.hidden = false;
  const left = scroller.offsetLeft + colX(col) - 20 - scroller.scrollLeft;
  popover.style.left = `${Math.max(8, Math.min(left, root.clientWidth - 258))}px`;
  popover.style.top = `${scroller.offsetTop + rowY(top) + 30}px`;
  // Rebuilding on every angle change would destroy the slider under the user's finger mid-drag.
  const key = `${op.id}|${op.kind}|${op.controls.length}`;
  if (wasOpen && key === popoverKey) {
    const input = popover.querySelector<HTMLInputElement>('.angle-input');
    const range = popover.querySelector<HTMLInputElement>('input[type=range]');
    if (input && document.activeElement !== input) input.value = fmtAngle(op.angle ?? 0);
    if (range && document.activeElement !== range) range.value = String(op.angle ?? 0);
    return;
  }
  popoverKey = key;
  const items: HTMLElement[] = [];
  if (isRotation(op.kind)) {
    const angle = op.angle ?? 0;
    const input = h('input', { class: 'angle-input', value: fmtAngle(angle), 'aria-label': t('angle'), spellcheck: 'false' });
    const range = h('input', { type: 'range', min: -2 * Math.PI, max: 2 * Math.PI, step: Math.PI / 48, value: angle, 'aria-label': t('angle') });
    const apply = (a: number, commit: boolean) => {
      const next = updateOp(store.s.circuit, op.id, { angle: a });
      if (!next) return;
      if (commit) store.edit(next);
      else store.set({ circuit: next, counts: null }, 'circuit');
    };
    range.addEventListener('pointerdown', () => store.edit(store.s.circuit));
    range.addEventListener('input', () => {
      const a = Number(range.value);
      input.value = fmtAngle(a);
      apply(a, false);
    });
    input.addEventListener('change', () => {
      const a = parseAngle(input.value);
      if (a === null) { input.classList.add('bad'); return; }
      input.classList.remove('bad');
      apply(a, true);
    });
    const quick = h('div', { class: 'quick' }, ...[Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) =>
      h('button', { class: 'chip-btn', onclick: () => apply(a, true) }, fmtAngle(a))));
    items.push(h('label', { class: 'pop-row' }, h('span', {}, t('angle')), input), range, quick);
  }
  const actions = h('div', { class: 'pop-actions' });
  if (op.controls.length && op.kind !== 'SWAP' || (op.kind === 'SWAP' && op.controls.length)) {
    actions.appendChild(h('button', { class: 'text-btn', onclick: () => { const nx = updateOp(store.s.circuit, op.id, { controls: [] }); if (nx) store.edit(nx); } }, t('removeControls')));
  }
  actions.appendChild(h('button', { class: 'text-btn danger', onclick: () => store.edit(deleteOp(store.s.circuit, op.id), { selectedOp: null }) }, t('delete')));
  items.push(actions);
  popover.replaceChildren(...items);
}

// ------------------------------------------------------------------------------------------------
// Keyboard

function onKey(e: KeyboardEvent): void {
  const target = e.target instanceof Element ? e.target : document.body;
  if (target.closest('input, textarea, select, [contenteditable]')) return;
  if (e.key === 'Escape') {
    if (store.s.armed || store.s.selectedOp) store.set({ armed: null, selectedOp: null }, 'tool', 'select');
    return;
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && store.s.selectedOp) {
    e.preventDefault();
    store.edit(deleteOp(store.s.circuit, store.s.selectedOp), { selectedOp: null });
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) store.redo();
    else store.undo();
  }
}
