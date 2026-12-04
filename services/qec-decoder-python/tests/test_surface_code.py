"""Unit tests for Rotated Planar Surface Code [[d^2, 1, d]], MWPM Decoder & Lambda Scaling."""

from __future__ import annotations

import math
import pytest

from app.surface_code import (
    SUPPORTED_DISTANCES,
    THRESHOLD_P,
    Mulberry32,
    analytic_logical_error_rate,
    build_rotated_surface_code,
    compute_lambda_factor,
    compute_threshold_curve,
    decode_surface_code,
    extract_syndromes,
    inject_seeded_errors,
)


@pytest.mark.parametrize("d", SUPPORTED_DISTANCES)
def test_rotated_lattice_qubit_and_stabilizer_counts(d: int) -> None:
    lattice = build_rotated_surface_code(d)
    assert len(lattice.data_qubits) == d * d
    assert len(lattice.stabilizers) == d * d - 1
    assert len(lattice.x_stabilizers) == (d * d - 1) // 2
    assert len(lattice.z_stabilizers) == (d * d - 1) // 2


@pytest.mark.parametrize("d", SUPPORTED_DISTANCES)
def test_all_x_and_z_stabilizers_commute(d: int) -> None:
    lattice = build_rotated_surface_code(d)
    for x_stab in lattice.x_stabilizers:
        x_set = set(x_stab.data_qubit_ids)
        for z_stab in lattice.z_stabilizers:
            overlap = len(x_set & set(z_stab.data_qubit_ids))
            assert overlap % 2 == 0, f"{x_stab.id} and {z_stab.id} overlap by {overlap}"


@pytest.mark.parametrize("d", SUPPORTED_DISTANCES)
def test_logical_operators_commute_with_stabilizers_and_anticommute_each_other(d: int) -> None:
    lattice = build_rotated_surface_code(d)
    lx = set(lattice.logical_x_qubits)
    lz = set(lattice.logical_z_qubits)

    assert len(lx) == d
    assert len(lz) == d
    # X_L and Z_L overlap on exactly 1 qubit -> anti-commute
    assert len(lx & lz) == 1

    # X_L commutes with all Z stabilizers
    for z_stab in lattice.z_stabilizers:
        assert len(lx & set(z_stab.data_qubit_ids)) % 2 == 0
    # Z_L commutes with all X stabilizers
    for x_stab in lattice.x_stabilizers:
        assert len(lz & set(x_stab.data_qubit_ids)) % 2 == 0


def test_invalid_distance_raises() -> None:
    with pytest.raises(ValueError, match="Unsupported surface code distance"):
        build_rotated_surface_code(4)
    with pytest.raises(ValueError, match="Unsupported surface code distance"):
        build_rotated_surface_code(13)


def test_mulberry32_cross_runtime_deterministic_vectors() -> None:
    rng = Mulberry32(42)
    vals = [round(rng.next_float(), 10) for _ in range(5)]
    rng2 = Mulberry32(42)
    vals2 = [round(rng2.next_float(), 10) for _ in range(5)]
    assert vals == vals2
    assert all(0.0 <= v < 1.0 for v in vals)
    assert len(set(vals)) == 5


def test_single_x_error_always_corrected_on_d3() -> None:
    for qid in range(9):
        res = decode_surface_code(distance=3, physical_error_rate=0.004, injected_x_errors=[qid], injected_z_errors=[])
        assert res["counts"]["residual_defect_count"] == 0
        assert res["logical_x_error"] is False
        assert res["logical_z_error"] is False
        assert res["logical_success"] is True


def test_single_z_error_always_corrected_on_d3() -> None:
    for qid in range(9):
        res = decode_surface_code(distance=3, physical_error_rate=0.004, injected_x_errors=[], injected_z_errors=[qid])
        assert res["counts"]["residual_defect_count"] == 0
        assert res["logical_x_error"] is False
        assert res["logical_z_error"] is False
        assert res["logical_success"] is True


def test_weight_two_x_error_on_d5_corrected_cleanly() -> None:
    # d=5 has error-correcting capability t = (5-1)//2 = 2
    res = decode_surface_code(
        distance=5,
        physical_error_rate=0.004,
        injected_x_errors=[6, 12],
        injected_z_errors=[3, 18],
    )
    assert res["counts"]["residual_defect_count"] == 0
    assert res["logical_success"] is True
    assert len(res["matching_chains"]) >= 2


def test_weight_two_column_x_error_causes_logical_x_failure_on_d3() -> None:
    # Two X errors along col 0 on d=3 exceed t=1 and cause a logical X flip
    res = decode_surface_code(
        distance=3,
        physical_error_rate=0.004,
        injected_x_errors=[0, 3],
        injected_z_errors=[],
    )
    assert res["counts"]["residual_defect_count"] == 0
    assert res["logical_x_error"] is True
    assert res["logical_z_error"] is False
    assert res["logical_success"] is False


