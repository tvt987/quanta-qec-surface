/**
 * Exact TypeScript Twin of services/qec-decoder-python/app/surface_code.py
 * Rotated Planar Surface Code [[d^2, 1, d]], Deterministic Manhattan MWPM Decoder & Willow Lambda Scaling.
 */

export const SUPPORTED_DISTANCES = [3, 5, 7, 9, 11] as const;
export type CodeDistance = (typeof SUPPORTED_DISTANCES)[number];
export type StabilizerType = "X" | "Z";

export const THRESHOLD_P = 0.01;
export const PREFACTOR_C = 0.1;

export interface DataQubit {
  id: number;
  row: number;
  col: number;
}

export interface Stabilizer {
  id: string;
  index: number;
  stabType: StabilizerType;
  row: number;
  col: number;
  weight: number;
  isBoundary: boolean;
  dataQubitIds: number[];
}

export interface SurfaceCodeLattice {
  distance: CodeDistance;
  dataQubits: DataQubit[];
  stabilizers: Stabilizer[];
  xStabilizers: Stabilizer[];
  zStabilizers: Stabilizer[];
  logicalXQubits: number[];
  logicalZQubits: number[];
}

export interface Waypoint {
  row: number;
  col: number;
}

export interface MatchingChain {
  correctionType: StabilizerType;
  sourceId: string;
  targetId: string;
  isBoundaryMatch: boolean;
  weight: number;
  dataQubitIds: number[];
  waypoints: Waypoint[];
}

export interface DataQubitState extends DataQubit {
  hasXError: boolean;
  hasZError: boolean;
  hasXRecovery: boolean;
  hasZRecovery: boolean;
}

export interface StabilizerState extends Stabilizer {
  triggered: boolean;
}

export interface DecodeLatticeResult {
  distance: CodeDistance;
  physicalErrorRate: number;
  thresholdP: number;
  seed: number;
  injectionMode: "seeded" | "manual";
  counts: {
    dataQubits: number;
    xStabilizers: number;
    zStabilizers: number;
    totalStabilizers: number;
    totalPhysicalQubits: number;
    injectedXCount: number;
    injectedZCount: number;
    syndromeDefectCount: number;
    residualDefectCount: number;
    matchingChainCount: number;
    totalMwpmWeight: number;
  };
  dataQubits: DataQubitState[];
  stabilizers: StabilizerState[];
  injectedXErrors: number[];
  injectedZErrors: number[];
  zSyndromes: string[];
  xSyndromes: string[];
  recoveryX: number[];
  recoveryZ: number[];
  residualX: number[];
  residualZ: number[];
  residualSyndromes: string[];
  matchingChains: MatchingChain[];
  logicalXError: boolean;
  logicalZError: boolean;
  logicalSuccess: boolean;
  lambdaFactor: number;
  analyticLogicalErrorRate: number;
}

export interface ThresholdCurvePoint {
  p: number;
  pL: number;
}

export interface ThresholdSeries {
  distance: CodeDistance;
  physicalQubitsPerLogical: number;
  dataQubits: number;
  ancillaQubits: number;
  focusLogicalErrorRate: number;
  logicalCyclesLifetime: number;
  points: ThresholdCurvePoint[];
}

export interface TargetRecommendation {
  targetPL: number;
  achievable: boolean;
  requiredDistance: number | null;
  physicalQubitsPerLogical: number | null;
}

export interface ThresholdCurveResult {
  thresholdP: number;
  prefactorC: number;
  focusP: number;
  lambdaFactor: number;
  regime: "BELOW_THRESHOLD" | "AT_THRESHOLD" | "ABOVE_THRESHOLD";
  willowReferenceLambda: number;
  series: ThresholdSeries[];
  targetRecommendations: TargetRecommendation[];
}

/** Deterministic 32-bit PRNG bit-identical to Python Mulberry32. */
export class Mulberry32 {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  nextFloat(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
    t = (t ^ ((t + Math.imul(t ^ (t >>> 7), t | 61)) >>> 0)) >>> 0;
    const result = (t ^ (t >>> 14)) >>> 0;
    return result / 4294967296.0;
  }
}

export function validateDistance(distance: number): CodeDistance {
  if (!(SUPPORTED_DISTANCES as readonly number[]).includes(distance)) {
    throw new Error(
      `Unsupported surface code distance ${distance}. Supported: ${SUPPORTED_DISTANCES.join(", ")}`
    );
  }
  return distance as CodeDistance;
}

