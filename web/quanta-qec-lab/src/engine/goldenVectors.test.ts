import { describe, expect, it } from 'vitest';
import goldenJson from '../../../../tests/golden_vectors.json';
import {
  QUANTUM_CRYO_SHIMMER_FRAGMENT_SHADER,
  SAPPHIRE_TRANSMON_FRAGMENT_SHADER,
  STUDIO_BACKDROP_FRAGMENT_SHADER,
  createQuantumCryoShimmerMaterial,
  createSapphireTransmonWaveMaterial,
  createSectionCutawayMaterial,
  createStudioBackdropDomeMaterial,
  createVolumetricFieldMaterial,
} from '../graphics';
import {
  Mulberry32,
  analyticLogicalErrorRate,
  buildRotatedSurfaceCode,
  computeLambdaFactor,
  computePhysicalLogicalOverhead,
  computeTransmonDecoherenceFidelity,
  decodeSurfaceCode,
  runMonteCarloBatch,
} from './qecEngine';
import { computeCryoThermalBudget, type CryoArchitecture } from './cryoEngine';
import { exportStimCircuit, type MemoryBasis } from './stimExporter';
import {
  CRYO_STAGE_SPECS,
  computeLatticeSpacing,
  computeLatticeWorldPos,
  getStageCameraPreset,
  type CryoCameraMode,
} from './cryoChandelierScene';
import { clampDeltaTime, detectRenderTier } from '../graphics/studioStageRuntime';

interface GoldenFile {
  schema: string;
  threshold_p: number;
  mulberry32: {
    seed_42: number[];
    seed_3366: number[];
  };
  topology_and_overhead: Array<{
    distance: number;
    data_qubits: number;
    x_stabilizers: number;
    z_stabilizers: number;
    total_stabilizers: number;
    physical_per_logical: number;
    correctable_weight_t: number;
    code_rate: number;
    total_physical_10_logical: number;
    commutation_overlaps: number[];
    logical_x_qubits: number[];
    logical_z_qubits: number[];
  }>;
  decode_vectors: Array<{
    id: string;
    input: {
      distance: number;
      p: number;
      seed: number;
      x: number[] | null;
      z: number[] | null;
    };
    expected: {
      injected_x_errors: number[];
      injected_z_errors: number[];
      z_syndromes: string[];
      x_syndromes: string[];
      recovery_x: number[];
      recovery_z: number[];
      residual_defect_count: number;
      matching_chain_count: number;
      total_mwpm_weight: number;
      logical_x_error: boolean;
      logical_z_error: boolean;
      logical_success: boolean;
      lambda_factor: number;
      analytic_logical_error_rate: number;
    };
  }>;
  suppression_vectors: Array<{
    p: number;
    distance: number;
    lambda_factor: number;
    analytic_p_l: number;
  }>;
  decoherence_vectors: Array<{
    id: string;
    input: {
      t1_us: number;
      t2_us: number;
      cycle_ns: number;
      temp_mk: number;
      freq_ghz: number;
    };
    expected: {
      t2_effective_us: number;
      amplitude_damping_prob: number;
      phase_damping_prob: number;
      process_fidelity: number;
      average_fidelity: number;
      cycle_decoherence_error: number;
      thermal_photon_occupation: number;
      thermal_excitation_error: number;
      effective_physical_error_rate: number;
    };
  }>;
  cryo_vectors: Array<{
    id: string;
    input: {
      physical_qubits: number;
      code_distance: number;
      readout_mux: 4 | 8 | 16;
      cryo_architecture: CryoArchitecture;
    };
    expected: {
      qubits_per_logical: number;
      logical_qubit_capacity: number;
      bottleneck_stage: string;
      equilibrium_mxc_temp_mk: number;
      thermal_photon_occupation: number;
      cryostat_modules_required: number;
      max_single_cryostat_qubits: number;
      five_stage_cascade: Array<{
        stage: string;
        heat_load_uw: number;
        cooling_capacity_uw: number;
        headroom_uw: number;
        utilization_pct: number;
        status: string;
      }>;
    };
  }>;
  monte_carlo_vectors: Array<{
    id: string;
    input: {
      distance: number;
      physical_error_rate: number;
      base_seed: number;
      shots: number;
    };
    expected: {
      logical_failures: number;
      logical_success_rate: number;
      empirical_logical_error_rate: number;
      analytic_logical_error_rate: number;
      mean_syndrome_defects: number;
      mean_matching_weight: number;
      zero_residual_verified: boolean;
      sample_shots: Array<{
        seed: number;
        injected_x_count: number;
        injected_z_count: number;
        syndrome_defects: number;
        total_mwpm_weight: number;
        logical_success: boolean;
      }>;
    };
  }>;
  stim_vectors: Array<{
    input: {
      distance: number;
      rounds: number;
      basis: MemoryBasis;
      physical_error_rate: number;
    };
    expected: {
      metrics: {
        data_qubits: number;
        ancilla_qubits: number;
        total_qubits: number;
        detector_count: number;
        cx_gate_count: number;
        line_count: number;
      };
      lambda_factor: number;
      analytic_logical_error_rate: number;
    };
  }>;
}

