"""15mK Dilution Refrigerator Cryostat Thermal Budget & Qubit Scaling Model."""

from __future__ import annotations

import math
from typing import Dict, List, Literal

CryoArchitecture = Literal["standard_coax", "cryo_cmos_mux", "photonic_link"]

# Stage baseline cooling powers in micro-Watts (Bluefors XLD1000-class reference)
STAGE_CAPACITY_UW: Dict[str, float] = {
    "4K": 1_800_000.0,   # 1.8 W (dual PT420 pulse-tube stage)
    "800mK": 40_000.0,   # 40 mW (Still stage)
    "15mK": 25.0,        # 25 µW (Mixing Chamber at 15 mK)
}

# Per-qubit heat load coefficients (µW / physical qubit) before readout MUX adjustment.
# Based on Krinner et al. (EPJ Quantum Technology 2019) & modular cryo-engineering scaling.
ARCHITECTURE_PROFILES: Dict[str, Dict[str, float]] = {
    "standard_coax": {
        "drive_4k_uw": 120.0,       # 20 dB attenuators + stainless steel coax conduction
        "readout_4k_uw": 180.0,     # HEMT LNA (~4-6 mW shared across readout MUX)
        "drive_800mk_uw": 2.8,      # 10 dB attenuators + NbTi thermal anchor
        "readout_800mk_uw": 3.2,
        "passive_15mk_uw": 0.0045,  # NbTi superconducting coax passive conduction (4.5 nW)
        "active_15mk_uw": 0.0155,   # 20 dB MXC attenuation + XY/Z flux dissipation (15.5 nW)
        "readout_15mk_uw": 0.0080,  # Readout resonator + Purcell filter load (shared by MUX)
    },
    "cryo_cmos_mux": {
        "drive_4k_uw": 210.0,       # Cryo-CMOS controller IC dissipates power at 4K
        "readout_4k_uw": 160.0,
        "drive_800mk_uw": 1.1,      # Greatly reduced coax count below 4K
        "readout_800mk_uw": 1.6,
        "passive_15mk_uw": 0.0018,  # Multiplexed flex-ribbon lines
        "active_15mk_uw": 0.0072,
        "readout_15mk_uw": 0.0040,
    },
    "photonic_link": {
        "drive_4k_uw": 65.0,        # Optical fiber has negligible thermal conductivity
        "readout_4k_uw": 95.0,
        "drive_800mk_uw": 0.45,
        "readout_800mk_uw": 0.60,
        "passive_15mk_uw": 0.0005,  # Silica fiber passive heat leak (~0.5 nW)
        "active_15mk_uw": 0.0042,   # Photodiode RF conversion dissipation
        "readout_15mk_uw": 0.0025,
    },
}

BASE_PARASITIC_LOAD_UW: Dict[str, float] = {
    "4K": 45_000.0,   # Radiation shields + support struts (45 mW)
    "800mK": 1_200.0, # Still plate structural conduction (1.2 mW)
    "15mK": 1.2,      # MXC radiation shield & thermometry parasitic (1.2 µW)
}


def _stage_status(utilization_pct: float) -> str:
    if utilization_pct < 70.0:
        return "NOMINAL"
    if utilization_pct <= 100.0:
        return "WARNING"
    return "THERMAL_OVERLOAD"