export function buildRotatedSurfaceCode(distance: number): SurfaceCodeLattice {
  const d = validateDistance(distance);
  const dataQubits: DataQubit[] = [];
  const coordToId = new Map<string, number>();

  let qid = 0;
  for (let r = 0; r < d; r++) {
    for (let c = 0; c < d; c++) {
      dataQubits.push({ id: qid, row: r, col: c });
      coordToId.set(`${r},${c}`, qid);
      qid += 1;
    }
  }

  const getQ = (r: number, c: number): number => coordToId.get(`${r},${c}`)!;

  const xStabs: Stabilizer[] = [];
  const zStabs: Stabilizer[] = [];

  for (let r = 0; r < d - 1; r++) {
    for (let c = 0; c < d - 1; c++) {
      const qIds = [getQ(r, c), getQ(r, c + 1), getQ(r + 1, c), getQ(r + 1, c + 1)];
      if ((r + c) % 2 === 0) {
        const idx = xStabs.length;
        xStabs.push({
          id: `X-${idx}`,
          index: idx,
          stabType: "X",
          row: r + 0.5,
          col: c + 0.5,
          weight: 4,
          isBoundary: false,
          dataQubitIds: qIds,
        });
      } else {
        const idx = zStabs.length;
        zStabs.push({
          id: `Z-${idx}`,
          index: idx,
          stabType: "Z",
          row: r + 0.5,
          col: c + 0.5,
          weight: 4,
          isBoundary: false,
          dataQubitIds: qIds,
        });
      }
    }
  }

  // Top boundary X stabilizers (odd c)
  for (let c = 1; c < d - 1; c += 2) {
    const idx = xStabs.length;
    xStabs.push({
      id: `X-${idx}`,
      index: idx,
      stabType: "X",
      row: -0.5,
      col: c + 0.5,
      weight: 2,
      isBoundary: true,
      dataQubitIds: [getQ(0, c), getQ(0, c + 1)],
    });
  }

  // Bottom boundary X stabilizers (even c)
  for (let c = 0; c < d - 1; c += 2) {
    const idx = xStabs.length;
    xStabs.push({
      id: `X-${idx}`,
      index: idx,
      stabType: "X",
      row: d - 0.5,
      col: c + 0.5,
      weight: 2,
      isBoundary: true,
      dataQubitIds: [getQ(d - 1, c), getQ(d - 1, c + 1)],
    });
  }

  // Left boundary Z stabilizers (even r)
  for (let r = 0; r < d - 1; r += 2) {
    const idx = zStabs.length;
    zStabs.push({
      id: `Z-${idx}`,
      index: idx,
      stabType: "Z",
      row: r + 0.5,
      col: -0.5,
      weight: 2,
      isBoundary: true,
      dataQubitIds: [getQ(r, 0), getQ(r + 1, 0)],
    });
  }

  // Right boundary Z stabilizers (odd r)
  for (let r = 1; r < d - 1; r += 2) {
    const idx = zStabs.length;
    zStabs.push({
      id: `Z-${idx}`,
      index: idx,
      stabType: "Z",
      row: r + 0.5,
      col: d - 0.5,
      weight: 2,
      isBoundary: true,
      dataQubitIds: [getQ(r, d - 1), getQ(r + 1, d - 1)],
    });
  }

  const logicalXQubits: number[] = [];
  const logicalZQubits: number[] = [];
  for (let i = 0; i < d; i++) {
    logicalXQubits.push(getQ(i, 0));
    logicalZQubits.push(getQ(0, i));
  }

  return {
    distance: d,
    dataQubits,
    stabilizers: [...xStabs, ...zStabs],
    xStabilizers: xStabs,
    zStabilizers: zStabs,
    logicalXQubits,
    logicalZQubits,
  };
}

export function injectSeededErrors(
  distance: number,
  physicalErrorRate: number,
  seed: number
): { xErrors: number[]; zErrors: number[] } {
  const d = validateDistance(distance);
  if (physicalErrorRate < 0 || physicalErrorRate > 0.5) {
    throw new Error("physicalErrorRate must be between 0.0 and 0.5");
  }
  const rng = new Mulberry32(seed);
  const xErrors: number[] = [];
  const zErrors: number[] = [];
  const total = d * d;
  for (let qid = 0; qid < total; qid++) {
    if (rng.nextFloat() < physicalErrorRate) {
      xErrors.push(qid);
    }
    if (rng.nextFloat() < physicalErrorRate) {
      zErrors.push(qid);
    }
  }
  return { xErrors, zErrors };
}

/**
 * Advance deterministically from startSeed to find a seeded shot with at least
 * `minErrors` physical errors, so clicking "INJECT NOISE" always illuminates
 * visible syndrome defects even on small lattices at p = 0.4%.
 */
export function findNextNoisySeed(
  distance: CodeDistance,
  physicalErrorRate: number,
  startSeed: number,
  minErrors = 2
): number {
  if (physicalErrorRate <= 0) {
    return startSeed;
  }
  const effectiveMin = distance === 3 && physicalErrorRate < 0.002 ? 1 : minErrors;
  for (let offset = 1; offset <= 2000; offset++) {
    const candidate = startSeed + offset;
    const { xErrors, zErrors } = injectSeededErrors(distance, physicalErrorRate, candidate);
    if (xErrors.length + zErrors.length >= effectiveMin) {
      return candidate;
    }
  }
  for (let offset = 1; offset <= 4000; offset++) {
    const candidate = startSeed + offset;
    const { xErrors, zErrors } = injectSeededErrors(distance, physicalErrorRate, candidate);
    if (xErrors.length + zErrors.length >= 1) {
      return candidate;
    }
  }
  return startSeed + 1;
}

