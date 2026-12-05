/**
 * Exact TypeScript Twin of services/qec-decoder-python/app/cryo_budget.py
 * Dilution Refrigerator Thermal Budget (4K -> 800mK -> 15mK) across 100 -> 10,000 physical qubits.
 */

import { CodeDistance, validateDistance } from "./qecEngine";

export type CryoArchitecture = "standard_coax" | "cryo_cmos_mux" | "photonic_link";
export type StageStatus = "NOMINAL" | "WARNING" | "THERMAL_OVERLOAD";

export interface CryoStageTelemetry {
  stage: "50K" | "4K" | "800mK" | "100mK" | "15mK";
  label: string;
  temperatureK: number;
  heatLoadUw: number;
  coolingCapacityUw: number;
  headroomUw: number;
  utilizationPct: number;
  status: StageStatus;
}

export interface CryoScalingPoint {
  physicalQubits: number;
  load4kUw: number;
  load800mkUw: number;
  load15mkUw: number;
  util15mkPct: number;
  equilibriumMxcTempMk: number;
  cryostatModulesRequired: number;
}

export interface CryoThermalBudgetResult {
  physicalQubits: number;
  codeDistance: CodeDistance;
  qubitsPerLogical: number;
  logicalQubitCapacity: number;
  readoutMux: 4 | 8 | 16;
  cryoArchitecture: CryoArchitecture;
  bottleneckStage: "4K" | "800mK" | "15mK";
  equilibriumMxcTempMk: number;
  thermalPhotonOccupation: number;
  cryostatModulesRequired: number;
  maxSingleCryostatQubits: number;
  mxcCapacityUw: number;
  stages: CryoStageTelemetry[];
  fiveStageCascade: CryoStageTelemetry[];
  scalingCurve: CryoScalingPoint[];
}

export const STAGE_CAPACITY_UW = {
  "50K": 40_000_000.0,
  "4K": 1_800_000.0,
  "800mK": 40_000.0,
  "100mK": 400.0,
  "15mK": 25.0,
} as const;

interface ArchProfile {
  drive50kUw: number;
  readout50kUw: number;
  drive4kUw: number;
  readout4kUw: number;
  drive800mkUw: number;
  readout800mkUw: number;
  drive100mkUw: number;
  readout100mkUw: number;
  passive15mkUw: number;
  active15mkUw: number;
  readout15mkUw: number;
}

const ARCHITECTURE_PROFILES: Record<CryoArchitecture, ArchProfile> = {
  standard_coax: {
    drive50kUw: 1850.0,
    readout50kUw: 1200.0,
    drive4kUw: 120.0,
    readout4kUw: 180.0,
    drive800mkUw: 2.8,
    readout800mkUw: 3.2,
    drive100mkUw: 0.14,
    readout100mkUw: 0.22,
    passive15mkUw: 0.0045,
    active15mkUw: 0.0155,
    readout15mkUw: 0.008,
  },
  cryo_cmos_mux: {
    drive50kUw: 1150.0,
    readout50kUw: 950.0,
    drive4kUw: 210.0,
    readout4kUw: 160.0,
    drive800mkUw: 1.1,
    readout800mkUw: 1.6,
    drive100mkUw: 0.065,
    readout100mkUw: 0.11,
    passive15mkUw: 0.0018,
    active15mkUw: 0.0072,
    readout15mkUw: 0.004,
  },
  photonic_link: {
    drive50kUw: 420.0,
    readout50kUw: 520.0,
    drive4kUw: 65.0,
    readout4kUw: 95.0,
    drive800mkUw: 0.45,
    readout800mkUw: 0.6,
    drive100mkUw: 0.025,
    readout100mkUw: 0.045,
    passive15mkUw: 0.0005,
    active15mkUw: 0.0042,
    readout15mkUw: 0.0025,
  },
};

const BASE_PARASITIC_LOAD_UW = {
  "50K": 2_500_000.0,
  "4K": 45_000.0,
  "800mK": 1_200.0,
  "100mK": 18.0,
  "15mK": 1.2,
} as const;

function getStageStatus(utilPct: number): StageStatus {
  if (utilPct < 70.0) return "NOMINAL";
  if (utilPct <= 100.0) return "WARNING";
  return "THERMAL_OVERLOAD";
}

