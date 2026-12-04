/**
 * Exact TypeScript Twin of services/qec-decoder-python/app/stim_exporter.py
 * Google Stim (.stim) Rotated Planar Surface Code Memory Circuit Exporter.
 */

import {
  CodeDistance,
  analyticLogicalErrorRate,
  buildRotatedSurfaceCode,
  computeLambdaFactor,
  validateDistance,
} from "./qecEngine";

export type MemoryBasis = "Z" | "X";

export interface StimExportResult {
  distance: CodeDistance;
  rounds: number;
  basis: MemoryBasis;
  physicalErrorRate: number;
  lambdaFactor: number;
  analyticLogicalErrorRate: number;
  metrics: {
    dataQubits: number;
    ancillaQubits: number;
    totalQubits: number;
    detectorCount: number;
    cxGateCount: number;
    lineCount: number;
  };
  stimCircuit: string;
}

function formatProb(p: number): string {
  if (p === 0) return "0";
  return p.toFixed(6).replace(/0+$/, "").replace(/\.$/, "") || "0";
}

export function exportStimCircuit(params?: {
  distance?: number;
  rounds?: number;
  physicalErrorRate?: number;
  basis?: MemoryBasis;
}): StimExportResult {
  const d = validateDistance(params?.distance ?? 5);
  const rounds = params?.rounds ?? 3;
  const p = params?.physicalErrorRate ?? 0.004;
  const basis = params?.basis ?? "Z";

  if (rounds < 1 || rounds > 25) {
    throw new Error("rounds must be between 1 and 25");
  }
  if (p < 0 || p > 0.25) {
    throw new Error("physicalErrorRate must be between 0.0 and 0.25");
  }

  const lattice = buildRotatedSurfaceCode(d);
  const dataCount = lattice.dataQubits.length;
  const ancillaCount = lattice.stabilizers.length;
  const totalQubits = dataCount + ancillaCount;

  const ancillaIndex = new Map<string, number>();
  lattice.stabilizers.forEach((stab, offset) => {
    ancillaIndex.set(stab.id, dataCount + offset);
  });

  const pStr = formatProb(p);
  const lines: string[] = [
    `# Quanta QEC Surface v3.0 — Rotated Planar Surface Code [[${dataCount}, 1, ${d}]]`,
    `# Memory-${basis} Experiment | rounds=${rounds} | p=${pStr} | threshold=0.01`,
  ];

  for (const q of lattice.dataQubits) {
    lines.push(`QUBIT_COORDS(${q.col * 2}, ${q.row * 2}) ${q.id}`);
  }
  for (const stab of lattice.stabilizers) {
    const aIdx = ancillaIndex.get(stab.id)!;
    lines.push(`QUBIT_COORDS(${Math.round(stab.col * 2)}, ${Math.round(stab.row * 2)}) ${aIdx}`);
  }

  const dataIdsStr = lattice.dataQubits.map((q) => q.id).join(" ");
  const ancillaIdsStr = lattice.stabilizers.map((s) => ancillaIndex.get(s.id)!).join(" ");
  const xAncillaIdsStr = lattice.xStabilizers.map((s) => ancillaIndex.get(s.id)!).join(" ");

  if (basis === "Z") {
    lines.push(`R ${dataIdsStr} ${ancillaIdsStr}`);
  } else {
    lines.push(`RX ${dataIdsStr}`);
    lines.push(`R ${ancillaIdsStr}`);
  }
  lines.push("TICK");

  const cxLayers: number[][] = [[], [], [], []];
  for (const stab of lattice.stabilizers) {
    const aIdx = ancillaIndex.get(stab.id)!;
    stab.dataQubitIds.forEach((dqId, slot) => {
      if (stab.stabType === "X") {
        cxLayers[slot].push(aIdx, dqId);
      } else {
        cxLayers[slot].push(dqId, aIdx);
      }
    });
  }

  let detectorCount = 0;
  let totalCxGates = 0;

  for (let rIdx = 0; rIdx < rounds; rIdx++) {
    lines.push(`# --- Syndrome Extraction Round ${rIdx + 1} ---`);
    if (p > 0) lines.push(`DEPOLARIZE1(${pStr}) ${dataIdsStr}`);
    lines.push(`H ${xAncillaIdsStr}`);
    lines.push("TICK");

    for (const layer of cxLayers) {
      if (layer.length === 0) continue;
      const pairStr = layer.join(" ");
      lines.push(`CX ${pairStr}`);
      if (p > 0) lines.push(`DEPOLARIZE2(${pStr}) ${pairStr}`);
      lines.push("TICK");
      totalCxGates += layer.length / 2;
    }

    lines.push(`H ${xAncillaIdsStr}`);
    lines.push("TICK");
    if (p > 0) lines.push(`X_ERROR(${pStr}) ${ancillaIdsStr}`);
    lines.push(`MR ${ancillaIdsStr}`);

    lattice.stabilizers.forEach((stab, offset) => {
      const recCurr = -(ancillaCount - offset);
      const xCoord = Math.round(stab.col * 2);
      const yCoord = Math.round(stab.row * 2);
      if (rIdx === 0) {
        if (stab.stabType === basis) {
          lines.push(`DETECTOR(${xCoord}, ${yCoord}, 0) rec[${recCurr}]`);
          detectorCount += 1;
        }
      } else {
        const recPrev = recCurr - ancillaCount;
        lines.push(`DETECTOR(${xCoord}, ${yCoord}, ${rIdx}) rec[${recCurr}] rec[${recPrev}]`);
        detectorCount += 1;
      }
    });
    lines.push("TICK");
  }

  lines.push(`# --- Final Data Readout (${basis}-Basis) ---`);
  if (p > 0) {
    const errGate = basis === "Z" ? "X_ERROR" : "Z_ERROR";
    lines.push(`${errGate}(${pStr}) ${dataIdsStr}`);
  }
  const measGate = basis === "Z" ? "M" : "MX";
  lines.push(`${measGate} ${dataIdsStr}`);

  const targetStabs = basis === "Z" ? lattice.zStabilizers : lattice.xStabilizers;
  for (const stab of targetStabs) {
    const stabOffset = ancillaIndex.get(stab.id)! - dataCount;
    const recs = stab.dataQubitIds.map((dqId) => `rec[${-(dataCount - dqId)}]`);
    const ancRec = -(dataCount + (ancillaCount - stabOffset));
    recs.push(`rec[${ancRec}]`);
    const xCoord = Math.round(stab.col * 2);
    const yCoord = Math.round(stab.row * 2);
    lines.push(`DETECTOR(${xCoord}, ${yCoord}, ${rounds}) ${recs.join(" ")}`);
    detectorCount += 1;
  }

  const obsQubits = basis === "Z" ? lattice.logicalZQubits : lattice.logicalXQubits;
  const obsRecs = obsQubits.map((qid) => `rec[${-(dataCount - qid)}]`).join(" ");
  lines.push(`OBSERVABLE_INCLUDE(0) ${obsRecs}`);

  return {
    distance: d,
    rounds,
    basis,
    physicalErrorRate: p,
    lambdaFactor: Number(computeLambdaFactor(p).toFixed(4)),
    analyticLogicalErrorRate: analyticLogicalErrorRate(p, d),
    metrics: {
      dataQubits: dataCount,
      ancillaQubits: ancillaCount,
      totalQubits,
      detectorCount,
      cxGateCount: totalCxGates,
      lineCount: lines.length,
    },
    stimCircuit: lines.join("\n") + "\n",
  };
}
