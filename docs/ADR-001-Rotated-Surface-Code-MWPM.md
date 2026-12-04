# ADR-001: Rotated Planar Surface Code [[d^2, 1, d]] & Deterministic Manhattan MWPM Decoder

- **Status**: Accepted
- **Date**: 2026-12-04
- **Component**: `services/qec-decoder-python/app/surface_code.py` & `web/quanta-qec-lab/src/engine/qecEngine.ts`

## Context
Fault-tolerant quantum processors (e.g., Google Willow, IBM Heron planar roadmaps) rely on **Rotated Planar Surface Codes** `[[d^2, 1, d]]` rather than unrotated surface codes `[[2d^2 - 2d + 1, 1, d]]` because rotated patches halve the physical qubit footprint (`2d^2 - 1` total qubits including ancillas) for identical logical distance `d`.

To build a deterministic, auditable QEC workbench with **bit-for-bit parity** between the Python 3.12 FastAPI backend and the browser-side TypeScript digital twin, we need:
1. Exact rotated surface code stabilizer geometry across odd distances `d in {3, 5, 7, 9, 11}`.
2. Provable commutation between all X and Z stabilizers (`|S_X cap S_Z| in {0, 2}`).
3. Exact Minimum-Weight Perfect Matching (MWPM) recovery that guarantees **zero residual syndrome defects** after correction and verifies logical failure algebraically via `X_L` / `Z_L` anti-commutation.

## Decision
1. **Lattice Geometry**:
   - Data qubits sit at integer grid vertices `(r, c)` for `r, c in [0, d-1]` (`d^2` qubits).
   - Interior weight-4 plaquettes alternate `(r + c) % 2 == 0` (X-stabilizers) and `(r + c) % 2 == 1` (Z-stabilizers).
   - Weight-2 boundary stabilizers sit along top/bottom for X (detecting Z errors, with smooth left/right open boundaries) and left/right for Z (detecting X errors, with rough top/bottom open boundaries), totaling `d^2 - 1` ancillas (`(d^2 - 1)/2` each).
   - Logical `X_L` spans column `c = 0`; logical `Z_L` spans row `r = 0`, overlapping on the single corner qubit `(0, 0)`.

2. **Exact Decoding Graph & Hybrid Deterministic MWPM Solver**:
   - Each stabilizer type builds a graph with `(d^2 - 1)/2` real stabilizer nodes plus 2 terminal virtual boundary nodes. Every edge corresponds to a concrete physical data qubit `q`.
   - Shortest-path distances and exact qubit recovery paths between defects and boundaries are computed via deterministic BFS.
   - For defect count `k <= 14`, an **exact O(k * 2^k) bitmask DP solver** computes the globally minimum-weight matching (allowing peer-to-peer and defect-to-boundary pairings).
   - For high-noise stress scenarios (`k > 14`, e.g., `d = 11` at `p = 18%`), a **deterministic sorted-weight greedy + 2-opt local-search solver** guarantees fast convergence and 100% syndrome cancellation identically in Python and TypeScript.

3. **Cross-Runtime PRNG Parity**:
   - Both runtimes implement identical 32-bit unsigned `Mulberry32` arithmetic (`Math.imul` + `>>> 0` in TS, `& 0xFFFFFFFF` masking in Python), allowing identical error shots from any integer seed.

4. **Threshold & Error Suppression Law**:
   - Logical error scaling follows `p_L(p, d) = min(0.5, 0.1 * (p / p_th)^((d + 1) / 2))` with `p_th = 0.01`, yielding Willow-style error suppression factor `Lambda = p_L(d) / p_L(d + 2) = p_th / p`.

## Consequences
- **Positive**: 100% deterministic, zero native C-extension portability risk on Windows/Linux/WASM, zero residual syndromes guaranteed by construction, and exact parity verified in CI tests.
- **Trade-off**: Single-round phenomenological matching is modeled interactively in 3D, while multi-round circuit-level noise is exported verbatim to Google Stim (`.stim`) for external PyMatching/Stim cluster execution.
