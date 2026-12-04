# Otherwise — watch the arrows add up

**Core idea:** there is no separate "interference panel". Every step of the circuit *is* the interference animation: each amplitude is an arrow, the gate splits it into paths, the arrows fly to their new basis states and snap head-to-tail there. What survives is the answer; what closes into a loop is cancelled.

**Name:** *Otherwise* — the English echo of «иначе» from «Не быстрее, а иначе». Not faster, otherwise.

## Layout (one screen, three bands)
1. **Score** (top): qubit wires as thin hairlines, gates as quiet rounded glyphs. The playhead is a soft vertical glow on the current column. Click a column to jump.
2. **Stage** (centre, the biggest thing on screen): one *phasor tile* per basis state. A tile is a circle whose radius means amplitude 1. Inside: a filled disc (radius = |a|, so area = probability) and a clock hand (direction = phase). Probability is written under it in large figures. For 4+ qubits the tiles shrink into a compact strip of bars with the same clock-hand notch.
3. **Transport** (bottom): back / play / forward, a scrubber with one tick per column labelled with its gate, and one plain-language caption for the step that just happened ("The paths into |11⟩ arrive pointing opposite ways. They cancel.").
Bloch spheres sit in a narrow column to the right of the stage; the gate dock floats under the score (drag from the dock, or click a gate and then click a wire).

## Visual language
White and system grey (#F5F5F7), system font (SF / Segoe / Roboto), ink #1D1D1F. One brand accent: the book's indigo #2A2550 for UI chrome. Colour is spent **only on phase**: a cyclic ring where 0 = indigo-violet, π/2 = teal, π = amber, 3π/2 = rose. Positive and negative amplitudes are therefore indigo and amber: the book's two colours turn out to be "+" and "−". Every arrow also *points*, so phase never depends on colour alone.

## Motion (all of it explains something)
- **Split** (0–40%): each arrow leaves its tile and travels along a curve to every basis state the gate connects it to, already rotated and scaled by the matrix entry.
- **Recombine** (40–75%): in the destination tile the arrivals line up head-to-tail from the centre.
- **Resolve** (75–100%): a bold resultant arrow is drawn from the centre to the last tip; the contributors fade; the disc grows or shrinks to the new |a|. If the chain closes on itself, the tile flashes once and shows "cancelled".
- Bloch arrows rotate in sync; an entangled qubit's arrow visibly retracts into the sphere.
- Shots: dots drop into the tiles one by one and pile up as a histogram next to the exact disc.
Speed slider (0.25×–2×); reduced-motion jumps straight to the result.

## The innovative bit
**Hold to trace.** Press and hold on any tile: the whole history replays backwards *for that state only*, showing the full sum over paths from |0…0⟩ as one long head-to-tail chain (for small circuits; "312 paths" when there are too many). The beginner sees that a final amplitude is literally a sum of arrows, one per path.

## Mobile
Score scrolls horizontally with sticky wire labels; the stage becomes a 2×2 / 2×4 grid; Bloch spheres move into a swipeable row; the dock becomes a bottom sheet.