function roundTo(val: number, digits: number): number {
  const factor = Math.pow(10, digits);
  return Math.round(val * factor) / factor;
}

function computeSinglePoint(
  physicalQubits: number,
  readoutMux: 4 | 8 | 16,
  cryoArchitecture: CryoArchitecture
) {
  const profile = ARCHITECTURE_PROFILES[cryoArchitecture];
  const muxFactor = 1.0 / readoutMux;

  const load50k =
    BASE_PARASITIC_LOAD_UW["50K"] +
    physicalQubits * (profile.drive50kUw + profile.readout50kUw * muxFactor);
  const load4k =
    BASE_PARASITIC_LOAD_UW["4K"] +
    physicalQubits * (profile.drive4kUw + profile.readout4kUw * muxFactor);
  const load800mk =
    BASE_PARASITIC_LOAD_UW["800mK"] +
    physicalQubits * (profile.drive800mkUw + profile.readout800mkUw * muxFactor);
  const load100mk =
    BASE_PARASITIC_LOAD_UW["100mK"] +
    physicalQubits * (profile.drive100mkUw + profile.readout100mkUw * muxFactor);
  const load15mk =
    BASE_PARASITIC_LOAD_UW["15mK"] +
    physicalQubits *
      (profile.passive15mkUw + profile.active15mkUw + profile.readout15mkUw * muxFactor);

  const cap50k = STAGE_CAPACITY_UW["50K"];
  const cap4k = STAGE_CAPACITY_UW["4K"];
  const cap800mk = STAGE_CAPACITY_UW["800mK"];
  const cap100mk = STAGE_CAPACITY_UW["100mK"];
  const cap15mk = STAGE_CAPACITY_UW["15mK"];

  const util50k = (load50k / cap50k) * 100.0;
  const util4k = (load4k / cap4k) * 100.0;
  const util800mk = (load800mk / cap800mk) * 100.0;
  const util100mk = (load100mk / cap100mk) * 100.0;
  const util15mk = (load15mk / cap15mk) * 100.0;

  let eqTempMk = 15.0;
  if (load15mk > cap15mk) {
    const alpha = cap15mk / (15.0 * 15.0);
    eqTempMk = Math.sqrt(load15mk / alpha);
  }

  const hfOverKbMk = 239.96;
  const thermalPhotonOcc = 1.0 / (Math.exp(hfOverKbMk / eqTempMk) - 1.0);

  const maxRatio = Math.max(load4k / cap4k, load800mk / cap800mk, load15mk / cap15mk);
  const cryostatModules = Math.max(1, Math.ceil(maxRatio));

  const perQ15mk =
    profile.passive15mkUw + profile.active15mkUw + profile.readout15mkUw * muxFactor;
  const maxSingleCryoQubits = Math.max(
    0,
    Math.floor((cap15mk - BASE_PARASITIC_LOAD_UW["15mK"]) / perQ15mk)
  );

  const stage50k: CryoStageTelemetry = {
    stage: "50K",
    label: "50K PT1 Shield Flange",
    temperatureK: 50.0,
    heatLoadUw: roundTo(load50k, 2),
    coolingCapacityUw: cap50k,
    headroomUw: roundTo(cap50k - load50k, 2),
    utilizationPct: roundTo(util50k, 2),
    status: getStageStatus(util50k),
  };
  const stage4k: CryoStageTelemetry = {
    stage: "4K",
    label: "4K Pulse-Tube Stage",
    temperatureK: 4.0,
    heatLoadUw: roundTo(load4k, 2),
    coolingCapacityUw: cap4k,
    headroomUw: roundTo(cap4k - load4k, 2),
    utilizationPct: roundTo(util4k, 2),
    status: getStageStatus(util4k),
  };
  const stage800mk: CryoStageTelemetry = {
    stage: "800mK",
    label: "800mK Still Stage",
    temperatureK: 0.8,
    heatLoadUw: roundTo(load800mk, 2),
    coolingCapacityUw: cap800mk,
    headroomUw: roundTo(cap800mk - load800mk, 2),
    utilizationPct: roundTo(util800mk, 2),
    status: getStageStatus(util800mk),
  };
  const stage100mk: CryoStageTelemetry = {
    stage: "100mK",
    label: "100mK Cold Plate",
    temperatureK: 0.1,
    heatLoadUw: roundTo(load100mk, 2),
    coolingCapacityUw: cap100mk,
    headroomUw: roundTo(cap100mk - load100mk, 2),
    utilizationPct: roundTo(util100mk, 2),
    status: getStageStatus(util100mk),
  };
  const stage15mk: CryoStageTelemetry = {
    stage: "15mK",
    label: "15mK Mixing Chamber (MXC)",
    temperatureK: 0.015,
    heatLoadUw: roundTo(load15mk, 3),
    coolingCapacityUw: cap15mk,
    headroomUw: roundTo(cap15mk - load15mk, 3),
    utilizationPct: roundTo(util15mk, 2),
    status: getStageStatus(util15mk),
  };

  const stages: CryoStageTelemetry[] = [stage4k, stage800mk, stage15mk];
  const fiveStageCascade: CryoStageTelemetry[] = [
    stage50k,
    stage4k,
    stage800mk,
    stage100mk,
    stage15mk,
  ];

  return {
    load4kUw: roundTo(load4k, 2),
    load800mkUw: roundTo(load800mk, 2),
    load15mkUw: roundTo(load15mk, 3),
    util15mkPct: roundTo(util15mk, 2),
    equilibriumMxcTempMk: roundTo(eqTempMk, 2),
    thermalPhotonOccupation: Number(thermalPhotonOcc.toExponential(3)),
    cryostatModulesRequired: cryostatModules,
    maxSingleCryostatQubits: maxSingleCryoQubits,
    stages,
    fiveStageCascade,
  };
}

