# Lattice — see the answer assemble

**Core idea:** the circuit is a score, the state is its sound, and a persistent “Interference Lens” shows complex amplitudes split, rotate, and recombine into an answer.

**Product name:** **Lattice** — short, language-neutral, and suggestive of crossing paths without borrowing an existing composer’s visual language.

## Screen layout

A thin top bar holds the mark, experiment name, presets, EN/RU/ES, share/export, and a quiet **Get the book ↗** link. The workspace has three parts:

1. **Circuit score:** qubit rails occupy the upper-left. A narrow gate shelf supports click-to-place and drag/drop; selected gates expose angle, move, and delete inline. Columns feel like generous beats, not a dense grid.
2. **State inspector:** exact-state bars, reduced Bloch spheres, and Shots are switchable views. Hover/focus shows `amplitude · probability · phase`; Shots adds count and a histogram against the exact outline.
3. **Interference Lens:** a full-width lower stage for ≤3 qubits. It is always discoverable, not hidden behind an “advanced” mode.

Transport sits between circuit and Lens: back, play/pause, forward, named scrubber, and “step 4 of 9”. Presets include Bell, GHZ, Deutsch–Jozsa, Bernstein–Vazirani, Grover, QFT, and Teleportation. Share serializes to the URL; Export offers Qiskit Python and OpenQASM. Qubit count supports 1–8.

## Visual language

Cool near-white `#F7F7FA`, book indigo `#2A2550`, active violet `#6558D9`, and teal `#3E9E8D`. Amber is reserved for destructive interference and measurement. System UI type keeps the instrument immediate; `ui-monospace` carries kets, amplitudes, angles, and code. Hairlines organize space; shadows are nearly absent.

**Phase is a cyclic ring:** `0 teal → +π/2 violet → ±π magenta → −π/2 amber → teal`. Every coloured mark also has a tiny clock-hand notch, so phase survives colour-vision differences. Probability uses only height/width and opacity—never hue.

## Motion principles

Motion explains matrix action in 240–650 ms; reduced-motion mode snaps to the same states.

- On **step**, a playhead crosses the gate; bars morph while phase notches take the shortest rotation.
- On **H**, one ribbon forks into two; on controlled gates, a pulse travels control-to-target before rotation.
- In the Lens, contributors translate **head-to-tail**; opposing vectors meet and resolve into a crossed zero.
- Bloch arrows rotate in sync; entanglement retracts an arrow toward the centre.
- Measurement falls as sampled ticks into a histogram while the exact reference remains visible.

## Interference Lens

Each gate is a vertical time seam. Basis states sit left and right; amplitude ribbons show non-zero transitions. Width is magnitude, colour/clock notch is phase, and crossings bundle to avoid spaghetti. Selecting a destination opens its **vector sum tray**: incoming complex arrows are translated (not rotated) head-to-tail on a faint complex plane. The indigo resultant drives the matching bar above. Near zero, it contracts into an amber crossed ring labelled **cancelled**. A plain-language caption says: “Two paths arrive at `|01⟩` with opposite phase. They cancel.”

**Innovative interaction — Cancel Lens:** press and hold any state bar or ket to isolate that outcome’s ancestry across the circuit. Contributors come forward; unrelated paths fade; “phase debt” brackets mark where a later gate could cancel them. The outcome stays pinned while scrubbing backward, answering the beginner’s real question: *where did this answer come from?*

## Stepping and mobile

Steps land **between** columns. State and Bloch views always describe that boundary; the next gate is outlined and labelled, removing before/after ambiguity. Back remains deterministic until shots run. Play pauses on the first cancellation or entanglement event with one explanatory sentence.

On tablets the inspector becomes a drawer. On phones the circuit pans horizontally with sticky qubit labels and a bottom gate shelf; transport stays above it. State and Lens become full-width sheets, and selecting a bar jumps to its paths. Dense 4–8 qubit states use a scrollable compact plot. Editing, presets, shots, sharing, export, language, and book link remain in the top overflow menu.