export function extractSyndromes(
  lattice: SurfaceCodeLattice,
  xErrors: readonly number[],
  zErrors: readonly number[]
): { zSyndromes: string[]; xSyndromes: string[] } {
  const xSet = new Set(xErrors);
  const zSet = new Set(zErrors);

  const zSyndromes: string[] = [];
  for (const stab of lattice.zStabilizers) {
    let parity = 0;
    for (const qid of stab.dataQubitIds) {
      if (xSet.has(qid)) parity ^= 1;
    }
    if (parity === 1) zSyndromes.push(stab.id);
  }

  const xSyndromes: string[] = [];
  for (const stab of lattice.xStabilizers) {
    let parity = 0;
    for (const qid of stab.dataQubitIds) {
      if (zSet.has(qid)) parity ^= 1;
    }
    if (parity === 1) xSyndromes.push(stab.id);
  }

  return { zSyndromes, xSyndromes };
}

interface AdjEdge {
  to: number;
  qubitId: number;
}

function buildDecodingGraph(
  lattice: SurfaceCodeLattice,
  errorType: StabilizerType
): {
  stabs: Stabilizer[];
  adj: Map<number, AdjEdge[]>;
  boundaryLabels: Map<number, string>;
} {
  const stabs = errorType === "X" ? lattice.zStabilizers : lattice.xStabilizers;
  const n = stabs.length;
  const bLow = n;
  const bHigh = n + 1;

  const adj = new Map<number, AdjEdge[]>();
  for (let i = 0; i < n + 2; i++) adj.set(i, []);

  const qubitToStabs = new Map<number, number[]>();
  for (const q of lattice.dataQubits) qubitToStabs.set(q.id, []);

  for (const stab of stabs) {
    for (const qid of stab.dataQubitIds) {
      qubitToStabs.get(qid)!.push(stab.index);
    }
  }

  for (const q of lattice.dataQubits) {
    const incident = qubitToStabs.get(q.id)!;
    if (incident.length === 2) {
      const [u, v] = incident;
      adj.get(u)!.push({ to: v, qubitId: q.id });
      adj.get(v)!.push({ to: u, qubitId: q.id });
    } else if (incident.length === 1) {
      const u = incident[0];
      const bNode =
        errorType === "X" ? (q.row === 0 ? bLow : bHigh) : q.col === 0 ? bLow : bHigh;
      adj.get(u)!.push({ to: bNode, qubitId: q.id });
      adj.get(bNode)!.push({ to: u, qubitId: q.id });
    }
  }

  for (const edges of adj.values()) {
    edges.sort((a, b) => (a.to !== b.to ? a.to - b.to : a.qubitId - b.qubitId));
  }

  const boundaryLabels = new Map<number, string>();
  if (errorType === "X") {
    boundaryLabels.set(bLow, "BOUNDARY_TOP");
    boundaryLabels.set(bHigh, "BOUNDARY_BOTTOM");
  } else {
    boundaryLabels.set(bLow, "BOUNDARY_LEFT");
    boundaryLabels.set(bHigh, "BOUNDARY_RIGHT");
  }

  return { stabs, adj, boundaryLabels };
}

function bfsShortestPaths(
  adj: Map<number, AdjEdge[]>,
  start: number,
  numRealNodes: number
): { dist: Map<number, number>; paths: Map<number, number[]> } {
  const dist = new Map<number, number>([[start, 0]]);
  const paths = new Map<number, number[]>([[start, []]]);
  const queue: number[] = [start];
  let head = 0;

  while (head < queue.length) {
    const u = queue[head++];
    if (u >= numRealNodes && u !== start) continue;
    for (const edge of adj.get(u)!) {
      if (!dist.has(edge.to)) {
        dist.set(edge.to, dist.get(u)! + 1);
        paths.set(edge.to, [...paths.get(u)!, edge.qubitId]);
        queue.push(edge.to);
      }
    }
  }

  return { dist, paths };
}

function bitIndex(lsb: number): number {
  return 31 - Math.clz32(lsb);
}

function exactMwpmBitmask(
  k: number,
  pairCost: number[][],
  boundaryCost: number[]
): Array<[number, number]> {
  const fullMask = (1 << k) - 1;
  const inf = 1e9;
  const dp = new Int32Array(1 << k);
  dp.fill(inf);
  const choiceI = new Int32Array(1 << k);
  const choiceJ = new Int32Array(1 << k);
  choiceI.fill(-1);
  choiceJ.fill(-1);
  dp[0] = 0;

  for (let mask = 1; mask <= fullMask; mask++) {
    const lsb = mask & -mask;
    const i = bitIndex(lsb);
    const rest = mask ^ lsb;

    let bestCost = boundaryCost[i] + dp[rest];
    let bestJ = -1;

    let sub = rest;
    while (sub) {
      const bitJ = sub & -sub;
      const j = bitIndex(bitJ);
      const cand = pairCost[i][j] + dp[rest ^ bitJ];
      if (cand < bestCost) {
        bestCost = cand;
        bestJ = j;
      }
      sub ^= bitJ;
    }

    dp[mask] = bestCost;
    choiceI[mask] = i;
    choiceJ[mask] = bestJ;
  }

  const pairs: Array<[number, number]> = [];
  let cur = fullMask;
  while (cur) {
    const i = choiceI[cur];
    const j = choiceJ[cur];
    pairs.push([i, j]);
    cur ^= 1 << i;
    if (j >= 0) cur ^= 1 << j;
  }
  return pairs;
}

