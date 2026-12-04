"""Quanta QEC Surface v3.0 — FastAPI Backend Service."""

from __future__ import annotations

from typing import List, Literal, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app import __version__
from app.cryo_budget import CryoArchitecture, compute_cryo_thermal_budget
from app.stim_exporter import export_stim_circuit
from app.surface_code import (
    SUPPORTED_DISTANCES,
    THRESHOLD_P,
    compute_threshold_curve,
    decode_surface_code,
)

app = FastAPI(
    title="Quanta QEC Surface Decoder & Cryostat Twin API",
    version=__version__,
    description=(
        "Fault-Tolerant Rotated Planar Surface Code [[d^2, 1, d]] Error Correction Engine, "
        "Deterministic Manhattan MWPM Syndrome Decoder, Google Willow Lambda Scaling & "
        "15mK Dilution Refrigerator Thermal Budget API."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://tvt987.github.io",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)


class DecodeLatticeRequest(BaseModel):
    distance: int = Field(default=5, description="Odd surface code distance in {3, 5, 7, 9, 11}")
    physical_error_rate: float = Field(
        default=0.004, ge=0.0, le=0.5, description="Physical gate error probability p"
    )
    seed: int = Field(default=42, ge=0, le=2_147_483_647, description="Deterministic PRNG seed")
    injected_x_errors: Optional[List[int]] = Field(
        default=None, description="Optional manual list of data qubit IDs with X errors"
    )
    injected_z_errors: Optional[List[int]] = Field(
        default=None, description="Optional manual list of data qubit IDs with Z errors"
    )


class ThresholdCurveRequest(BaseModel):
    distances: List[int] = Field(
        default_factory=lambda: list(SUPPORTED_DISTANCES),
        description="List of odd code distances to plot",
    )
    p_min: float = Field(default=0.0005, gt=0.0, lt=0.25)
    p_max: float = Field(default=0.02, gt=0.0, le=0.25)
    points: int = Field(default=24, ge=5, le=200)
    focus_p: float = Field(default=0.004, gt=0.0, le=0.25)


class CryoBudgetRequest(BaseModel):
    physical_qubits: int = Field(default=1000, ge=100, le=10_000)
    code_distance: int = Field(default=5)
    readout_mux: int = Field(default=8, description="Readout multiplexing factor (4, 8, or 16)")
    cryo_architecture: CryoArchitecture = Field(default="standard_coax")


class ExportStimRequest(BaseModel):
    distance: int = Field(default=5)
    rounds: int = Field(default=3, ge=1, le=25)
    physical_error_rate: float = Field(default=0.004, ge=0.0, le=0.25)
    basis: Literal["Z", "X"] = Field(default="Z")


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "service": "quanta-qec-decoder",
        "version": __version__,
        "supported_distances": list(SUPPORTED_DISTANCES),
        "threshold_p": THRESHOLD_P,
        "decoder": "deterministic-manhattan-mwpm",
    }


@app.post("/api/v1/qec/decode-lattice")
def api_decode_lattice(payload: DecodeLatticeRequest) -> dict:
    try:
        return decode_surface_code(
            distance=payload.distance,
            physical_error_rate=payload.physical_error_rate,
            seed=payload.seed,
            injected_x_errors=payload.injected_x_errors,
            injected_z_errors=payload.injected_z_errors,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/v1/qec/threshold-curve")
def api_threshold_curve(payload: ThresholdCurveRequest) -> dict:
    try:
        return compute_threshold_curve(
            distances=payload.distances,
            p_min=payload.p_min,
            p_max=payload.p_max,
            points=payload.points,
            focus_p=payload.focus_p,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/v1/cryo/thermal-budget")
def api_cryo_thermal_budget(payload: CryoBudgetRequest) -> dict:
    try:
        return compute_cryo_thermal_budget(
            physical_qubits=payload.physical_qubits,
            code_distance=payload.code_distance,
            readout_mux=payload.readout_mux,
            cryo_architecture=payload.cryo_architecture,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/v1/qec/export-stim")
def api_export_stim(payload: ExportStimRequest) -> dict:
    try:
        return export_stim_circuit(
            distance=payload.distance,
            rounds=payload.rounds,
            physical_error_rate=payload.physical_error_rate,
            basis=payload.basis,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