const GOLDEN: GoldenFile = goldenJson as unknown as GoldenFile;

describe('Shared tests/golden_vectors.json Cross-Language Parity (TS == Python)', () => {
  it('verifies schema header and 1.0% threshold constant', () => {
    expect(GOLDEN.schema).toBe('quanta-qec-surface/golden-vectors/v4.0');
    expect(GOLDEN.threshold_p).toBe(0.01);
  });

  it('matches Mulberry32 deterministic float streams bit-for-bit across seed 42 and 3366', () => {
    const r42 = new Mulberry32(42);
    const got42 = Array.from({ length: 8 }, () => Number(r42.nextFloat().toFixed(12)));
    expect(got42).toEqual(GOLDEN.mulberry32.seed_42);

    const r3366 = new Mulberry32(3366);
    const got3366 = Array.from({ length: 8 }, () => Number(r3366.nextFloat().toFixed(12)));
    expect(got3366).toEqual(GOLDEN.mulberry32.seed_3366);
  });

  it.each(GOLDEN.topology_and_overhead)(
    'matches rotated [[d^2, 1, d]] topology, commutation, and overhead for d=$distance',
    (vec) => {
      const lat = buildRotatedSurfaceCode(vec.distance);
      expect(lat.dataQubits).toHaveLength(vec.data_qubits);
      expect(lat.xStabilizers).toHaveLength(vec.x_stabilizers);
      expect(lat.zStabilizers).toHaveLength(vec.z_stabilizers);
      expect(lat.stabilizers).toHaveLength(vec.total_stabilizers);
      expect(lat.logicalXQubits).toEqual(vec.logical_x_qubits);
      expect(lat.logicalZQubits).toEqual(vec.logical_z_qubits);

      const overlaps = new Set<number>();
      for (const xs of lat.xStabilizers) {
        const xSet = new Set(xs.dataQubitIds);
        for (const zs of lat.zStabilizers) {
          const ov = zs.dataQubitIds.filter((q) => xSet.has(q)).length;
          expect(ov === 0 || ov === 2).toBe(true);
          overlaps.add(ov);
        }
      }
      expect(Array.from(overlaps).sort((a, b) => a - b)).toEqual(vec.commutation_overlaps);

      const ov1 = computePhysicalLogicalOverhead(vec.distance, 1);
      expect(ov1.physicalQubitsPerLogical).toBe(vec.physical_per_logical);
      expect(ov1.correctableWeightT).toBe(vec.correctable_weight_t);
      expect(ov1.codeRate).toBeCloseTo(vec.code_rate, 11);

      const ov10 = computePhysicalLogicalOverhead(vec.distance, 10);
      expect(ov10.totalPhysicalQubits).toBe(vec.total_physical_10_logical);
    },
  );

  it.each(GOLDEN.decode_vectors)(
    'matches Python MWPM syndromes, weights, recovery & logical verdict for $id',
    (vec) => {
      const { input, expected } = vec;
      const res = decodeSurfaceCode({
        distance: input.distance,
        physicalErrorRate: input.p,
        seed: input.seed,
        injectedXErrors: input.x ?? undefined,
        injectedZErrors: input.z ?? undefined,
      });

      expect(res.injectedXErrors).toEqual(expected.injected_x_errors);
      expect(res.injectedZErrors).toEqual(expected.injected_z_errors);
      expect(res.zSyndromes).toEqual(expected.z_syndromes);
      expect(res.xSyndromes).toEqual(expected.x_syndromes);
      expect(res.recoveryX).toEqual(expected.recovery_x);
      expect(res.recoveryZ).toEqual(expected.recovery_z);
      expect(res.counts.residualDefectCount).toBe(0);
      expect(res.counts.residualDefectCount).toBe(expected.residual_defect_count);
      expect(res.counts.matchingChainCount).toBe(expected.matching_chain_count);
      expect(res.counts.totalMwpmWeight).toBe(expected.total_mwpm_weight);
      expect(res.logicalXError).toBe(expected.logical_x_error);
      expect(res.logicalZError).toBe(expected.logical_z_error);
      expect(res.logicalSuccess).toBe(expected.logical_success);
      expect(res.lambdaFactor).toBeCloseTo(expected.lambda_factor, 8);
      expect(res.analyticLogicalErrorRate).toBeCloseTo(expected.analytic_logical_error_rate, 12);
    },
  );

  it('matches all 30 logical error suppression p_L and Lambda vectors exactly', () => {
    expect(GOLDEN.suppression_vectors.length).toBe(30);
    for (const vec of GOLDEN.suppression_vectors) {
      expect(computeLambdaFactor(vec.p)).toBeCloseTo(vec.lambda_factor, 8);
      expect(analyticLogicalErrorRate(vec.p, vec.distance)).toBeCloseTo(vec.analytic_p_l, 12);
    }
  });

  it.each(GOLDEN.decoherence_vectors)(
    'matches T1/T2 superconducting transmon decoherence fidelity for $id',
    (vec) => {
      const { input, expected } = vec;
      const got = computeTransmonDecoherenceFidelity({
        t1Us: input.t1_us,
        t2Us: input.t2_us,
        cycleNs: input.cycle_ns,
        tempMk: input.temp_mk,
        freqGhz: input.freq_ghz,
      });

      expect(got.t2EffectiveUs).toBe(expected.t2_effective_us);
      expect(got.t2EffectiveUs).toBeLessThanOrEqual(2 * input.t1_us);
      expect(got.amplitudeDampingProb).toBeCloseTo(expected.amplitude_damping_prob, 10);
      expect(got.phaseDampingProb).toBeCloseTo(expected.phase_damping_prob, 10);
      expect(got.processFidelity).toBeCloseTo(expected.process_fidelity, 10);
      expect(got.averageFidelity).toBeCloseTo(expected.average_fidelity, 10);
      expect(got.cycleDecoherenceError).toBeCloseTo(expected.cycle_decoherence_error, 10);
      expect(got.thermalPhotonOccupation).toBeCloseTo(expected.thermal_photon_occupation, 12);
      expect(got.thermalExcitationError).toBeCloseTo(expected.thermal_excitation_error, 12);
      expect(got.effectivePhysicalErrorRate).toBeCloseTo(expected.effective_physical_error_rate, 10);
    },
  );

  it.each(GOLDEN.cryo_vectors)(
    'matches 5-stage dilution cryostat thermal power cascade for $id',
    (vec) => {
      const { input, expected } = vec;
      const got = computeCryoThermalBudget({
        physicalQubits: input.physical_qubits,
        codeDistance: input.code_distance,
        readoutMux: input.readout_mux,
        cryoArchitecture: input.cryo_architecture,
      });

      expect(got.qubitsPerLogical).toBe(expected.qubits_per_logical);
      expect(got.logicalQubitCapacity).toBe(expected.logical_qubit_capacity);
      expect(got.bottleneckStage).toBe(expected.bottleneck_stage);
      expect(got.equilibriumMxcTempMk).toBe(expected.equilibrium_mxc_temp_mk);
      expect(got.thermalPhotonOccupation).toBe(expected.thermal_photon_occupation);
      expect(got.cryostatModulesRequired).toBe(expected.cryostat_modules_required);
      expect(got.maxSingleCryostatQubits).toBe(expected.max_single_cryostat_qubits);
      expect(got.fiveStageCascade).toHaveLength(5);

      for (let i = 0; i < 5; i++) {
        const g = got.fiveStageCascade[i];
        const e = expected.five_stage_cascade[i];
        expect(g.stage).toBe(e.stage);
        expect(g.heatLoadUw).toBe(e.heat_load_uw);
        expect(g.coolingCapacityUw).toBe(e.cooling_capacity_uw);
        expect(g.headroomUw).toBe(e.headroom_uw);
        expect(g.utilizationPct).toBe(e.utilization_pct);
        expect(g.status).toBe(e.status);
      }
    },
  );

  it.each(GOLDEN.monte_carlo_vectors)(
    'matches deterministic Monte-Carlo syndrome replay batch $id',
    (vec) => {
      const got = runMonteCarloBatch({
        distance: vec.input.distance,
        physicalErrorRate: vec.input.physical_error_rate,
        baseSeed: vec.input.base_seed,
        shots: vec.input.shots,
      });
      expect(got.logicalFailures).toBe(vec.expected.logical_failures);
      expect(got.logicalSuccessRate).toBe(vec.expected.logical_success_rate);
      expect(got.empiricalLogicalErrorRate).toBe(vec.expected.empirical_logical_error_rate);
      expect(got.meanSyndromeDefects).toBe(vec.expected.mean_syndrome_defects);
      expect(got.meanMatchingWeight).toBe(vec.expected.mean_matching_weight);
      expect(got.zeroResidualVerified).toBe(true);
      expect(got.sampleShots).toHaveLength(vec.expected.sample_shots.length);
      for (let i = 0; i < got.sampleShots.length; i++) {
        expect(got.sampleShots[i].seed).toBe(vec.expected.sample_shots[i].seed);
        expect(got.sampleShots[i].totalMwpmWeight).toBe(
          vec.expected.sample_shots[i].total_mwpm_weight,
        );
        expect(got.sampleShots[i].logicalSuccess).toBe(
          vec.expected.sample_shots[i].logical_success,
        );
      }
    },
  );

  it.each(GOLDEN.stim_vectors)(
    'matches Google Stim exporter resource metrics for d=$input.distance basis=$input.basis',
    (vec) => {
      const got = exportStimCircuit({
        distance: vec.input.distance,
        rounds: vec.input.rounds,
        basis: vec.input.basis,
        physicalErrorRate: vec.input.physical_error_rate,
      });
      expect(got.metrics.dataQubits).toBe(vec.expected.metrics.data_qubits);
      expect(got.metrics.ancillaQubits).toBe(vec.expected.metrics.ancilla_qubits);
      expect(got.metrics.totalQubits).toBe(vec.expected.metrics.total_qubits);
      expect(got.metrics.detectorCount).toBe(vec.expected.metrics.detector_count);
      expect(got.metrics.cxGateCount).toBe(vec.expected.metrics.cx_gate_count);
      expect(got.metrics.lineCount).toBe(vec.expected.metrics.line_count);
      expect(got.lambdaFactor).toBe(vec.expected.lambda_factor);
    },
  );
});