function greedy2OptMwpm(
  k: number,
  pairCost: number[][],
  boundaryCost: number[]
): Array<[number, number]> {
  const candidates: Array<[number, number, number, number]> = [];
  for (let i = 0; i < k; i++) {
    candidates.push([boundaryCost[i], 1, i, -1]);
    for (let j = i + 1; j < k; j++) {
      candidates.push([pairCost[i][j], 0, i, j]);
    }
  }
  candidates.sort((a, b) => {
    for (let idx = 0; idx < 4; idx++) {
      if (a[idx] !== b[idx]) return a[idx] - b[idx];
    }
    return 0;
  });

  const matched = new Array<boolean>(k).fill(false);
  const pairs: Array<[number, number]> = [];

  for (const [, , i, j] of candidates) {
    if (matched[i]) continue;
    if (j === -1) {
      matched[i] = true;
      pairs.push([i, -1]);
    } else if (!matched[j]) {
      matched[i] = true;
      matched[j] = true;
      pairs.push([i, j]);
    }
  }

  const edgeWeight = (pair: [number, number]): number =>
    pair[1] === -1 ? boundaryCost[pair[0]] : pairCost[pair[0]][pair[1]];

  let improved = true;
  let iters = 0;
  while (improved && iters < 64) {
    improved = false;
    iters += 1;
    const m = pairs.length;
    for (let pIdx = 0; pIdx < m; pIdx++) {
      for (let qIdx = pIdx + 1; qIdx < m; qIdx++) {
        const [a, b] = pairs[pIdx];
        const [c, dNode] = pairs[qIdx];
        const curW = edgeWeight([a, b]) + edgeWeight([c, dNode]);

        if (b >= 0 && dNode >= 0) {
          const alt1 = pairCost[a][c] + pairCost[b][dNode];
          const alt2 = pairCost[a][dNode] + pairCost[b][c];
          const alt3 = boundaryCost[a] + boundaryCost[b] + pairCost[c][dNode];
          const alt4 = pairCost[a][b] + boundaryCost[c] + boundaryCost[dNode];
          const bestAlt = Math.min(alt1, alt2);
          if (bestAlt < curW) {
            if (alt1 <= alt2) {
              pairs[pIdx] = [Math.min(a, c), Math.max(a, c)];
              pairs[qIdx] = [Math.min(b, dNode), Math.max(b, dNode)];
            } else {
              pairs[pIdx] = [Math.min(a, dNode), Math.max(a, dNode)];
              pairs[qIdx] = [Math.min(b, c), Math.max(b, c)];
            }
            improved = true;
            break;
          }
          if (alt3 < curW && alt3 <= alt4) {
            pairs[pIdx] = [a, -1];
            pairs.push([b, -1]);
            improved = true;
            break;
          }
          if (alt4 < curW) {
            pairs[qIdx] = [c, -1];
            pairs.push([dNode, -1]);
            improved = true;
            break;
          }
        } else if (b === -1 && dNode === -1) {
          if (pairCost[a][c] < curW) {
            pairs[pIdx] = [Math.min(a, c), Math.max(a, c)];
            pairs.splice(qIdx, 1);
            improved = true;
            break;
          }
        } else if (b === -1 && dNode >= 0) {
          const alt1 = pairCost[a][c] + boundaryCost[dNode];
          const alt2 = pairCost[a][dNode] + boundaryCost[c];
          if (Math.min(alt1, alt2) < curW) {
            if (alt1 <= alt2) {
              pairs[pIdx] = [Math.min(a, c), Math.max(a, c)];
              pairs[qIdx] = [dNode, -1];
            } else {
              pairs[pIdx] = [Math.min(a, dNode), Math.max(a, dNode)];
              pairs[qIdx] = [c, -1];
            }
            improved = true;
            break;
          }
        } else if (b >= 0 && dNode === -1) {
          const alt1 = pairCost[a][c] + boundaryCost[b];
          const alt2 = pairCost[b][c] + boundaryCost[a];
          if (Math.min(alt1, alt2) < curW) {
            if (alt1 <= alt2) {
              pairs[pIdx] = [Math.min(a, c), Math.max(a, c)];
              pairs[qIdx] = [b, -1];
            } else {
              pairs[pIdx] = [Math.min(b, c), Math.max(b, c)];
              pairs[qIdx] = [a, -1];
            }
            improved = true;
            break;
          }
        }
      }
      if (improved) break;
    }
  }

  return pairs;
}