export function computeCryoThermalBudget(params?: {
  physicalQubits?: number;
  codeDistance?: number;
  readoutMux?: 4 | 8 | 16;
  cryoArchitecture?: CryoArchitecture;
}): CryoThermalBudgetResult {
  const physicalQubits = params?.physicalQubits ?? 1000;
  const codeDistance = validateDistance(params?.codeDistance ?? 5);
  const readoutMux = params?.readoutMux ?? 8;
  const cryoArchitecture = params?.cryoArchitecture ?? "standard_coax";

  if (physicalQubits < 100 || physicalQubits > 10_000) {
    throw new Error("physicalQubits must be between 100 and 10000");
  }
  if (![4, 8, 16].includes(readoutMux)) {
    throw new Error("readoutMux must be 4, 8, or 16");
  }

  const current = computeSinglePoint(physicalQubits, readoutMux, cryoArchitecture);
  const qubitsPerLogical = 2 * codeDistance * codeDistance - 1;
  const logicalQubitCapacity = Math.floor(physicalQubits / qubitsPerLogical);

  const sweepSet = new Set([100, 250, 500, 1000, 1500, 2500, 4000, 6000, 8000, 10000]);
  sweepSet.add(physicalQubits);
  const sweepQubits = Array.from(sweepSet).sort((a, b) => a - b);

  const scalingCurve: CryoScalingPoint[] = sweepQubits.map((nq) => {
    const pt = computeSinglePoint(nq, readoutMux, cryoArchitecture);
    return {
      physicalQubits: nq,
      load4kUw: pt.load4kUw,
      load800mkUw: pt.load800mkUw,
      load15mkUw: pt.load15mkUw,
      util15mkPct: pt.util15mkPct,
      equilibriumMxcTempMk: pt.equilibriumMxcTempMk,
      cryostatModulesRequired: pt.cryostatModulesRequired,
    };
  });

  let bottleneckStage: "4K" | "800mK" | "15mK" = "15mK";
  let maxUtil = -1;
  for (const s of current.stages) {
    if (s.utilizationPct > maxUtil) {
      maxUtil = s.utilizationPct;
      bottleneckStage = s.stage as "4K" | "800mK" | "15mK";
    }
  }

  return {
    physicalQubits,
    codeDistance,
    qubitsPerLogical,
    logicalQubitCapacity,
    readoutMux,
    cryoArchitecture,
    bottleneckStage,
    equilibriumMxcTempMk: current.equilibriumMxcTempMk,
    thermalPhotonOccupation: current.thermalPhotonOccupation,
    cryostatModulesRequired: current.cryostatModulesRequired,
    maxSingleCryostatQubits: current.maxSingleCryostatQubits,
    mxcCapacityUw: STAGE_CAPACITY_UW["15mK"],
    stages: current.stages,
    fiveStageCascade: current.fiveStageCascade,
    scalingCurve,
  };
}
