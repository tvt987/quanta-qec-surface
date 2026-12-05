"""Cross-language parity verification against shared tests/golden_vectors.json."""

from __future__ import annotations

import json
import math
from pathlib import Path

import pytest

from app.cryo_budget import compute_cryo_thermal_budget
from app.stim_exporter import export_stim_circuit
from app.surface_code import (
    Mulberry32,
    analytic_logical_error_rate,
    build_rotated_surface_code,
    compute_lambda_factor,
    compute_physical_logical_overhead,
    compute_transmon_decoherence_fidelity,
    decode_surface_code,
    run_monte_carlo_batch,
)

GOLDEN_PATH = Path(__file__).resolve().parents[3] / "tests" / "golden_vectors.json"
GOLDEN = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))


def test_golden_schema_and_threshold() -> None:
    assert GOLDEN["schema"] == "quanta-qec-surface/golden-vectors/v4.0"
    assert GOLDEN["threshold_p"] == 0.01


def test_golden_mulberry32_parity() -> None:
    for seed, key in ((42, "seed_42"), (3366, "seed_3366")):
        rng = Mulberry32(seed)
        got = [round(rng.next_float(), 12) for _ in range(8)]
        assert got == GOLDEN["mulberry32"][key]


@pytest.mark.parametrize("vec", GOLDEN["topology_and_overhead"], ids=lambda v: f"d{v['distance']}")
def test_golden_topology_and_overhead(vec: dict) -> None:
    d = vec["distance"]
    lat = build_rotated_surface_code(d)
    assert len(lat.data_qubits) == vec["data_qubits"]
    assert len(lat.x_stabilizers) == vec["x_stabilizers"]
    assert len(lat.z_stabilizers) == vec["z_stabilizers"]
    assert len(lat.stabilizers) == vec["total_stabilizers"]
    assert list(lat.logical_x_qubits) == vec["logical_x_qubits"]
    assert list(lat.logical_z_qubits) == vec["logical_z_qubits"]

    overlaps = set()
    for xs in lat.x_stabilizers:
        xset = set(xs.data_qubit_ids)
        for zs in lat.z_stabilizers:
            ov = len(xset & set(zs.data_qubit_ids))
            assert ov in (0, 2)
            overlaps.add(ov)
    assert sorted(overlaps) == vec["commutation_overlaps"]

    ov1 = compute_physical_logical_overhead(d, 1)
    assert ov1["physical_qubits_per_logical"] == vec["physical_per_logical"]
    assert ov1["correctable_weight_t"] == vec["correctable_weight_t"]
    assert round(float(ov1["code_rate"]), 12) == vec["code_rate"]
    ov10 = compute_physical_logical_overhead(d, 10)
    assert ov10["total_physical_qubits"] == vec["total_physical_10_logical"]


@pytest.mark.parametrize("vec", GOLDEN["decode_vectors"], ids=lambda v: v["id"])
def test_golden_mwpm_decode_parity(vec: dict) -> None:
    inp = vec["input"]
    exp = vec["expected"]
    res = decode_surface_code(
        distance=inp["distance"],
        physical_error_rate=inp["p"],
        seed=inp["seed"],
        injected_x_errors=inp["x"],
        injected_z_errors=inp["z"],
    )
    assert res["injected_x_errors"] == exp["injected_x_errors"]
    assert res["injected_z_errors"] == exp["injected_z_errors"]
    assert res["z_syndromes"] == exp["z_syndromes"]
    assert res["x_syndromes"] == exp["x_syndromes"]
    assert res["recovery_x"] == exp["recovery_x"]
    assert res["recovery_z"] == exp["recovery_z"]
    assert res["counts"]["residual_defect_count"] == 0
    assert res["counts"]["residual_defect_count"] == exp["residual_defect_count"]
    assert res["counts"]["matching_chain_count"] == exp["matching_chain_count"]
    assert res["counts"]["total_mwpm_weight"] == exp["total_mwpm_weight"]
    assert res["logical_x_error"] is exp["logical_x_error"]
    assert res["logical_z_error"] is exp["logical_z_error"]
    assert res["logical_success"] is exp["logical_success"]
    assert math.isclose(float(res["lambda_factor"]), exp["lambda_factor"], rel_tol=1e-9)
    assert math.isclose(
        float(res["analytic_logical_error_rate"]),
        exp["analytic_logical_error_rate"],
        rel_tol=1e-12,
    )