export function solveMwpmForErrorType(
  lattice: SurfaceCodeLattice,
  errorType: StabilizerType,
  triggeredStabilizerIds: readonly string[]
): { recoveryQubits: number[]; chains: MatchingChain[] } {
  if (triggeredStabilizerIds.length === 0) {
    return { recoveryQubits: [], chains: [] };
  }

  const { stabs, adj, boundaryLabels } = buildDecodingGraph(lattice, errorType);
  const n = stabs.length;
  const bLow = n;
  const bHigh = n + 1;

  const idToIdx = new Map<string, number>();
  for (const s of stabs) idToIdx.set(s.id, s.index);

  const defectIndices = triggeredStabilizerIds
    .map((sid) => idToIdx.get(sid)!)
    .sort((a, b) => a - b);
  const k = defectIndices.length;

  const bfsDists: Array<Map<number, number>> = [];
  const bfsPaths: Array<Map<number, number[]>> = [];
  for (const idx of defectIndices) {
    const { dist, paths } = bfsShortestPaths(adj, idx, n);
    bfsDists.push(dist);
    bfsPaths.push(paths);
  }

  const pairCost: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const boundaryCost = new Array<number>(k).fill(0);
  const boundaryChoice = new Array<number>(k).fill(bLow);

  for (let i = 0; i < k; i++) {
    const dLow = bfsDists[i].get(bLow)!;
    const dHigh = bfsDists[i].get(bHigh)!;
    if (dLow <= dHigh) {
      boundaryCost[i] = dLow;
      boundaryChoice[i] = bLow;
    } else {
      boundaryCost[i] = dHigh;
      boundaryChoice[i] = bHigh;
    }
    for (let j = 0; j < k; j++) {
      pairCost[i][j] = i === j ? 0 : bfsDists[i].get(defectIndices[j])!;
    }
  }

  const matchedPairs =
    k <= 14
      ? exactMwpmBitmask(k, pairCost, boundaryCost)
      : greedy2OptMwpm(k, pairCost, boundaryCost);

  const recoveryParity = new Map<number, number>();
  const chains: MatchingChain[] = [];
  const qLookup = new Map<number, DataQubit>();
  for (const q of lattice.dataQubits) qLookup.set(q.id, q);

  for (const [i, j] of matchedPairs) {
    const srcStab = stabs[defectIndices[i]];
    let edgeQubits: number[];
    let targetId: string;
    let targetRow: number;
    let targetCol: number;
    let weight: number;

    if (j === -1) {
      const bNode = boundaryChoice[i];
      edgeQubits = bfsPaths[i].get(bNode)!;
      const lastQ = qLookup.get(edgeQubits[edgeQubits.length - 1])!;
      if (errorType === "X") {
        targetRow = bNode === bLow ? -0.55 : lattice.distance - 0.45;
        targetCol = lastQ.col;
      } else {
        targetRow = lastQ.row;
        targetCol = bNode === bLow ? -0.55 : lattice.distance - 0.45;
      }
      targetId = boundaryLabels.get(bNode)!;
      weight = boundaryCost[i];
    } else {
      const dstStab = stabs[defectIndices[j]];
      edgeQubits = bfsPaths[i].get(defectIndices[j])!;
      targetId = dstStab.id;
      targetRow = dstStab.row;
      targetCol = dstStab.col;
      weight = pairCost[i][j];
    }

    for (const qid of edgeQubits) {
      recoveryParity.set(qid, (recoveryParity.get(qid) ?? 0) ^ 1);
    }

    const waypoints: Waypoint[] = [{ row: srcStab.row, col: srcStab.col }];
    for (const qid of edgeQubits) {
      const q = qLookup.get(qid)!;
      waypoints.push({ row: q.row, col: q.col });
    }
    waypoints.push({ row: targetRow, col: targetCol });

    chains.push({
      correctionType: errorType,
      sourceId: srcStab.id,
      targetId,
      isBoundaryMatch: j === -1,
      weight,
      dataQubitIds: [...edgeQubits],
      waypoints,
    });
  }

  const recoveryQubits = Array.from(recoveryParity.entries())
    .filter(([, v]) => v === 1)
    .map(([qid]) => qid)
    .sort((a, b) => a - b);

  return { recoveryQubits, chains };
}

export function analyticLogicalErrorRate(physicalErrorRate: number, distance: number): number {
  const d = validateDistance(distance);
  if (physicalErrorRate <= 0) return 0;
  const exponent = (d + 1) / 2.0;
  const pL = PREFACTOR_C * Math.pow(physicalErrorRate / THRESHOLD_P, exponent);
  return Math.min(0.5, pL);
}

export function computeLambdaFactor(physicalErrorRate: number): number {
  if (physicalErrorRate <= 0) return 100.0;
  return THRESHOLD_P / physicalErrorRate;
}