describe('Wave 11 3D Chandelier Scene & Field-Hardening Rules 1-12 Contracts', () => {
  it('defines all 5 cryogenic temperature stages in descending elevation from 50K to 15mK', () => {
    expect(CRYO_STAGE_SPECS.map((s) => s.id)).toEqual(['50K', '4K', '800mK', '100mK', '15mK']);
    for (let i = 1; i < CRYO_STAGE_SPECS.length; i++) {
      expect(CRYO_STAGE_SPECS[i].elevationY).toBeLessThan(CRYO_STAGE_SPECS[i - 1].elevationY);
      expect(CRYO_STAGE_SPECS[i].radius).toBeLessThan(CRYO_STAGE_SPECS[i - 1].radius);
    }
  });

  it.each(['hero', 'macro', 'chandelier', 'mxc'] as CryoCameraMode[])(
    'computes finite bounded spherical camera presets for %s view',
    (mode) => {
      const cam = getStageCameraPreset(mode, 5);
      expect(cam.radius).toBeGreaterThan(4);
      expect(cam.radius).toBeLessThan(20);
      expect(cam.phi).toBeGreaterThan(0.1);
      expect(cam.phi).toBeLessThan(Math.PI / 2);
    },
  );

  it('centers rotated surface-code coordinates symmetrically around origin for all distances', () => {
    for (const d of [3, 5, 7, 9, 11]) {
      const spacing = computeLatticeSpacing(d);
      expect(spacing).toBeGreaterThan(0.25);
      const [x0, y0, z0] = computeLatticeWorldPos(0, 0, d, 0.1);
      const [xN, yN, zN] = computeLatticeWorldPos(d - 1, d - 1, d, 0.1);
      expect(x0 + xN).toBeCloseTo(0, 10);
      expect(z0 + zN).toBeCloseTo(0, 10);
      expect(y0).toBe(0.1);
      expect(yN).toBe(0.1);
    }
  });

  it('clamps SwiftShader render tier profile to DPR 1.0, 512px shadows, 145ms interval, shadowAutoUpdate false', () => {
    const profile = detectRenderTier(null);
    expect(profile.tier).toBe('balanced-swiftshader');
    expect(profile.maxDpr).toBe(1.0);
    expect(profile.shadowMapSize).toBe(512);
    expect(profile.minFrameIntervalMs).toBe(145);
    expect(profile.shadowAutoUpdate).toBe(false);
    expect(clampDeltaTime(-0.5)).toBe(0);
    expect(clampDeltaTime(1.2)).toBe(0.05);
  });

  it('registers >= 5 distinct custom GLSL shaders with valid tonemapping & colorspace outputs', () => {
    const mats = [
      createQuantumCryoShimmerMaterial({ stageNorm: 0.5 }),
      createSapphireTransmonWaveMaterial(5),
      createSectionCutawayMaterial({ cutEnabled: true }),
      createVolumetricFieldMaterial({ mode: 'fresnel-barrier' }),
      createStudioBackdropDomeMaterial(),
    ];
    const tags = new Set(mats.map((m) => String(m.userData.tvtCustomShader)));
    expect(tags.size).toBe(5);
    expect(QUANTUM_CRYO_SHIMMER_FRAGMENT_SHADER).toContain('tonemapping_fragment');
    expect(SAPPHIRE_TRANSMON_FRAGMENT_SHADER).toContain('colorspace_fragment');
    expect(STUDIO_BACKDROP_FRAGMENT_SHADER).toContain('uLabMode');
    mats.forEach((m) => m.dispose());
  });

  it('rejects invalid T1/T2 decoherence & physical overhead arguments', () => {
    expect(() => computeTransmonDecoherenceFidelity({ t1Us: 0 })).toThrow();
    expect(() => computeTransmonDecoherenceFidelity({ t2Us: -10 })).toThrow();
    expect(() => computeTransmonDecoherenceFidelity({ cycleNs: 0 })).toThrow();
    expect(() => computePhysicalLogicalOverhead(5, 0)).toThrow();
  });
});
