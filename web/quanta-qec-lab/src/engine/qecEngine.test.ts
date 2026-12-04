import { describe, expect, it } from "vitest";
import {
  Mulberry32,
  SUPPORTED_DISTANCES,
  THRESHOLD_P,
  analyticLogicalErrorRate,
  buildRotatedSurfaceCode,
  computeLambdaFactor,
  computeThresholdCurve,
  decodeSurfaceCode,
  extractSyndromes,
  findNextNoisySeed,
  injectSeededErrors,
} from "./qecEngine";

describe("Rotated Planar Surface Code [[d^2, 1, d]] Topology", () => {
  it.each(SUPPORTED_DISTANCES)("builds exact d^2 data and d^2-1 stabilizers for d=%i", (d) => {
    const lattice = buildRotatedSurfaceCode(d);
    expect(lattice.dataQubits).toHaveLength(d * d);
    expect(lattice.stabilizers).toHaveLength(d * d - 1);
    expect(lattice.xStabilizers).toHaveLength((d * d - 1) / 2);
    expect(lattice.zStabilizers).toHaveLength((d * d - 1) / 2);
  });

  it.each(SUPPORTED_DISTANCES)("ensures all X and Z stabilizers commute (even overlap) for d=%i", (d) => {
    const lattice = buildRotatedSurfaceCode(d);
    for (const xs of lattice.xStabilizers) {
      const xSet = new Set(xs.dataQubitIds);
      for (const zs of lattice.zStabilizers) {
        const overlap = zs.dataQubitIds.filter((q) => xSet.has(q)).length;
        expect(overlap % 2).toBe(0);
      }
    }
  });

  it.each(SUPPORTED_DISTANCES)(
    "ensures logical X_L and Z_L commute with stabilizers and anti-commute with each other for d=%i",
    (d) => {
      const lattice = buildRotatedSurfaceCode(d);
      const lx = new Set(lattice.logicalXQubits);
      const lz = new Set(lattice.logicalZQubits);
      expect(lx.size).toBe(d);
      expect(lz.size).toBe(d);
      const intersection = [...lx].filter((q) => lz.has(q));
      expect(intersection).toHaveLength(1);

      for (const zs of lattice.zStabilizers) {
        expect(zs.dataQubitIds.filter((q) => lx.has(q)).length % 2).toBe(0);
      }
      for (const xs of lattice.xStabilizers) {
        expect(xs.dataQubitIds.filter((q) => lz.has(q)).length % 2).toBe(0);
      }
    }
  );

  it("rejects unsupported even or out-of-range distances", () => {
    expect(() => buildRotatedSurfaceCode(4)).toThrow(/Unsupported/);
    expect(() => buildRotatedSurfaceCode(13)).toThrow(/Unsupported/);
  });
});

describe("Cross-Runtime Python <-> TypeScript Parity & Deterministic PRNG", () => {
  it("matches exact Python Mulberry32(42) output sequence bit-for-bit", () => {
    const rng = new Mulberry32(42);
    const vals = Array.from({ length: 5 }, () => Number(rng.nextFloat().toFixed(12)));
    expect(vals).toEqual([
      0.60110375192,
      0.448290558998,
      0.85246579349,
      0.669734041439,
      0.174813898746,
    ]);
  });

  it("matches exact Python showcase shot d=5, p=0.004, seed=80", () => {
    const res = decodeSurfaceCode({ distance: 5, physicalErrorRate: 0.004, seed: 80 });
    expect(res.injectedXErrors).toEqual([16]);
    expect(res.injectedZErrors).toEqual([5]);
    expect(res.logicalSuccess).toBe(true);
    expect(res.counts.residualDefectCount).toBe(0);
  });

  it("matches exact Python parity reference d=5, p=0.015, seed=42", () => {
    const res = decodeSurfaceCode({ distance: 5, physicalErrorRate: 0.015, seed: 42 });
    expect(res.injectedXErrors).toEqual([9]);
    expect(res.injectedZErrors).toEqual([]);
    expect(res.recoveryX).toEqual([9]);
    expect(res.recoveryZ).toEqual([]);
    expect(res.logicalSuccess).toBe(true);
  });

  it("findNextNoisySeed locates deterministic shots with visible errors", () => {
    const nextSeed = findNextNoisySeed(5, 0.004, 1, 2);
    const { xErrors, zErrors } = injectSeededErrors(5, 0.004, nextSeed);
    expect(xErrors.length + zErrors.length).toBeGreaterThanOrEqual(2);
  });
});

