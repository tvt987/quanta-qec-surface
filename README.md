# Quanta QEC Surface v3.0 — Fault-Tolerant Quantum Surface Code & 15mK Cryostat Lab

**Live Interactive Lab**: [https://tvt987.github.io/quanta-qec-surface/](https://tvt987.github.io/quanta-qec-surface/)

Quanta QEC Surface v3.0 is a full-stack quantum error correction (QEC) engineering monorepo pairing a **Python 3.12 FastAPI** Rotated Planar Surface Code & Dilution Cryostat backend with a **React 18 + TypeScript + Three.js** interactive 3D QEC workbench.

## Architecture Overview

```text
quanta-qec-surface/
├── services/qec-decoder-python/     # Python 3.12 FastAPI QEC & Cryostat Engine (60 pytest tests)
│   ├── app/
│   │   ├── surface_code.py          # Rotated [[d^2, 1, d]] lattice, XOR syndromes, MWPM decoder, Lambda scaling
│   │   ├── cryo_budget.py           # 4K -> 800mK -> 15mK dilution cryostat heat-load engine (100..10,000 Q)
│   │   ├── stim_exporter.py         # Valid Google Stim (.stim) surface code memory circuit generator
│   │   └── main.py                  # 5 FastAPI REST endpoints + Pydantic v2 validation
│   ├── tests/                       # 60 unit & API integration tests
│   └── Dockerfile                   # Non-root Python 3.12-slim container
├── web/quanta-qec-lab/              # React 18 + TS + Three.js + Vite SPA (53 Vitest tests)
│   ├── src/engine/                  # Bit-for-bit TypeScript parity twin (Mulberry32 + MWPM + Cryo + Stim)
│   ├── src/components/              # Lazy-loaded 3D Surface Code Canvas + 4 interactive workbench tabs
│   └── src/i18n/                    # Full EN / VI bilingual dictionary (zero UI emojis)
├── openapi/openapi.yaml             # OpenAPI 3.1.0 specification (version 3.0.0)
├── docs/                            # ADR-001 (Surface Code MWPM) & ADR-002 (15mK Cryostat Budget)
├── docker-compose.yml               # Local full-stack container orchestration
└── .github/workflows/ci-and-deploy.yml
```

## Core Capabilities

1. **01 // 3D Surface Code & MWPM Decoder**:
   - Exact Rotated Planar Surface Code `[[d^2, 1, d]]` for `d in {3, 5, 7, 9, 11}` (`d^2` data qubits, `d^2 - 1` X/Z ancilla stabilizers).
   - Click any 3D data-qubit sphere or press **INJECT 0.4% PHYSICAL GATE NOISE** to illuminate magenta syndrome defects; press **RUN MWPM DECODER** to render glowing emerald minimum-weight matching chains cancelling 100% of residual defects.
   - Three camera presets: `LATTICE ISO`, `TOP GRID`, and `CRYO STACK` (revealing the 3D 4K / 800mK / 15mK dilution refrigerator stages), plus an automatic interactive SVG fallback.
2. **02 // Error Threshold & Willow Lambda Suppression**:
   - Crisp Log-Log SVG threshold curves for `d = 3, 5, 7, 9, 11` following `p_L = 0.1 * (p / p_th)^((d + 1) / 2)` crossing at `p_th = 1.0%`.
   - Real-time Google Willow-style error suppression factor `Lambda = p_th / p` and target fault-tolerant distance calculator (`10^-6`, `10^-9`, `10^-12`).
3. **03 // 15mK Dilution Cryostat Thermal Budget**:
   - Models `4K` Pulse-Tube (`1.8 W`), `800mK` Still (`40 mW`), and `15mK` Mixing Chamber (`25 uW`) heat loads across `100 -> 10,000` physical qubits for `Standard NbTi Coax`, `4K Cryo-CMOS MUX`, and `Photonic Fiber Link` wiring architectures.
4. **04 // Google Stim Circuit & QEC Report Export**:
   - Generates genuine `.stim` surface code memory-Z / memory-X circuits with `QUBIT_COORDS`, `DEPOLARIZE1/2`, `MR`, `DETECTOR`, and `OBSERVABLE_INCLUDE`, plus 1-click `.stim` and `.json` audit export.

## FastAPI Endpoints

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Service status, supported distances, threshold `p_th` |
| `POST` | `/api/v1/qec/decode-lattice` | Deterministic seeded or manual error injection + MWPM recovery |
| `POST` | `/api/v1/qec/threshold-curve` | Log-Log threshold series, `Lambda` factor, distance recommendations |
| `POST` | `/api/v1/cryo/thermal-budget` | 4K / 800mK / 15mK thermal load cascade & 100..10,000 qubit sweep |
| `POST` | `/api/v1/qec/export-stim` | Google Stim `.stim` circuit payload & gate/detector counts |

## Local Development & Verification

```bash
# 1. Backend (Python 3.12 FastAPI — 60 pytest tests)
cd services/qec-decoder-python
pip install -r requirements.txt
PYTHONPATH=. pytest -v
uvicorn app.main:app --reload --port 8000

# 2. Frontend (React 18 + Three.js + Vite — 53 Vitest tests)
cd web/quanta-qec-lab
npm ci
npm test
npm run build
```

## Security & Quality Standards
- Strict OWASP Content-Security-Policy `<meta>` (`object-src 'none'`, zero `'unsafe-eval'`, zero inline scripts).
- Zero SAST sinks (`innerHTML`, `dangerouslySetInnerHTML`, `eval`), clean `replaceChildren()` WebGL mount lifecycle.
- 113 automated CI tests (`60` pytest + `53` Vitest) including cross-runtime Python <-> TypeScript Mulberry32 & MWPM parity assertions.
