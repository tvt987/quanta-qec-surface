"""Google Stim Circuit Exporter for Rotated Planar Surface Code Memory Experiments."""

from __future__ import annotations

from typing import Dict, List, Literal

from app.surface_code import (
    analytic_logical_error_rate,
    build_rotated_surface_code,
    compute_lambda_factor,
    validate_distance,
)


def export_stim_circuit(
    distance: int = 5,
    rounds: int = 3,
    physical_error_rate: float = 0.004,
    basis: Literal["Z", "X"] = "Z",
) -> Dict[str, object]:
    """Generate a valid Google Stim (.stim) rotated surface code memory circuit."""
    d = validate_distance(distance)
    if rounds < 1 or rounds > 25:
        raise ValueError("rounds must be between 1 and 25")
    if physical_error_rate < 0.0 or physical_error_rate > 0.25:
        raise ValueError("physical_error_rate must be between 0.0 and 0.25")
    if basis not in ("Z", "X"):
        raise ValueError("basis must be 'Z' or 'X'")

    lattice = build_rotated_surface_code(d)
    data_count = len(lattice.data_qubits)
    ancilla_count = len(lattice.stabilizers)
    total_qubits = data_count + ancilla_count

    # Assign contiguous Stim indices:
    # 0 .. d^2-1 -> data qubits
    # d^2 .. 2*d^2-2 -> ancilla stabilizers (X first, then Z)
    ancilla_index: Dict[str, int] = {}
    for offset, stab in enumerate(lattice.stabilizers):
        ancilla_index[stab.id] = data_count + offset

    p = physical_error_rate
    p_str = f"{p:.6f}".rstrip("0").rstrip(".") or "0"
    lines: List[str] = [
        f"# Quanta QEC Surface v3.0 — Rotated Planar Surface Code [[{data_count}, 1, {d}]]",
        f"# Memory-{basis} Experiment | rounds={rounds} | p={p_str} | threshold=0.01",
    ]

    # QUBIT_COORDS declarations (scaled by 2 so all coordinates are integers)
    for q in lattice.data_qubits:
        lines.append(f"QUBIT_COORDS({q.col * 2}, {q.row * 2}) {q.id}")
    for stab in lattice.stabilizers:
        a_idx = ancilla_index[stab.id]
        lines.append(
            f"QUBIT_COORDS({int(round(stab.col * 2))}, {int(round(stab.row * 2))}) {a_idx}"
        )

    data_ids_str = " ".join(str(q.id) for q in lattice.data_qubits)
    ancilla_ids_str = " ".join(str(ancilla_index[s.id]) for s in lattice.stabilizers)
    x_ancilla_ids_str = " ".join(str(ancilla_index[s.id]) for s in lattice.x_stabilizers)

    # Reset all qubits
    if basis == "Z":
        lines.append(f"R {data_ids_str} {ancilla_ids_str}")
    else:
        lines.append(f"RX {data_ids_str}")
        lines.append(f"R {ancilla_ids_str}")
    lines.append("TICK")

    # Pre-compute 4-layer CX pairs for each stabilizer round
    cx_layers: List[List[int]] = [[], [], [], []]
    cx_count_per_round = 0
    for stab in lattice.stabilizers:
        a_idx = ancilla_index[stab.id]
        for slot, dq_id in enumerate(stab.data_qubit_ids):
            if stab.stab_type == "X":
                cx_layers[slot].extend([a_idx, dq_id])
            else:
                cx_layers[slot].extend([dq_id, a_idx])
            cx_count_per_round += 1

    detector_count = 0
    total_cx_gates = 0

    for r_idx in range(rounds):
        lines.append(f"# --- Syndrome Extraction Round {r_idx + 1} ---")
        if p > 0:
            lines.append(f"DEPOLARIZE1({p_str}) {data_ids_str}")
        lines.append(f"H {x_ancilla_ids_str}")
        lines.append("TICK")

        for layer in cx_layers:
            if not layer:
                continue
            pair_str = " ".join(str(x) for x in layer)
            lines.append(f"CX {pair_str}")
            if p > 0:
                lines.append(f"DEPOLARIZE2({p_str}) {pair_str}")
            lines.append("TICK")
            total_cx_gates += len(layer) // 2

        lines.append(f"H {x_ancilla_ids_str}")
        lines.append("TICK")
        if p > 0:
            lines.append(f"X_ERROR({p_str}) {ancilla_ids_str}")
        lines.append(f"MR {ancilla_ids_str}")

        # Emit DETECTOR annotations
        for offset, stab in enumerate(lattice.stabilizers):
            rec_curr = -(ancilla_count - offset)
            x_coord = int(round(stab.col * 2))
            y_coord = int(round(stab.row * 2))
            if r_idx == 0:
                if stab.stab_type == basis:
                    lines.append(f"DETECTOR({x_coord}, {y_coord}, 0) rec[{rec_curr}]")
                    detector_count += 1
            else:
                rec_prev = rec_curr - ancilla_count
                lines.append(
                    f"DETECTOR({x_coord}, {y_coord}, {r_idx}) rec[{rec_curr}] rec[{rec_prev}]"
                )
                detector_count += 1
        lines.append("TICK")

    # Final data-qubit measurement in chosen logical basis
    lines.append(f"# --- Final Data Readout ({basis}-Basis) ---")
    if p > 0:
        err_gate = "X_ERROR" if basis == "Z" else "Z_ERROR"
        lines.append(f"{err_gate}({p_str}) {data_ids_str}")
    meas_gate = "M" if basis == "Z" else "MX"
    lines.append(f"{meas_gate} {data_ids_str}")

    # Final spatial detectors matching data measurements against last ancilla round
    target_stabs = lattice.z_stabilizers if basis == "Z" else lattice.x_stabilizers
    for stab in target_stabs:
        stab_offset = ancilla_index[stab.id] - data_count
        recs = [f"rec[{-(data_count - dq_id)}]" for dq_id in stab.data_qubit_ids]
        anc_rec = -(data_count + (ancilla_count - stab_offset))
        recs.append(f"rec[{anc_rec}]")
        x_coord = int(round(stab.col * 2))
        y_coord = int(round(stab.row * 2))
        lines.append(f"DETECTOR({x_coord}, {y_coord}, {rounds}) " + " ".join(recs))
        detector_count += 1

    # Logical observable (Z_L on row 0 for basis Z; X_L on col 0 for basis X)
    obs_qubits = lattice.logical_z_qubits if basis == "Z" else lattice.logical_x_qubits
    obs_recs = " ".join(f"rec[{-(data_count - qid)}]" for qid in obs_qubits)
    lines.append(f"OBSERVABLE_INCLUDE(0) {obs_recs}")

    stim_text = "\n".join(lines) + "\n"

    return {
        "distance": d,
        "rounds": rounds,
        "basis": basis,
        "physical_error_rate": p,
        "lambda_factor": round(compute_lambda_factor(p), 4),
        "analytic_logical_error_rate": analytic_logical_error_rate(p, d),
        "metrics": {
            "data_qubits": data_count,
            "ancilla_qubits": ancilla_count,
            "total_qubits": total_qubits,
            "detector_count": detector_count,
            "cx_gate_count": total_cx_gates,
            "line_count": len(lines),
        },
        "stim_circuit": stim_text,
    }