describe("MWPM Syndrome Decoder & Logical Verification", () => {
  it("corrects every possible single-qubit X error on d=3", () => {
    for (let qid = 0; qid < 9; qid++) {
      const res = decodeSurfaceCode({
        distance: 3,
        physicalErrorRate: 0.004,
        injectedXErrors: [qid],
        injectedZErrors: [],
      });
      expect(res.counts.residualDefectCount).toBe(0);
      expect(res.logicalSuccess).toBe(true);
    }
  });

  it("corrects every possible single-qubit Z error on d=3", () => {
    for (let qid = 0; qid < 9; qid++) {
      const res = decodeSurfaceCode({
        distance: 3,
        physicalErrorRate: 0.004,
        injectedXErrors: [],
        injectedZErrors: [qid],
      });
      expect(res.counts.residualDefectCount).toBe(0);
      expect(res.logicalSuccess).toBe(true);
    }
  });

  it("corrects simultaneous weight-2 X and Z errors on d=5 (t=2)", () => {
    const res = decodeSurfaceCode({
      distance: 5,
      physicalErrorRate: 0.004,
      injectedXErrors: [6, 12],
      injectedZErrors: [3, 18],
    });
    expect(res.counts.residualDefectCount).toBe(0);
    expect(res.logicalSuccess).toBe(true);
    expect(res.matchingChains.length).toBeGreaterThanOrEqual(2);
  });

  it("detects logical X failure when weight-2 column X chain exceeds t=1 on d=3", () => {
    const res = decodeSurfaceCode({
      distance: 3,
      physicalErrorRate: 0.004,
      injectedXErrors: [0, 3],
      injectedZErrors: [],
    });
    expect(res.counts.residualDefectCount).toBe(0);
    expect(res.logicalXError).toBe(true);
    expect(res.logicalZError).toBe(false);
    expect(res.logicalSuccess).toBe(false);
  });

  it("detects logical Z failure when weight-2 row Z chain exceeds t=1 on d=3", () => {
    const res = decodeSurfaceCode({
      distance: 3,
      physicalErrorRate: 0.004,
      injectedXErrors: [],
      injectedZErrors: [0, 1],
    });
    expect(res.counts.residualDefectCount).toBe(0);
    expect(res.logicalXError).toBe(false);
    expect(res.logicalZError).toBe(true);
    expect(res.logicalSuccess).toBe(false);
  });

  it.each(SUPPORTED_DISTANCES)(
    "cancels 100% of residual syndromes under p=2.0% noise for d=%i",
    (d) => {
      for (const seed of [7, 42, 108]) {
        const res = decodeSurfaceCode({ distance: d, physicalErrorRate: 0.02, seed });
        expect(res.counts.residualDefectCount).toBe(0);
        expect(res.residualSyndromes).toEqual([]);
      }
    }
  );

  it("exercises deterministic greedy + 2-opt branch for > 14 defects with 0 residual syndromes", () => {
    const res = decodeSurfaceCode({ distance: 11, physicalErrorRate: 0.18, seed: 99 });
    expect(res.counts.syndromeDefectCount).toBeGreaterThan(14);
    expect(res.counts.residualDefectCount).toBe(0);
  });

  it("cancels even parity inside a single interior Z stabilizer", () => {
    const lattice = buildRotatedSurfaceCode(3);
    const interiorZ = lattice.zStabilizers.find((s) => s.weight === 4)!;
    const { zSyndromes, xSyndromes } = extractSyndromes(
      lattice,
      [interiorZ.dataQubitIds[0], interiorZ.dataQubitIds[1]],
      []
    );
    expect(zSyndromes).not.toContain(interiorZ.id);
    expect(xSyndromes).toEqual([]);
  });

  it("rejects out-of-bounds manual qubit IDs", () => {
    expect(() =>
      decodeSurfaceCode({ distance: 3, injectedXErrors: [99], injectedZErrors: [] })
    ).toThrow(/out of bounds/);
  });
});

describe("Willow Error Threshold & Lambda Suppression Scaling", () => {
  it("crosses cleanly at p_th = 1.0% with p_L = 0.1 across all distances", () => {
    for (const d of SUPPORTED_DISTANCES) {
      expect(analyticLogicalErrorRate(THRESHOLD_P, d)).toBeCloseTo(0.1, 10);
    }
  });

  it("suppresses logical error exponentially by factor Lambda = p_th/p below threshold", () => {
    const p = 0.004;
    const lam = computeLambdaFactor(p);
    expect(lam).toBeCloseTo(2.5, 6);
    const rates = SUPPORTED_DISTANCES.map((d) => analyticLogicalErrorRate(p, d));
    for (let i = 1; i < rates.length; i++) {
      expect(rates[i - 1] / rates[i]).toBeCloseTo(lam, 6);
    }
  });

  it("degrades logical error rate with increasing d above threshold", () => {
    const p = 0.015;
    expect(computeLambdaFactor(p)).toBeLessThan(1);
    expect(analyticLogicalErrorRate(p, 11)).toBeGreaterThan(analyticLogicalErrorRate(p, 3));
  });

  it("computes achievable target distances below threshold and blocks above threshold", () => {
    const below = computeThresholdCurve({ focusP: 0.004 });
    expect(below.regime).toBe("BELOW_THRESHOLD");
    expect(below.series).toHaveLength(5);
    for (const rec of below.targetRecommendations) {
      expect(rec.achievable).toBe(true);
      expect(rec.requiredDistance! % 2).toBe(1);
    }

    const above = computeThresholdCurve({ focusP: 0.015 });
    expect(above.regime).toBe("ABOVE_THRESHOLD");
    for (const rec of above.targetRecommendations) {
      expect(rec.achievable).toBe(false);
      expect(rec.requiredDistance).toBeNull();
    }
  });
});