def compute_single_point_budget(
    physical_qubits: int,
    readout_mux: int,
    cryo_architecture: CryoArchitecture,
) -> Dict[str, object]:
    profile = ARCHITECTURE_PROFILES[cryo_architecture]
    mux_factor = 1.0 / float(readout_mux)

    load_4k = BASE_PARASITIC_LOAD_UW["4K"] + physical_qubits * (
        profile["drive_4k_uw"] + profile["readout_4k_uw"] * mux_factor
    )
    load_800mk = BASE_PARASITIC_LOAD_UW["800mK"] + physical_qubits * (
        profile["drive_800mk_uw"] + profile["readout_800mk_uw"] * mux_factor
    )
    load_15mk = BASE_PARASITIC_LOAD_UW["15mK"] + physical_qubits * (
        profile["passive_15mk_uw"]
        + profile["active_15mk_uw"]
        + profile["readout_15mk_uw"] * mux_factor
    )

    cap_4k = STAGE_CAPACITY_UW["4K"]
    cap_800mk = STAGE_CAPACITY_UW["800mK"]
    cap_15mk = STAGE_CAPACITY_UW["15mK"]

    util_4k = (load_4k / cap_4k) * 100.0
    util_800mk = (load_800mk / cap_800mk) * 100.0
    util_15mk = (load_15mk / cap_15mk) * 100.0

    # Mixing chamber cooling power scales approximately as Q_dot = alpha * T^2
    # At T_0 = 15 mK, Q_cap = 25 µW -> alpha = 25 / 225 = 0.1111 µW / mK^2.
    # Below capacity the PID heater regulates at 15.0 mK; above capacity T rises as sqrt(Q / alpha).
    if load_15mk <= cap_15mk:
        eq_temp_mk = 15.0
    else:
        alpha = cap_15mk / (15.0 * 15.0)
        eq_temp_mk = math.sqrt(load_15mk / alpha)

    # Thermal photon occupation at 5.0 GHz transmon frequency: n_th = 1 / (exp(h*f / (k_B*T)) - 1)
    # h * 5e9 / k_B = 0.23996 K = 239.96 mK
    hf_over_kb_mk = 239.96
    thermal_photon_occ = 1.0 / (math.exp(hf_over_kb_mk / eq_temp_mk) - 1.0)

    # Required single-unit cryostat count (ceiling of max stage ratio)
    max_ratio = max(load_4k / cap_4k, load_800mk / cap_800mk, load_15mk / cap_15mk)
    cryostat_modules = max(1, math.ceil(max_ratio))

    # Max qubits supported by a single 15mK mixing chamber
    per_q_15mk = (
        profile["passive_15mk_uw"]
        + profile["active_15mk_uw"]
        + profile["readout_15mk_uw"] * mux_factor
    )
    max_single_cryo_qubits = max(
        0, int((cap_15mk - BASE_PARASITIC_LOAD_UW["15mK"]) / per_q_15mk)
    )

    return {
        "physical_qubits": physical_qubits,
        "load_4k_uw": round(load_4k, 2),
        "load_800mk_uw": round(load_800mk, 2),
        "load_15mk_uw": round(load_15mk, 3),
        "util_4k_pct": round(util_4k, 2),
        "util_800mk_pct": round(util_800mk, 2),
        "util_15mk_pct": round(util_15mk, 2),
        "equilibrium_mxc_temp_mk": round(eq_temp_mk, 2),
        "thermal_photon_occupation": float(f"{thermal_photon_occ:.3e}"),
        "cryostat_modules_required": cryostat_modules,
        "max_single_cryostat_qubits": max_single_cryo_qubits,
        "stages": [
            {
                "stage": "4K",
                "label": "4K Pulse-Tube Stage",
                "temperature_k": 4.0,
                "heat_load_uw": round(load_4k, 2),
                "cooling_capacity_uw": cap_4k,
                "headroom_uw": round(cap_4k - load_4k, 2),
                "utilization_pct": round(util_4k, 2),
                "status": _stage_status(util_4k),
            },
            {
                "stage": "800mK",
                "label": "800mK Still Stage",
                "temperature_k": 0.8,
                "heat_load_uw": round(load_800mk, 2),
                "cooling_capacity_uw": cap_800mk,
                "headroom_uw": round(cap_800mk - load_800mk, 2),
                "utilization_pct": round(util_800mk, 2),
                "status": _stage_status(util_800mk),
            },
            {
                "stage": "15mK",
                "label": "15mK Mixing Chamber (MXC)",
                "temperature_k": 0.015,
                "heat_load_uw": round(load_15mk, 3),
                "cooling_capacity_uw": cap_15mk,
                "headroom_uw": round(cap_15mk - load_15mk, 3),
                "utilization_pct": round(util_15mk, 2),
                "status": _stage_status(util_15mk),
            },
        ],
    }


def compute_cryo_thermal_budget(
    physical_qubits: int = 1000,
    code_distance: int = 5,
    readout_mux: int = 8,
    cryo_architecture: CryoArchitecture = "standard_coax",
) -> Dict[str, object]:
    """Compute full Dilution Refrigerator thermal budget and 100 -> 10,000 qubit scaling curve."""
    if physical_qubits < 100 or physical_qubits > 10_000:
        raise ValueError("physical_qubits must be between 100 and 10000")
    if code_distance not in (3, 5, 7, 9, 11):
        raise ValueError("code_distance must be one of 3, 5, 7, 9, 11")
    if readout_mux not in (4, 8, 16):
        raise ValueError("readout_mux must be one of 4, 8, 16")
    if cryo_architecture not in ARCHITECTURE_PROFILES:
        raise ValueError(
            f"Unsupported cryo_architecture '{cryo_architecture}'. "
            f"Supported: {list(ARCHITECTURE_PROFILES.keys())}"
        )

    current = compute_single_point_budget(physical_qubits, readout_mux, cryo_architecture)
    qubits_per_logical = 2 * code_distance * code_distance - 1
    logical_qubit_capacity = physical_qubits // qubits_per_logical

    # Scaling sweep across 100 -> 10,000 physical qubits
    sweep_qubits = [100, 250, 500, 1000, 1500, 2500, 4000, 6000, 8000, 10000]
    if physical_qubits not in sweep_qubits:
        sweep_qubits = sorted(sweep_qubits + [physical_qubits])

    scaling_curve: List[Dict[str, object]] = []
    for nq in sweep_qubits:
        pt = compute_single_point_budget(nq, readout_mux, cryo_architecture)
        scaling_curve.append(
            {
                "physical_qubits": nq,
                "load_4k_uw": pt["load_4k_uw"],
                "load_800mk_uw": pt["load_800mk_uw"],
                "load_15mk_uw": pt["load_15mk_uw"],
                "util_15mk_pct": pt["util_15mk_pct"],
                "equilibrium_mxc_temp_mk": pt["equilibrium_mxc_temp_mk"],
                "cryostat_modules_required": pt["cryostat_modules_required"],
            }
        )

    bottleneck_stage = max(
        current["stages"], key=lambda s: float(s["utilization_pct"])  # type: ignore[index]
    )["stage"]  # type: ignore[index]

    return {
        "physical_qubits": physical_qubits,
        "code_distance": code_distance,
        "qubits_per_logical": qubits_per_logical,
        "logical_qubit_capacity": logical_qubit_capacity,
        "readout_mux": readout_mux,
        "cryo_architecture": cryo_architecture,
        "bottleneck_stage": bottleneck_stage,
        "equilibrium_mxc_temp_mk": current["equilibrium_mxc_temp_mk"],
        "thermal_photon_occupation": current["thermal_photon_occupation"],
        "cryostat_modules_required": current["cryostat_modules_required"],
        "max_single_cryostat_qubits": current["max_single_cryostat_qubits"],
        "mxc_capacity_uw": STAGE_CAPACITY_UW["15mK"],
        "stages": current["stages"],
        "scaling_curve": scaling_curve,
    }
