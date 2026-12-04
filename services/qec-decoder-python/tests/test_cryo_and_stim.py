"""Unit tests for 15mK Dilution Refrigerator Thermal Budget & Google Stim Circuit Exporter."""

from __future__ import annotations

import pytest

from app.cryo_budget import compute_cryo_thermal_budget
from app.stim_exporter import export_stim_circuit
from app.surface_code import SUPPORTED_DISTANCES


def test_cryo_budget_nominal_at_100_qubits() -> None:
    res = compute_cryo_thermal_budget(
        physical_qubits=100, code_distance=5, readout_mux=8, cryo_architecture="standard_coax"
    )
    assert res["equilibrium_mxc_temp_mk"] == 15.0
    assert res["cryostat_modules_required"] == 1
    assert res["logical_qubit_capacity"] == 100 // 49
    stage_map = {s["stage"]: s for s in res["stages"]}
    assert stage_map["15mK"]["status"] == "NOMINAL"
    assert stage_map["800mK"]["status"] == "NOMINAL"
    assert stage_map["4K"]["status"] == "NOMINAL"


def test_cryo_budget_thermal_overload_at_10000_qubits_standard_coax() -> None:
    res = compute_cryo_thermal_budget(
        physical_qubits=10000, code_distance=7, readout_mux=8, cryo_architecture="standard_coax"
    )
    stage_map = {s["stage"]: s for s in res["stages"]}
    assert stage_map["15mK"]["status"] == "THERMAL_OVERLOAD"
    assert res["equilibrium_mxc_temp_mk"] > 15.0
    assert res["cryostat_modules_required"] > 1
    assert res["bottleneck_stage"] == "15mK"


def test_cryo_heat_load_increases_monotonically_across_scaling_curve() -> None:
    res = compute_cryo_thermal_budget(physical_qubits=1200, code_distance=5, readout_mux=8)
    curve = res["scaling_curve"]
    assert curve[0]["physical_qubits"] == 100
    assert curve[-1]["physical_qubits"] == 10000
    for prev, curr in zip(curve, curve[1:]):
        assert curr["physical_qubits"] > prev["physical_qubits"]
        assert curr["load_15mk_uw"] > prev["load_15mk_uw"]
        assert curr["load_800mk_uw"] > prev["load_800mk_uw"]
        assert curr["load_4k_uw"] > prev["load_4k_uw"]


def test_cryo_architecture_ordering_at_15mk() -> None:
    coax = compute_cryo_thermal_budget(physical_qubits=2000, cryo_architecture="standard_coax")
    cmos = compute_cryo_thermal_budget(physical_qubits=2000, cryo_architecture="cryo_cmos_mux")
    photo = compute_cryo_thermal_budget(physical_qubits=2000, cryo_architecture="photonic_link")

    load_coax = coax["stages"][2]["heat_load_uw"]
    load_cmos = cmos["stages"][2]["heat_load_uw"]
    load_photo = photo["stages"][2]["heat_load_uw"]
    assert load_photo < load_cmos < load_coax
    assert photo["max_single_cryostat_qubits"] > cmos["max_single_cryostat_qubits"] > coax["max_single_cryostat_qubits"]


def test_cryo_readout_mux_reduces_4k_and_15mk_heat_load() -> None:
    mux4 = compute_cryo_thermal_budget(physical_qubits=1000, readout_mux=4)
    mux16 = compute_cryo_thermal_budget(physical_qubits=1000, readout_mux=16)
    assert mux16["stages"][0]["heat_load_uw"] < mux4["stages"][0]["heat_load_uw"]
    assert mux16["stages"][2]["heat_load_uw"] < mux4["stages"][2]["heat_load_uw"]


def test_cryo_invalid_inputs_raise() -> None:
    with pytest.raises(ValueError):
        compute_cryo_thermal_budget(physical_qubits=50)
    with pytest.raises(ValueError):
        compute_cryo_thermal_budget(physical_qubits=20000)
    with pytest.raises(ValueError):
        compute_cryo_thermal_budget(physical_qubits=500, readout_mux=12)
    with pytest.raises(ValueError):
        compute_cryo_thermal_budget(physical_qubits=500, code_distance=4)


@pytest.mark.parametrize("d", SUPPORTED_DISTANCES)
def test_stim_exporter_z_basis_structure(d: int) -> None:
    res = export_stim_circuit(distance=d, rounds=3, physical_error_rate=0.004, basis="Z")
    text = res["stim_circuit"]
    metrics = res["metrics"]
    assert metrics["data_qubits"] == d * d
    assert metrics["ancilla_qubits"] == d * d - 1
    assert metrics["total_qubits"] == 2 * d * d - 1
    assert f"QUBIT_COORDS(0, 0) 0" in text
    assert "OBSERVABLE_INCLUDE(0)" in text
    assert "DETECTOR(" in text
    assert "DEPOLARIZE2(0.004)" in text
    assert "MR " in text


def test_stim_exporter_x_basis_uses_rx_and_mx() -> None:
    res = export_stim_circuit(distance=5, rounds=2, physical_error_rate=0.003, basis="X")
    text = res["stim_circuit"]
    assert "\nRX " in text
    assert "\nMX " in text
    assert "Z_ERROR(0.003)" in text
    assert "OBSERVABLE_INCLUDE(0)" in text


def test_stim_exporter_noiseless_omits_depolarize_instructions() -> None:
    res = export_stim_circuit(distance=3, rounds=2, physical_error_rate=0.0, basis="Z")
    text = res["stim_circuit"]
    assert "DEPOLARIZE1" not in text
    assert "DEPOLARIZE2" not in text
    assert "X_ERROR" not in text
    assert "CX " in text


def test_stim_exporter_validation() -> None:
    with pytest.raises(ValueError):
        export_stim_circuit(distance=5, rounds=0)
    with pytest.raises(ValueError):
        export_stim_circuit(distance=5, rounds=3, physical_error_rate=0.5)
    with pytest.raises(ValueError):
        export_stim_circuit(distance=6, rounds=3)
