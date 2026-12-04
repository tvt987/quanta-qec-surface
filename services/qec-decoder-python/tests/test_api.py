"""FastAPI integration tests for all Quanta QEC Surface v3.0 HTTP endpoints."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["version"] == "3.0.0"
    assert body["supported_distances"] == [3, 5, 7, 9, 11]
    assert body["threshold_p"] == 0.01


def test_decode_lattice_seeded_endpoint() -> None:
    resp = client.post(
        "/api/v1/qec/decode-lattice",
        json={"distance": 5, "physical_error_rate": 0.004, "seed": 42},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["distance"] == 5
    assert body["counts"]["data_qubits"] == 25
    assert body["counts"]["total_stabilizers"] == 24
    assert body["counts"]["residual_defect_count"] == 0
    assert body["lambda_factor"] == 2.5


def test_decode_lattice_manual_qubit_injection_endpoint() -> None:
    resp = client.post(
        "/api/v1/qec/decode-lattice",
        json={
            "distance": 5,
            "physical_error_rate": 0.004,
            "injected_x_errors": [7],
            "injected_z_errors": [12],
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["injection_mode"] == "manual"
    assert body["injected_x_errors"] == [7]
    assert body["injected_z_errors"] == [12]
    assert body["logical_success"] is True
    assert body["counts"]["residual_defect_count"] == 0
    assert len(body["matching_chains"]) >= 2


def test_decode_lattice_rejects_invalid_distance_and_qubit_bounds() -> None:
    r1 = client.post("/api/v1/qec/decode-lattice", json={"distance": 6})
    assert r1.status_code == 422

    r2 = client.post(
        "/api/v1/qec/decode-lattice",
        json={"distance": 3, "injected_x_errors": [99]},
    )
    assert r2.status_code == 422


def test_threshold_curve_endpoint_default_and_custom() -> None:
    resp = client.post(
        "/api/v1/qec/threshold-curve",
        json={"distances": [3, 5, 7, 9, 11], "p_min": 0.0005, "p_max": 0.02, "points": 20, "focus_p": 0.004},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["threshold_p"] == 0.01
    assert body["regime"] == "BELOW_THRESHOLD"
    assert body["lambda_factor"] == 2.5
    assert len(body["series"]) == 5
    # Verify exact threshold point present
    p_vals = [pt["p"] for pt in body["series"][0]["points"]]
    assert 0.01 in p_vals


def test_threshold_curve_rejects_bad_bounds() -> None:
    resp = client.post(
        "/api/v1/qec/threshold-curve",
        json={"p_min": 0.02, "p_max": 0.005},
    )
    assert resp.status_code == 422


def test_cryo_thermal_budget_endpoint() -> None:
    resp = client.post(
        "/api/v1/cryo/thermal-budget",
        json={
            "physical_qubits": 1500,
            "code_distance": 5,
            "readout_mux": 8,
            "cryo_architecture": "cryo_cmos_mux",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["physical_qubits"] == 1500
    assert body["logical_qubit_capacity"] == 1500 // 49
    assert len(body["stages"]) == 3
    assert len(body["scaling_curve"]) >= 10


def test_cryo_thermal_budget_rejects_invalid_mux_and_qubits() -> None:
    r1 = client.post("/api/v1/cryo/thermal-budget", json={"physical_qubits": 50})
    assert r1.status_code == 422

    r2 = client.post("/api/v1/cryo/thermal-budget", json={"physical_qubits": 500, "readout_mux": 3})
    assert r2.status_code == 422


def test_export_stim_endpoint() -> None:
    resp = client.post(
        "/api/v1/qec/export-stim",
        json={"distance": 5, "rounds": 3, "physical_error_rate": 0.004, "basis": "Z"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["metrics"]["total_qubits"] == 49
    assert body["metrics"]["detector_count"] > 0
    assert "OBSERVABLE_INCLUDE(0)" in body["stim_circuit"]


def test_export_stim_rejects_invalid_basis() -> None:
    resp = client.post(
        "/api/v1/qec/export-stim",
        json={"distance": 5, "rounds": 3, "basis": "Y"},
    )
    assert resp.status_code == 422
