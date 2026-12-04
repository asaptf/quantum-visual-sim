// Gate glyphs, shared by the circuit and the gate dock.

import { isRotation, type GateKind } from '../sim/circuit';
import { s } from './dom';
import { fmtAngle } from './format';
import type { Tool } from './store';

export const GATE = 40;

/** A boxed single-qubit gate centred at (x, y). */
export function gateBox(kind: GateKind, x: number, y: number, angle?: number): SVGGElement {
  const g = s('g', { class: `glyph glyph-${kind.toLowerCase()}` });
  const half = GATE / 2;
  g.appendChild(s('rect', { x: x - half, y: y - half, width: GATE, height: GATE, rx: 11, class: 'box' }));
  if (kind === 'M') {
    g.appendChild(s('path', { d: `M${x - 11},${y + 7} A12,12 0 0 1 ${x + 11},${y + 7}`, class: 'meter' }));
    g.appendChild(s('path', { d: `M${x},${y + 7} L${x + 7},${y - 6}`, class: 'meter needle' }));
    return g;
  }
  const rot = isRotation(kind);
  g.appendChild(s('text', { x: rot ? x - 1 : x, y: rot && angle !== undefined ? y - 5 : y + 1, class: 'label' }, rot ? 'R' : kind));
  if (rot) {
    const sub = s('text', { x: x + 8, y: (angle !== undefined ? y - 5 : y + 1) + 6, class: 'sub' }, kind[1].toLowerCase());
    g.appendChild(sub);
    if (angle !== undefined) g.appendChild(s('text', { x, y: y + 12, class: 'angle' }, fmtAngle(angle)));
  }
  return g;
}

export function controlDot(x: number, y: number): SVGCircleElement {
  return s('circle', { cx: x, cy: y, r: 6, class: 'ctrl' });
}

export function plusTarget(x: number, y: number): SVGGElement {
  return s('g', { class: 'xtarget' },
    s('circle', { cx: x, cy: y, r: 14 }),
    s('path', { d: `M${x - 14},${y}H${x + 14}M${x},${y - 14}V${y + 14}` }));
}

export function swapCross(x: number, y: number): SVGPathElement {
  return s('path', { d: `M${x - 8},${y - 8}L${x + 8},${y + 8}M${x + 8},${y - 8}L${x - 8},${y + 8}`, class: 'swapx' });
}

/** A small standalone icon for a tool (dock buttons, drag ghost). */
export function toolIcon(tool: Tool, size = 40): SVGSVGElement {
  const svg = s('svg', { width: size, height: size, viewBox: '0 0 48 48', class: 'tool-icon', 'aria-hidden': 'true' });
  const c = 24;
  switch (tool) {
    case 'CNOT':
      svg.append(s('line', { x1: c, x2: c, y1: 8, y2: 30, class: 'wire-v' }), controlDot(c, 9), plusTarget(c, 32));
      svg.querySelector('.xtarget')!.setAttribute('transform', `translate(${c} 32) scale(.72) translate(${-c} -32)`);
      break;
    case 'CZ':
      svg.append(s('line', { x1: c, x2: c, y1: 10, y2: 38, class: 'wire-v' }), controlDot(c, 10), controlDot(c, 38));
      break;
    case 'SWAP':
      svg.append(s('line', { x1: c, x2: c, y1: 11, y2: 37, class: 'wire-v' }), swapCross(c, 11), swapCross(c, 37));
      break;
    case 'CTRL':
      svg.append(controlDot(c, c));
      break;
    default:
      svg.append(gateBox(tool, c, c));
  }
  return svg;
}