export function decodeSurfaceCode(params: {
  distance?: number;
  physicalErrorRate?: number;
  seed?: number;
  injectedXErrors?: readonly number[];
  injectedZErrors?: readonly number[];
}): DecodeLatticeResult {
  const d = validateDistance(params.distance ?? 5);
  const p = params.physicalErrorRate ?? 0.004;
  const seed = params.seed ?? 80;
  const lattice = buildRotatedSurfaceCode(d);
  const maxQid = d * d - 1;

  let xErrors: number[];
  let zErrors: number[];
  let injectionMode: "seeded" | "manual";

  if (params.injectedXErrors !== undefined || params.injectedZErrors !== undefined) {
    const rawX = [...(params.injectedXErrors ?? [])];
    const rawZ = [...(params.injectedZErrors ?? [])];
    for (const qid of [...rawX, ...rawZ]) {
      if (qid < 0 || qid > maxQid) {
        throw new Error(`Qubit ID ${qid} out of bounds [0, ${maxQid}]`);
      }
    }
    xErrors = Array.from(new Set(rawX)).sort((a, b) => a - b);
    zErrors = Array.from(new Set(rawZ)).sort((a, b) => a - b);
    injectionMode = "manual";
  } else {
    const sampled = injectSeededErrors(d, p, seed);
    xErrors = sampled.xErrors;
    zErrors = sampled.zErrors;
    injectionMode = "seeded";
  }

  const { zSyndromes, xSyndromes } = extractSyndromes(lattice, xErrors, zErrors);
  const xDec = solveMwpmForErrorType(lattice, "X", zSyndromes);
  const zDec = solveMwpmForErrorType(lattice, "Z", xSyndromes);

  const xSet = new Set(xErrors);
  const zSet = new Set(zErrors);
  const recXSet = new Set(xDec.recoveryQubits);
  const recZSet = new Set(zDec.recoveryQubits);

  const residualX: number[] = [];
  const residualZ: number[] = [];
  for (const q of lattice.dataQubits) {
    if (xSet.has(q.id) !== recXSet.has(q.id)) residualX.push(q.id);
    if (zSet.has(q.id) !== recZSet.has(q.id)) residualZ.push(q.id);
  }

  const residualSyn = extractSyndromes(lattice, residualX, residualZ);
  const resXSet = new Set(residualX);
  const resZSet = new Set(residualZ);

  let lxParity = 0;
  for (const qid of lattice.logicalZQubits) {
    if (resXSet.has(qid)) lxParity ^= 1;
  }
  let lzParity = 0;
  for (const qid of lattice.logicalXQubits) {
    if (resZSet.has(qid)) lzParity ^= 1;
  }

  const logicalXError = lxParity === 1;
  const logicalZError = lzParity === 1;
  const logicalSuccess = !logicalXError && !logicalZError;

  const zSynSet = new Set(zSyndromes);
  const xSynSet = new Set(xSyndromes);
  const totalMwpmWeight =
    xDec.chains.reduce((acc, c) => acc + c.weight, 0) +
    zDec.chains.reduce((acc, c) => acc + c.weight, 0);

  return {
    distance: d,
    physicalErrorRate: p,
    thresholdP: THRESHOLD_P,
    seed,
    injectionMode,
    counts: {
      dataQubits: lattice.dataQubits.length,
      xStabilizers: lattice.xStabilizers.length,
      zStabilizers: lattice.zStabilizers.length,
      totalStabilizers: lattice.stabilizers.length,
      totalPhysicalQubits: lattice.dataQubits.length + lattice.stabilizers.length,
      injectedXCount: xErrors.length,
      injectedZCount: zErrors.length,
      syndromeDefectCount: zSyndromes.length + xSyndromes.length,
      residualDefectCount: residualSyn.zSyndromes.length + residualSyn.xSyndromes.length,
      matchingChainCount: xDec.chains.length + zDec.chains.length,
      totalMwpmWeight,
    },
    dataQubits: lattice.dataQubits.map((q) => ({
      ...q,
      hasXError: xSet.has(q.id),
      hasZError: zSet.has(q.id),
      hasXRecovery: recXSet.has(q.id),
      hasZRecovery: recZSet.has(q.id),
    })),
    stabilizers: lattice.stabilizers.map((s) => ({
      ...s,
      triggered: zSynSet.has(s.id) || xSynSet.has(s.id),
    })),
    injectedXErrors: xErrors,
    injectedZErrors: zErrors,
    zSyndromes,
    xSyndromes,
    recoveryX: xDec.recoveryQubits,
    recoveryZ: zDec.recoveryQubits,
    residualX,
    residualZ,
    residualSyndromes: [...residualSyn.zSyndromes, ...residualSyn.xSyndromes],
    matchingChains: [...xDec.chains, ...zDec.chains],
    logicalXError,
    logicalZError,
    logicalSuccess,
    lambdaFactor: Number(computeLambdaFactor(p).toFixed(4)),
    analyticLogicalErrorRate: analyticLogicalErrorRate(p, d),
  };
}

