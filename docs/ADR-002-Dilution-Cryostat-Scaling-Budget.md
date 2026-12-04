# ADR-002: 15mK Dilution Refrigerator Cryostat Thermal Budget & Qubit Scaling

- **Status**: Accepted
- **Date**: 2026-12-04
- **Component**: `services/qec-decoder-python/app/cryo_budget.py` & `web/quanta-qec-lab/src/engine/cryoEngine.ts`

## Context
Scaling fault-tolerant surface codes from `100` to `10,000` physical superconducting transmon qubits is constrained not only by gate fidelity (`p < p_th = 1.0%`), but critically by the **cryogenic cooling capacity** of dilution refrigerators — especially the **15mK Mixing Chamber (MXC)** stage.

## Decision
We model a three-stage cryogenic cascade calibrated against Bluefors XLD1000-class hardware and published cryogenic wiring budgets (Krinner et al., *EPJ Quantum Technology*, 2019):

| Thermal Stage | Reference Temperature | Baseline Cooling Capacity | Primary Heat Load Sources |
| :--- | :--- | :--- | :--- |
| **4K Pulse-Tube Stage** | `4.0 K` | `1,800,000 uW` (`1.8 W`) | Stainless-steel coax conduction, 20 dB attenuators, HEMT LNA amplifiers |
| **800mK Still Stage** | `0.8 K` | `40,000 uW` (`40 mW`) | 10 dB cold attenuators, NbTi coax thermal anchors |
| **15mK Mixing Chamber (MXC)** | `0.015 K` | `25.0 uW` | Passive NbTi conduction (~4.5 nW/q), active XY/Z attenuation (~15.5 nW/q), multiplexed readout resonators |

### Key Physics Equations
1. **Equilibrium MXC Temperature**:
   - Dilution cooling power scales quadratically with temperature (`Q_dot = alpha * T^2`, with `alpha = 25 uW / (15 mK)^2`).
   - Below `25.0 uW`, closed-loop PID regulation holds `T_mxc = 15.0 mK`.
   - Above `25.0 uW`, equilibrium temperature rises as `T_mxc = sqrt(Q_load / alpha)`, exponentially increasing the 5 GHz Bose-Einstein thermal photon population `n_th = 1 / (exp(h*f / (k_B * T_mxc)) - 1)`.
2. **Architectural Scaling Knobs**:
   - `standard_coax`: Hits single-cryostat 15mK thermal wall around ~1,130 physical qubits (at 8:1 readout MUX).
   - `cryo_cmos_mux`: Shifts control dissipation to the high-capacity `4K` stage, raising single-MXC capacity above ~2,500 physical qubits.
   - `photonic_link`: Replaces metallic microwave lines with ultra-low-conductivity optical fibers, supporting ~4,700+ physical qubits per mixing chamber.

## Consequences
- Gives quantum hardware architects immediate visibility into both **code distance qubit overhead** (`2d^2 - 1` physical qubits per logical qubit) and **modular multi-cryostat cluster count** needed across `100 -> 10,000` physical qubits.