def test_weight_two_row_z_error_causes_logical_z_failure_on_d3() -> None:
    # Two Z errors along row 0 on d=3 exceed t=1 and cause a logical Z flip
    res = decode_surface_code(
        distance=3,
        physical_error_rate=0.004,
        injected_x_errors=[],
        injected_z_errors=[0, 1],
    )
    assert res["counts"]["residual_defect_count"] == 0
    assert res["logical_x_error"] is False
    assert res["logical_z_error"] is True
    assert res["logical_success"] is False


def test_zero_errors_yields_trivial_success() -> None:
    res = decode_surface_code(distance=7, physical_error_rate=0.0, seed=1)
    assert res["counts"]["injected_x_count"] == 0
    assert res["counts"]["injected_z_count"] == 0
    assert res["counts"]["syndrome_defect_count"] == 0
    assert res["counts"]["matching_chain_count"] == 0
    assert res["logical_success"] is True


@pytest.mark.parametrize("d", SUPPORTED_DISTANCES)
def test_mwpm_guarantees_zero_residual_syndromes_across_distances(d: int) -> None:
    for seed in (7, 42, 108):
        res = decode_surface_code(distance=d, physical_error_rate=0.02, seed=seed)
        assert res["counts"]["residual_defect_count"] == 0
        assert res["residual_syndromes"] == []


def test_high_noise_greedy_2opt_path_cancels_all_syndromes() -> None:
    # Force > 14 syndrome defects on d=11 to exercise the deterministic greedy + 2-opt MWPM branch
    res = decode_surface_code(distance=11, physical_error_rate=0.18, seed=99)
    assert res["counts"]["syndrome_defect_count"] > 14
    assert res["counts"]["residual_defect_count"] == 0


def test_syndrome_extraction_xor_parity_cancellation() -> None:
    # Two X errors inside the same interior Z stabilizer cancel its parity back to 0
    lattice = build_rotated_surface_code(3)
    interior_z = [s for s in lattice.z_stabilizers if s.weight == 4][0]
    q0, q1 = interior_z.data_qubit_ids[0], interior_z.data_qubit_ids[1]
    z_syn, x_syn = extract_syndromes(lattice, [q0, q1], [])
    assert interior_z.id not in z_syn
    assert x_syn == []


def test_seeded_injection_is_deterministic_and_sensitive_to_seed() -> None:
    x1, z1 = inject_seeded_errors(9, 0.05, 12345)
    x2, z2 = inject_seeded_errors(9, 0.05, 12345)
    x3, z3 = inject_seeded_errors(9, 0.05, 54321)
    assert (x1, z1) == (x2, z2)
    assert (x1, z1) != (x3, z3)


def test_threshold_crossing_exact_at_p_th() -> None:
    # At p == p_th (0.01), p_L = 0.1 * (1)^((d+1)/2) = 0.1 for ALL distances d
    for d in SUPPORTED_DISTANCES:
        assert math.isclose(analytic_logical_error_rate(THRESHOLD_P, d), 0.1, rel_tol=1e-12)


def test_below_threshold_larger_distance_suppresses_error_exponentially() -> None:
    p = 0.004
    rates = [analytic_logical_error_rate(p, d) for d in SUPPORTED_DISTANCES]
    for prev, curr in zip(rates, rates[1:]):
        assert curr < prev
        ratio = prev / curr
        assert math.isclose(ratio, compute_lambda_factor(p), rel_tol=1e-9)


def test_above_threshold_larger_distance_degrades_logical_rate() -> None:
    p = 0.015
    rates = [analytic_logical_error_rate(p, d) for d in SUPPORTED_DISTANCES]
    assert rates[-1] > rates[0]
    assert compute_lambda_factor(p) < 1.0


def test_threshold_curve_recommendations_and_regime() -> None:
    below = compute_threshold_curve(focus_p=0.004)
    assert below["regime"] == "BELOW_THRESHOLD"
    assert math.isclose(below["lambda_factor"], 2.5, rel_tol=1e-6)
    assert len(below["series"]) == 5
    for rec in below["target_recommendations"]:
        assert rec["achievable"] is True
        assert rec["required_distance"] >= 3
        assert rec["required_distance"] % 2 == 1

    above = compute_threshold_curve(focus_p=0.015)
    assert above["regime"] == "ABOVE_THRESHOLD"
    for rec in above["target_recommendations"]:
        assert rec["achievable"] is False
        assert rec["required_distance"] is None


def test_decode_audit_hash_determinism() -> None:
    r1 = decode_surface_code(distance=5, physical_error_rate=0.008, seed=77)
    r2 = decode_surface_code(distance=5, physical_error_rate=0.008, seed=77)
    r3 = decode_surface_code(distance=5, physical_error_rate=0.008, seed=78)
    assert r1["audit_hash"] == r2["audit_hash"]
    assert len(r1["audit_hash"]) == 16
    assert r1["audit_hash"] != r3["audit_hash"]