def test_golden_suppression_law_all_points() -> None:
    for vec in GOLDEN["suppression_vectors"]:
        lam = compute_lambda_factor(vec["p"])
        p_l = analytic_logical_error_rate(vec["p"], vec["distance"])
        assert math.isclose(lam, vec["lambda_factor"], rel_tol=1e-8)
        assert math.isclose(p_l, vec["analytic_p_l"], rel_tol=1e-12)


@pytest.mark.parametrize("vec", GOLDEN["decoherence_vectors"], ids=lambda v: v["id"])
def test_golden_transmon_decoherence_fidelity(vec: dict) -> None:
    inp = vec["input"]
    exp = vec["expected"]
    got = compute_transmon_decoherence_fidelity(
        t1_us=inp["t1_us"],
        t2_us=inp["t2_us"],
        cycle_ns=inp["cycle_ns"],
        temp_mk=inp["temp_mk"],
        freq_ghz=inp["freq_ghz"],
    )
    assert got["t2_effective_us"] == exp["t2_effective_us"]
    assert got["t2_effective_us"] <= 2.0 * inp["t1_us"]
    for key in (
        "amplitude_damping_prob",
        "phase_damping_prob",
        "process_fidelity",
        "average_fidelity",
        "cycle_decoherence_error",
        "thermal_photon_occupation",
        "thermal_excitation_error",
        "effective_physical_error_rate",
    ):
        assert math.isclose(float(got[key]), float(exp[key]), rel_tol=1e-11, abs_tol=1e-15)


@pytest.mark.parametrize("vec", GOLDEN["cryo_vectors"], ids=lambda v: v["id"])
def test_golden_five_stage_cryo_budget(vec: dict) -> None:
    inp = vec["input"]
    exp = vec["expected"]
    got = compute_cryo_thermal_budget(
        physical_qubits=inp["physical_qubits"],
        code_distance=inp["code_distance"],
        readout_mux=inp["readout_mux"],
        cryo_architecture=inp["cryo_architecture"],
    )
    assert got["qubits_per_logical"] == exp["qubits_per_logical"]
    assert got["logical_qubit_capacity"] == exp["logical_qubit_capacity"]
    assert got["bottleneck_stage"] == exp["bottleneck_stage"]
    assert got["equilibrium_mxc_temp_mk"] == exp["equilibrium_mxc_temp_mk"]
    assert got["thermal_photon_occupation"] == exp["thermal_photon_occupation"]
    assert got["cryostat_modules_required"] == exp["cryostat_modules_required"]
    assert got["max_single_cryostat_qubits"] == exp["max_single_cryostat_qubits"]
    assert got["five_stage_cascade"] == exp["five_stage_cascade"]
    assert len(got["five_stage_cascade"]) == 5


def test_golden_monte_carlo_batch_parity() -> None:
    for vec in GOLDEN["monte_carlo_vectors"]:
        inp = vec["input"]
        exp = vec["expected"]
        got = run_monte_carlo_batch(
            distance=inp["distance"],
            physical_error_rate=inp["physical_error_rate"],
            base_seed=inp["base_seed"],
            shots=inp["shots"],
        )
        assert got == exp
        assert got["zero_residual_verified"] is True


def test_golden_stim_metrics_parity() -> None:
    for vec in GOLDEN["stim_vectors"]:
        inp = vec["input"]
        exp = vec["expected"]
        got = export_stim_circuit(
            distance=inp["distance"],
            rounds=inp["rounds"],
            physical_error_rate=inp["physical_error_rate"],
            basis=inp["basis"],
        )
        assert got["metrics"] == exp["metrics"]
        assert got["lambda_factor"] == exp["lambda_factor"]
        assert math.isclose(
            float(got["analytic_logical_error_rate"]),
            float(exp["analytic_logical_error_rate"]),
            rel_tol=1e-12,
        )


def test_transmon_decoherence_invalid_inputs_raise() -> None:
    with pytest.raises(ValueError):
        compute_transmon_decoherence_fidelity(t1_us=0.0)
    with pytest.raises(ValueError):
        compute_transmon_decoherence_fidelity(t2_us=-5.0)
    with pytest.raises(ValueError):
        compute_transmon_decoherence_fidelity(cycle_ns=0.0)
    with pytest.raises(ValueError):
        compute_transmon_decoherence_fidelity(temp_mk=0.0)
    with pytest.raises(ValueError):
        compute_physical_logical_overhead(5, logical_qubits=0)