export function computeThresholdCurve(params?: {
  distances?: readonly number[];
  pMin?: number;
  pMax?: number;
  points?: number;
  focusP?: number;
}): ThresholdCurveResult {
  const distances = (params?.distances ?? SUPPORTED_DISTANCES).map(validateDistance);
  const pMin = params?.pMin ?? 0.0005;
  const pMax = params?.pMax ?? 0.02;
  const points = params?.points ?? 28;
  const focusP = params?.focusP ?? 0.004;

  if (pMin <= 0 || pMax <= pMin || pMax > 0.25) {
    throw new Error("Require 0 < pMin < pMax <= 0.25");
  }
  if (points < 5 || points > 200) {
    throw new Error("points must be between 5 and 200");
  }

  const logMin = Math.log10(pMin);
  const logMax = Math.log10(pMax);
  const pSet = new Set<number>();
  for (let i = 0; i < points; i++) {
    const val = Math.pow(10, logMin + ((logMax - logMin) * i) / (points - 1));
    pSet.add(Number(val.toFixed(8)));
  }
  if (pMin <= THRESHOLD_P && THRESHOLD_P <= pMax) pSet.add(THRESHOLD_P);
  if (pMin <= focusP && focusP <= pMax) pSet.add(Number(focusP.toFixed(8)));
  const pGrid = Array.from(pSet).sort((a, b) => a - b);

  const series: ThresholdSeries[] = distances.map((d) => {
    const focusPL = analyticLogicalErrorRate(focusP, d);
    return {
      distance: d,
      physicalQubitsPerLogical: 2 * d * d - 1,
      dataQubits: d * d,
      ancillaQubits: d * d - 1,
      focusLogicalErrorRate: focusPL,
      logicalCyclesLifetime: focusPL > 0 ? Number((1 / focusPL).toFixed(2)) : 0,
      points: pGrid.map((p) => ({ p, pL: analyticLogicalErrorRate(p, d) })),
    };
  });

  const lam = computeLambdaFactor(focusP);
  const regime: ThresholdCurveResult["regime"] =
    focusP < THRESHOLD_P
      ? "BELOW_THRESHOLD"
      : Math.abs(focusP - THRESHOLD_P) < 1e-9
        ? "AT_THRESHOLD"
        : "ABOVE_THRESHOLD";

  const targets = [1e-6, 1e-9, 1e-12];
  const targetRecommendations: TargetRecommendation[] = targets.map((targetPL) => {
    if (focusP >= THRESHOLD_P) {
      return {
        targetPL,
        achievable: false,
        requiredDistance: null,
        physicalQubitsPerLogical: null,
      };
    }
    const ratio = focusP / THRESHOLD_P;
    const neededExp = Math.log(targetPL / PREFACTOR_C) / Math.log(ratio);
    let rawD = Math.max(3, Math.ceil(2.0 * neededExp - 1.0));
    if (rawD % 2 === 0) rawD += 1;
    return {
      targetPL,
      achievable: true,
      requiredDistance: rawD,
      physicalQubitsPerLogical: 2 * rawD * rawD - 1,
    };
  });

  return {
    thresholdP: THRESHOLD_P,
    prefactorC: PREFACTOR_C,
    focusP,
    lambdaFactor: Number(lam.toFixed(4)),
    regime,
    willowReferenceLambda: 2.14,
    series,
    targetRecommendations,
  };
}

export interface TransmonDecoherenceResult {
  t1Us: number;
  t2Us: number;
  t2EffectiveUs: number;
  tPhiUs: number | null;
  cycleNs: number;
  tempMk: number;
  freqGhz: number;
  amplitudeDampingProb: number;
  phaseDampingProb: number;
  processFidelity: number;
  averageFidelity: number;
  cycleDecoherenceError: number;
  thermalPhotonOccupation: number;
  thermalExcitationError: number;
  effectivePhysicalErrorRate: number;
}

export function computeTransmonDecoherenceFidelity(params?: {
  t1Us?: number;
  t2Us?: number;
  cycleNs?: number;
  tempMk?: number;
  freqGhz?: number;
}): TransmonDecoherenceResult {
  const t1Us = params?.t1Us ?? 120.0;
  const t2Us = params?.t2Us ?? 95.0;
  const cycleNs = params?.cycleNs ?? 1100.0;
  const tempMk = params?.tempMk ?? 15.0;
  const freqGhz = params?.freqGhz ?? 5.0;

  if (t1Us <= 0 || t2Us <= 0) {
    throw new Error("t1Us and t2Us must be strictly positive");
  }
  if (cycleNs <= 0) {
    throw new Error("cycleNs must be strictly positive");
  }
  if (tempMk <= 0 || freqGhz <= 0) {
    throw new Error("tempMk and freqGhz must be strictly positive");
  }

  const t2EffectiveUs = Math.min(t2Us, 2.0 * t1Us);
  const tUs = cycleNs / 1000.0;

  const expT1 = Math.exp(-tUs / t1Us);
  const expT2 = Math.exp(-tUs / t2EffectiveUs);
  const gammaPhiInvUs = Math.max(0.0, 1.0 / t2EffectiveUs - 1.0 / (2.0 * t1Us));
  const tPhiUs = gammaPhiInvUs > 1e-12 ? 1.0 / gammaPhiInvUs : null;

  const processFidelity = (1.0 + expT1 + 2.0 * expT2) / 4.0;
  const averageFidelity = (2.0 * processFidelity + 1.0) / 3.0;
  const amplitudeDampingProb = 1.0 - expT1;
  const phaseDampingProb = 0.5 * (1.0 - Math.exp(-tUs * gammaPhiInvUs));
  const cycleDecoherenceError = 1.0 - processFidelity;

  const hfOverKbMk = 47.992 * freqGhz;
  const exponent = Math.min(700.0, hfOverKbMk / tempMk);
  const thermalPhotonOccupation = 1.0 / (Math.exp(exponent) - 1.0);
  const thermalExcitationError =
    thermalPhotonOccupation / (1.0 + 2.0 * thermalPhotonOccupation);
  const effectivePhysicalErrorRate = Math.min(
    0.5,
    cycleDecoherenceError + thermalExcitationError
  );

  return {
    t1Us,
    t2Us,
    t2EffectiveUs,
    tPhiUs,
    cycleNs,
    tempMk,
    freqGhz,
    amplitudeDampingProb,
    phaseDampingProb,
    processFidelity,
    averageFidelity,
    cycleDecoherenceError,
    thermalPhotonOccupation,
    thermalExcitationError,
    effectivePhysicalErrorRate,
  };
}

