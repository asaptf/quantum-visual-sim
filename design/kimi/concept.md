# Recombine

**Core idea:** make every outcome explainable as visible vectors that split, rotate, and recombine—so interference, not gate notation, becomes the protagonist.

## Screen layout
A quiet top bar holds the Recombine mark, language (EN / RU / ES), Share, Export, and a small “Get the book” link. The workspace has two upper panels and one hero panel:

- **Circuit, left:** 1–8 horizontal qubit wires; columns are the unit of time. A compact gate tray contains H, X, Y, Z, S, T, parameterized RX/RY/RZ, CNOT, CZ, SWAP, and measurement. Click or drag to place, drag to move, Delete to remove. Presets open from the circuit title: Bell, GHZ, Deutsch–Jozsa, Bernstein–Vazirani, Grover, QFT, and teleportation.
- **State, right:** up to 256 basis-state bars; height is probability and hue is phase. Hover reveals the full complex amplitude; click asks “why this outcome?” and selects it below. Reduced-state Bloch spheres sit beneath the chart. A State / Shots switch reveals the configurable-shot histogram with exact probabilities overlaid.
- **Interference, full width below:** the selected outcome’s incoming paths and their vector sum. This is the visual center, not an advanced-mode footnote.

The transport is always visible between circuit and state. Export offers Qiskit Python and OpenQASM; Share copies a URL containing circuit, preset, and step.

## Visual language
Cool white surfaces, hairline dividers, deep indigo `#2A2550` for structure, and generous 24–32 px spacing. No ornamental illustration. System sans (`-apple-system`, Segoe UI) keeps the UI neutral; JetBrains Mono-style system mono is used for amplitudes and equations. Phase is a continuous hue wheel: teal `#82B8A8` at 0, violet at π/2, amber `#E0B548` at π, rose at 3π/2. A tiny phase key is always adjacent to the bars. Zero amplitude is hollow, never arbitrarily coloured.

## Motion with meaning
1. **Split:** on H, one path visibly forks; its vector halves in length as the new bars grow.
2. **Rotate:** a phase kick turns the affected amplitude vector around its origin; hue follows the same rotation.
3. **Recombine:** incoming arrows travel into an outcome, then replay head-to-tail in the sum.
4. **Cancel:** opposing arrows return to the origin; the outcome bar collapses and a restrained “0” remains.
5. **Step:** amplitudes interpolate as complex vectors—not crossfading screenshots—while bars, phase, paths, and Bloch arrows stay synchronized. Reduced-motion mode replaces travel with immediate state changes.

## Interference view
For ≤3 qubits, choose any output basis state. The left side lists every nonzero path from the previous basis states, with source amplitude, gate coefficient, signed contribution, and phase-coloured arrow. Curves converge on the selected output. The right side replays those same contribution vectors head-to-tail, numbered in source order. The resultant is explicit: `+0.25 − 0.25 − 0.25 + 0.25 = 0`. Cancelled outputs receive a hollow origin marker; constructive outputs show one long resultant. Switching outputs preserves the incoming state, making it easy to compare why `|00⟩` vanishes while `|11⟩` survives. Diagonal gates honestly show a single path rather than inventing interference.

## Innovative interaction: the phase bench
Drag any contribution arrow in the sum to rotate just that path in a clearly labelled **what-if, non-unitary sandbox**. Every outcome’s resultant and bar update live, letting a programmer discover that cancellation is precise, not magical. Release to explore; “Restore circuit” returns to physical execution. Pinning two outcomes also creates a side-by-side cancellation ledger—a direct “why this one, not that one?” comparison not found in conventional circuit simulators.

## Stepping
Back / Play / Next moves one circuit column at a time; Space toggles play and arrow keys step. The active column is isolated, its operation named in plain language, and its duration is about 900 ms. Scrubbing the column timeline supports immediate backward inspection. Measurement remains probabilistic only in Shots view; stepping itself always shows the exact statevector.

## Mobile adaptation
Panels stack in the order Circuit → transport → State → Interference. Wires scroll horizontally while qubit labels and transport remain sticky. Gate tray and outcome selector scroll in one row; angle editing uses a numeric field plus slider. Bloch spheres form a two-column grid. Interference stacks incoming paths above the sum, with tap replacing hover. No operation requires drag precision or a hover-only affordance.