export interface PhysicalLogicalOverhead {
  distance: CodeDistance;
  logicalQubits: number;
  dataQubitsPerLogical: number;
  ancillaQubitsPerLogical: number;
  physicalQubitsPerLogical: number;
  correctableWeightT: number;
  codeRate: number;
  totalDataQubits: number;
  totalAncillaQubits: number;
  totalPhysicalQubits: number;
}

export function computePhysicalLogicalOverhead(
  distance: number,
  logicalQubits = 1
): PhysicalLogicalOverhead {
  const d = validateDistance(distance);
  if (logicalQubits < 1 || !Number.isInteger(logicalQubits)) {
    throw new Error("logicalQubits must be a positive integer");
  }
  const dataQubitsPerLogical = d * d;
  const ancillaQubitsPerLogical = d * d - 1;
  const physicalQubitsPerLogical = 2 * d * d - 1;
  return {
    distance: d,
    logicalQubits,
    dataQubitsPerLogical,
    ancillaQubitsPerLogical,
    physicalQubitsPerLogical,
    correctableWeightT: (d - 1) / 2,
    codeRate: 1.0 / physicalQubitsPerLogical,
    totalDataQubits: logicalQubits * dataQubitsPerLogical,
    totalAncillaQubits: logicalQubits * ancillaQubitsPerLogical,
    totalPhysicalQubits: logicalQubits * physicalQubitsPerLogical,
  };
}

export interface MonteCarloSampleShot {
  seed: number;
  injectedXCount: number;
  injectedZCount: number;
  syndromeDefects: number;
  totalMwpmWeight: number;
  logicalSuccess: boolean;
}

export interface MonteCarloBatchResult {
  distance: CodeDistance;
  physicalErrorRate: number;
  baseSeed: number;
  shots: number;
  logicalFailures: number;
  logicalSuccessRate: number;
  empiricalLogicalErrorRate: number;
  analyticLogicalErrorRate: number;
  meanSyndromeDefects: number;
  meanMatchingWeight: number;
  zeroResidualVerified: boolean;
  sampleShots: MonteCarloSampleShot[];
}

export function runMonteCarloBatch(params?: {
  distance?: number;
  physicalErrorRate?: number;
  baseSeed?: number;
  shots?: number;
}): MonteCarloBatchResult {
  const d = validateDistance(params?.distance ?? 5);
  const physicalErrorRate = params?.physicalErrorRate ?? 0.006;
  const baseSeed = params?.baseSeed ?? 1000;
  const shots = params?.shots ?? 32;

  if (shots < 1 || shots > 500) {
    throw new Error("shots must be between 1 and 500");
  }

  let failures = 0;
  let defectSum = 0;
  let weightSum = 0;
  let zeroResidualVerified = true;
  const sampleShots: MonteCarloSampleShot[] = [];

  for (let offset = 0; offset < shots; offset++) {
    const shotSeed = baseSeed + offset;
    const res = decodeSurfaceCode({
      distance: d,
      physicalErrorRate,
      seed: shotSeed,
    });
    if (!res.logicalSuccess) failures += 1;
    if (res.counts.residualDefectCount !== 0) zeroResidualVerified = false;
    defectSum += res.counts.syndromeDefectCount;
    weightSum += res.counts.totalMwpmWeight;
    if (offset < 12) {
      sampleShots.push({
        seed: shotSeed,
        injectedXCount: res.counts.injectedXCount,
        injectedZCount: res.counts.injectedZCount,
        syndromeDefects: res.counts.syndromeDefectCount,
        totalMwpmWeight: res.counts.totalMwpmWeight,
        logicalSuccess: res.logicalSuccess,
      });
    }
  }

  return {
    distance: d,
    physicalErrorRate,
    baseSeed,
    shots,
    logicalFailures: failures,
    logicalSuccessRate: Number(((shots - failures) / shots).toFixed(6)),
    empiricalLogicalErrorRate: Number((failures / shots).toFixed(6)),
    analyticLogicalErrorRate: analyticLogicalErrorRate(physicalErrorRate, d),
    meanSyndromeDefects: Number((defectSum / shots).toFixed(4)),
    meanMatchingWeight: Number((weightSum / shots).toFixed(4)),
    zeroResidualVerified,
    sampleShots,
  };
}
