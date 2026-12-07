import * as THREE from 'three';
import type { CryoLightingMode } from './cryoChandelierScene';
import { CRYO_STAGE_SPECS } from './cryoChandelierScene';
import type { QuantumChoreographyFrame } from './quantumActivityDirector';
import { dampValue, type DisposableRegistry } from '../graphics';

export interface LatticeStabilizerTarget {
  readonly x: number;
  readonly z: number;
  readonly stabType: 'X' | 'Z';
  readonly triggered: boolean;
}

export interface LatticeFaultTarget {
  readonly x: number;
  readonly z: number;
  readonly hasX: boolean;
  readonly hasZ: boolean;
  readonly recovered: boolean;
}

interface CoaxPulseMeta {
  readonly bundleAngle: number;
  readonly phaseOffset: number;
  readonly colorHex: number;
}

interface CryoMoteMeta {
  readonly angle: number;
  readonly radiusBias: number;
  readonly phaseOffset: number;
  readonly speed: number;
}

interface LaserPhotonMeta {
  readonly phase: number;
}

interface FluxPodRuntime {
  readonly carriageGroup: THREE.Group;
  readonly barrelGroup: THREE.Group;
  readonly lensTipLocal: THREE.Vector3;
  readonly beamCoreMesh: THREE.Mesh;
  readonly beamCoreMat: THREE.MeshBasicMaterial;
  readonly beamHaloMesh: THREE.Mesh;
  readonly beamHaloMat: THREE.MeshBasicMaterial;
  readonly statusLedMat: THREE.MeshBasicMaterial;
  readonly baseAngle: number;
  readonly targetPos: THREE.Vector3;
  readonly smoothTarget: THREE.Vector3;
}

const DEFAULT_ANCILLA_TARGETS: readonly LatticeStabilizerTarget[] = [
  { x: 0.62, z: 0.31, stabType: 'X', triggered: true },
  { x: 0.31, z: -0.62, stabType: 'Z', triggered: true },
  { x: -0.31, z: 0.62, stabType: 'Z', triggered: true },
  { x: 0.93, z: -0.31, stabType: 'X', triggered: true },
];

const DEFAULT_FAULT_TARGETS: readonly LatticeFaultTarget[] = [
  { x: -0.62, z: -0.62, hasX: true, hasZ: false, recovered: false },
  { x: 0.62, z: 0.62, hasX: false, hasZ: true, recovered: false },
  { x: 0.0, z: -0.62, hasX: true, hasZ: false, recovered: false },
];

function mergeActorParts(geos: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed: THREE.BufferGeometry[] = [];
  let totalVerts = 0;

  for (const raw of geos) {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const pos = g.getAttribute('position');
    if (!g.getAttribute('uv')) {
      const uvArr = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        uvArr[i * 2] = pos.getX(i) * 0.5 + 0.5;
        uvArr[i * 2 + 1] = pos.getY(i) * 0.5 + 0.5;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    }
    totalVerts += pos.count;
    nonIndexed.push(g);
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (const g of nonIndexed) {
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      const i3 = (offset + i) * 3;
      const i2 = (offset + i) * 2;
      positions[i3] = pos.getX(i);
      positions[i3 + 1] = pos.getY(i);
      positions[i3 + 2] = pos.getZ(i);
      normals[i3] = norm.getX(i);
      normals[i3 + 1] = norm.getY(i);
      normals[i3 + 2] = norm.getZ(i);
      uvs[i2] = uv.getX(i);
      uvs[i2 + 1] = uv.getY(i);
    }
    offset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingSphere();
  return merged;
}

function sampleChandelierRadiusAtY(y: number): number {
  if (y >= 5.35) return 3.44;
  if (y >= 4.35) {
    const t = (y - 4.35) / 1.0;
    return 3.06 + (3.44 - 3.06) * t;
  }
  if (y >= 3.38) {
    const t = (y - 3.38) / 0.97;
    return 2.68 + (3.06 - 2.68) * t;
  }
  if (y >= 2.48) {
    const t = (y - 2.48) / 0.9;
    return 2.34 + (2.68 - 2.34) * t;
  }
  if (y >= 1.62) {
    const t = (y - 1.62) / 0.86;
    return 2.08 + (2.34 - 2.08) * t;
  }
  const t = Math.max(0, (y - 0.05) / 1.57);
  return 2.66 + (2.08 - 2.66) * t;
}

function createSoftContactDiscTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x / (size - 1)) * 2 - 1;
      const dy = (y / (size - 1)) * 2 - 1;
      const r = Math.hypot(dx, dy);
      const a = Math.max(0, 1 - r) ** 2.1 * 0.62;
      const idx = (y * size + x) * 4;
      data[idx] = 4;
      data[idx + 1] = 8;
      data[idx + 2] = 16;
      data[idx + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createConsoleScreenTexture(
  phaseIndex: number,
  registry: DisposableRegistry,
): THREE.Texture {
  if (typeof document === 'undefined') {
    const fallback = new THREE.DataTexture(new Uint8Array([14, 24, 48, 255]), 1, 1);
    fallback.needsUpdate = true;
    return registry.track(fallback);
  }

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = new THREE.DataTexture(new Uint8Array([14, 24, 48, 255]), 1, 1);
    fallback.needsUpdate = true;
    return registry.track(fallback);
  }

  const accents = ['#38bdf8', '#a78bfa', '#f59e0b', '#10b981'];
  const titles = [
    '15.0 mK DILUTION STAGES',
    'RF PROBE GIMBAL 5.24 GHz',
    'QEC FLUX EMITTER RING',
    '15 mK CHANDELIER LOCKED',
  ];
  const subBadges = ['HE-3 CASCADE', 'ANCILLA LOCK', 'HEALING X/Z', '0 RESIDUAL ERR'];
  const accent = accents[phaseIndex] ?? '#38bdf8';

  ctx.fillStyle = '#070c1a';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  for (let gx = 32; gx < 512; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, 256);
    ctx.stroke();
  }
  for (let gy = 32; gy < 256; gy += 32) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(512, gy);
    ctx.stroke();
  }

  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 240);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(14, 14, 484, 44);

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(34, 36, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 19px Consolas, monospace';
  ctx.fillText(titles[phaseIndex] ?? titles[0], 50, 43);

  ctx.fillStyle = accent;
  ctx.font = 'bold 13px Consolas, monospace';
  ctx.fillText(subBadges[phaseIndex] ?? subBadges[0], 362, 42);

  // Left block: 5-Stage Thermal Bars
  const stageLabels = ['50K', '4K', '800mK', '100mK', '15mK'];
  const barRatios =
    phaseIndex === 0
      ? [0.42, 0.36, 0.30, 0.25, 0.18]
      : phaseIndex === 1
        ? [0.58, 0.62, 0.56, 0.52, 0.44]
        : phaseIndex === 2
          ? [0.64, 0.58, 0.66, 0.60, 0.50]
          : [0.38, 0.34, 0.28, 0.22, 0.16];

  ctx.font = 'bold 13px Consolas, monospace';
  for (let i = 0; i < stageLabels.length; i++) {
    const y = 80 + i * 31;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(stageLabels[i], 24, y + 12);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(78, y, 132, 14);
    ctx.fillStyle = i === 4 ? accent : '#e5b95c';
    ctx.fillRect(78, y, Math.round(132 * barRatios[i]), 14);
  }

  // Right block: Live RF Probe & Flux Stabilizer Oscilloscope
  ctx.strokeStyle = 'rgba(229, 185, 92, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(232, 74, 254, 152);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const wx = 244 + t * 230;
    let wy = 148;
    if (phaseIndex === 0) {
      wy = 152 - Math.sin(t * Math.PI * 4) * 18 * Math.exp(-t * 1.1);
    } else if (phaseIndex === 1) {
      const env = Math.sin(t * Math.PI);
      wy = 150 - Math.sin(t * Math.PI * 14) * 44 * env;
    } else if (phaseIndex === 2) {
      wy = 150 - (Math.sin(t * Math.PI * 8) * 28 + Math.cos(t * Math.PI * 16) * 14);
    } else {
      wy = 150 - Math.sin(t * Math.PI * 6) * 12;
    }
    if (i === 0) ctx.moveTo(wx, wy);
    else ctx.lineTo(wx, wy);
  }
  ctx.stroke();

  ctx.fillStyle = '#f4d382';
  ctx.font = 'bold 13px Consolas, monospace';
  const metricText =
    phaseIndex === 0
      ? 'MXC: 15.0 mK | HE-3 STABLE'
      : phaseIndex === 1
        ? 'PROBE: 5.24 GHz | GIMBAL ON'
        : phaseIndex === 2
          ? 'FLUX RING: 3 PODS | MWPM OK'
          : 'FIDELITY: 99.64% | 6 BUS OK';
  ctx.fillText(metricText, 240, 214);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return registry.track(tex);
}

function createQuantumBusShuttleGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Sleek aerodynamic superconducting resonator pod aligned along +Z travel direction
  const body = new THREE.BoxGeometry(0.16, 0.085, 0.34);
  parts.push(body);

  const nose = new THREE.ConeGeometry(0.085, 0.14, 6);
  nose.rotateX(Math.PI / 2);
  nose.translate(0, 0, 0.24);
  parts.push(nose);

  const tail = new THREE.ConeGeometry(0.075, 0.11, 6);
  tail.rotateX(-Math.PI / 2);
  tail.translate(0, 0, -0.22);
  parts.push(tail);

  const leftFin = new THREE.BoxGeometry(0.11, 0.025, 0.18);
  leftFin.translate(0.11, 0.01, -0.02);
  parts.push(leftFin);

  const rightFin = new THREE.BoxGeometry(0.11, 0.025, 0.18);
  rightFin.translate(-0.11, 0.01, -0.02);
  parts.push(rightFin);

  const merged = mergeActorParts(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Wave 21A Context-Authentic Non-Human Cryogenic Quantum Hardware Actors:
 * 1. Articulated Cryogenic Microwave-Coax Readout Probe Arm & Golden RF Waveguide Gimbal:
 *    Precision gold-plated OFHC copper & brushed-titanium linear Z-stage gantry anchored beside
 *    the 15 mK mixing-chamber plate, aiming directional microwave readout pulses + expanding
 *    wavefront rings directly at active X/Z ancilla stabilizers on the sapphire chip.
 * 2. Automated QEC Syndrome-Corrector Laser/Flux Stabilizer Ring & 3 Orbiting Emitter Pods:
 *    Superconducting dual-rail collar encircling the 15 mK MXC flange with 3 articulating
 *    cryogenic flux-pulse emitter pods firing crisp cyan/gold correction beams + healing photon
 *    streams straight onto red Pauli X/Z bit-flip errors to heal them to logical equilibrium.
 * 3. 6 Traveling Quantum Bus Shuttles gliding continuously along the QPU perimeter cryo-bus rail.
 * 4. Illuminated 15 mK Cryo-Pulse RF Telemetry Console + Cryogenic Photonic Collimator Tower +
 *    Microwave Coax Control Pulse Rings, MWPM Recovery Arcs, He-3 Cryo Halo & Logical Lock Crown.
 *
 * Strict invariants: ZERO human figures, ZERO PointLights, ZERO per-frame allocations, full dispose().
 */
export class LivingQuantumActors {
  public readonly root = new THREE.Group();

  // Primary Actor: Articulated Cryo Microwave-Coax Readout Probe Arm & Golden RF Waveguide Gimbal
  private readonly probeGantryRoot = new THREE.Group();
  private readonly probeCarriageGroup = new THREE.Group();
  private readonly probeShoulderYaw = new THREE.Group();
  private readonly probeUpperArmPivot = new THREE.Group();
  private readonly probeElbowPivot = new THREE.Group();
  private readonly probeGimbalPivot = new THREE.Group();
  private readonly probeHornGroup = new THREE.Group();
  private readonly probeHornTipLocal = new THREE.Vector3(0, 0, 0.30);
  private readonly probeCapBeaconMat: THREE.MeshBasicMaterial;
  private readonly probeLensMat: THREE.MeshBasicMaterial;
  private readonly probeBeamCoreMesh: THREE.Mesh;
  private readonly probeBeamCoreMat: THREE.MeshBasicMaterial;
  private readonly probeBeamConeMesh: THREE.Mesh;
  private readonly probeBeamConeMat: THREE.MeshBasicMaterial;
  private readonly probeWaveRingsInstanced: THREE.InstancedMesh;
  private readonly probeWaveRingMat: THREE.MeshBasicMaterial;
  private readonly probeTargetReticle: THREE.Mesh;
  private readonly probeTargetReticleMat: THREE.MeshBasicMaterial;
  private readonly probeTargetPos = new THREE.Vector3(0.62, 0.08, 0.31);
  private readonly probeGoalPos = new THREE.Vector3(0.62, 0.08, 0.31);

  // Secondary Actor: Automated QEC Syndrome-Corrector Laser/Flux Stabilizer Ring + 3 Emitter Pods
  private readonly fluxPods: FluxPodRuntime[] = [];
  private readonly fluxPhotonInstanced: THREE.InstancedMesh;
  private readonly fluxPhotonMat: THREE.MeshBasicMaterial;
  private readonly faultCoreInstanced: THREE.InstancedMesh;
  private readonly faultCoreMat: THREE.MeshBasicMaterial;
  private readonly faultHealRingInstanced: THREE.InstancedMesh;
  private readonly faultHealRingMat: THREE.MeshBasicMaterial;

  // Secondary Actor Part B: 6 Traveling Quantum Bus Shuttles around the 15 mK QPU perimeter bus
  private readonly busShuttleInstanced: THREE.InstancedMesh;
  private readonly busCoreInstanced: THREE.InstancedMesh;
  private readonly busCoreMat: THREE.MeshBasicMaterial;

  // Cryo-Pulse Telemetry Console Hardware
  private readonly consoleScreenMat: THREE.MeshStandardMaterial;
  private readonly consolePhaseTextures: THREE.Texture[] = [];
  private readonly consoleStageLedMats: THREE.MeshBasicMaterial[] = [];
  private readonly consoleLockHalo: THREE.Mesh;
  private readonly consoleLockHaloMat: THREE.MeshBasicMaterial;
  private readonly consoleFloorGlowMat: THREE.MeshBasicMaterial;

  // Cryogenic Photonic Readout Collimator Tower (Left Balance)
  private readonly laserCoreMat: THREE.MeshBasicMaterial;
  private readonly laserHaloMat: THREE.MeshBasicMaterial;
  private readonly laserPhotonInstanced: THREE.InstancedMesh;
  private readonly laserPhotonMeta: LaserPhotonMeta[] = [];
  private readonly laserOrigin = new THREE.Vector3(-4.04, 1.24, 1.38);
  private readonly laserTarget = new THREE.Vector3(0.0, 0.14, 0.0);

  // Microwave Qubit Control Pulse Rings & Coaxial RF Packets
  private readonly microwaveRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }> = [];
  private readonly coaxPacketInstanced: THREE.InstancedMesh;
  private readonly coaxPackets: CoaxPulseMeta[] = [];

  // MWPM Syndrome Correction Arcs
  private readonly syndromeArcMats: THREE.MeshBasicMaterial[] = [];

  // Cryo-Shield Thermal Halo & Frost Motes
  private readonly cryoHaloRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; baseY: number; baseR: number }> = [];
  private readonly cryoVeilMat: THREE.MeshBasicMaterial;
  private readonly cryoMoteInstanced: THREE.InstancedMesh;
  private readonly cryoMotes: CryoMoteMeta[] = [];

  // Emerald Logical Qubit Lock Crown & Base Halo
  private readonly lockCrownOuter: THREE.Group;
  private readonly lockCrownInner: THREE.Mesh;
  private readonly lockCrownMat: THREE.MeshBasicMaterial;
  private readonly lockCrownSoftMat: THREE.MeshBasicMaterial;
  private readonly lockBaseRing: THREE.Mesh;
  private readonly lockBaseMat: THREE.MeshBasicMaterial;

  // Live synced lattice targets (updated only on discrete syncState, zero per-frame allocations!)
  private stabilizerTargets: LatticeStabilizerTarget[] = [...DEFAULT_ANCILLA_TARGETS];
  private faultTargets: LatticeFaultTarget[] = [...DEFAULT_FAULT_TARGETS];

  // Pre-allocated scratch transforms (ZERO allocations in update loop!)
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpPos2 = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpMid = new THREE.Vector3();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpColor = new THREE.Color();
  private readonly upAxis = new THREE.Vector3(0, 1, 0);

  // Smoothly damped channel intensities & kinematics
  private smCryo = 0.9;
  private smPulse = 0.35;
  private smProbe = 0.65;
  private smFlux = 0.62;
  private smBusSpeed = 0.55;
  private smLaser = 0.48;
  private smArc = 0.24;
  private smAnomaly = 0.24;
  private smLock = 0.14;
  private busOrbitAccum = 0;
  private fluxOrbitAccum = 0;
  private currentConsolePhase = -1;
  private disposed = false;

  public constructor(registry: DisposableRegistry) {
    this.root.name = 'living-quantum-actors-root';

    const contactTex = registry.track(createSoftContactDiscTexture());

    // Precision Museum-Grade Cryogenic Hardware Materials (ZERO PointLights!)
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#f2c75c',
      emissive: '#47300a',
      emissiveIntensity: 0.36,
      roughness: 0.22,
      metalness: 0.90,
    });
    const copperCoaxMat = new THREE.MeshStandardMaterial({
      color: '#e6a955',
      emissive: '#3e2208',
      emissiveIntensity: 0.32,
      roughness: 0.26,
      metalness: 0.86,
    });
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: '#9db0c8',
      emissive: '#172238',
      emissiveIntensity: 0.24,
      roughness: 0.30,
      metalness: 0.84,
    });
    const darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: '#141d32',
      emissive: '#091022',
      emissiveIntensity: 0.28,
      roughness: 0.34,
      metalness: 0.74,
    });

    // =========================================================================
    // 1. PRIMARY NON-HUMAN ACTOR:
    //    ARTICULATED CRYOGENIC MICROWAVE-COAX READOUT PROBE ARM & GOLDEN RF GIMBAL
    //    Mounted cleanly at the open +X bay portal (x=3.72, y=-0.98, z=0.08),
    //    descending beside the 15 mK MXC plate with zero cable/shield clipping!
    // =========================================================================
    this.probeGantryRoot.name = 'cryo-microwave-probe-arm';
    this.probeGantryRoot.position.set(3.72, -0.98, 0.08);
    this.probeGantryRoot.rotation.y = -Math.atan2(0.08, 3.72);
    this.root.add(this.probeGantryRoot);

    const gantryShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.84, 24),
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    gantryShadow.rotation.x = -Math.PI / 2;
    gantryShadow.position.y = 0.015;
    this.probeGantryRoot.add(gantryShadow);

    // Merged Static Gantry Titanium Hardware (plinth + twin linear guide rails + encoder column)
    const gantryTiParts: THREE.BufferGeometry[] = [];
    const plinthLower = new THREE.CylinderGeometry(0.56, 0.68, 0.20, 8);
    plinthLower.rotateY(Math.PI / 8);
    plinthLower.translate(0, 0.10, 0);
    gantryTiParts.push(plinthLower);

    const plinthUpper = new THREE.CylinderGeometry(0.42, 0.50, 0.18, 16);
    plinthUpper.translate(0, 0.28, 0);
    gantryTiParts.push(plinthUpper);

    // Twin precision vertical linear guide rails (y = 0.35 -> 3.55, world y = -0.63 -> 2.57)
    for (const sz of [-0.18, 0.18]) {
      const rail = new THREE.CylinderGeometry(0.058, 0.058, 3.24, 12);
      rail.translate(0.06, 1.96, sz);
      gantryTiParts.push(rail);
    }

    // Rear structural cryogenic stiffening spine
    const spine = new THREE.BoxGeometry(0.10, 3.18, 0.24);
    spine.translate(0.22, 1.94, 0);
    gantryTiParts.push(spine);

    // 4 machined horizontal tie-plates along the rail column
    for (const ty of [0.85, 1.65, 2.55, 3.48]) {
      const tie = new THREE.BoxGeometry(0.32, 0.075, 0.48);
      tie.translate(0.08, ty, 0);
      gantryTiParts.push(tie);
    }

    const mergedGantryTi = mergeActorParts(gantryTiParts);
    gantryTiParts.forEach((g) => g.dispose());
    const gantryTiMesh = new THREE.Mesh(mergedGantryTi, titaniumMat);
    gantryTiMesh.castShadow = true;
    gantryTiMesh.receiveShadow = true;
    this.probeGantryRoot.add(gantryTiMesh);

    // Merged Static Gantry 24K Gold Hardware (lead screw + thermal-anchor bridge to 100 mK plate + coax umbilical)
    const gantryGoldParts: THREE.BufferGeometry[] = [];
    const baseFlangeRing = new THREE.TorusGeometry(0.54, 0.036, 8, 28);
    baseFlangeRing.rotateX(Math.PI / 2);
    baseFlangeRing.translate(0, 0.21, 0);
    gantryGoldParts.push(baseFlangeRing);

    const leadScrew = new THREE.CylinderGeometry(0.042, 0.042, 3.20, 12);
    leadScrew.translate(-0.02, 1.96, 0);
    gantryGoldParts.push(leadScrew);

    const topCapDrum = new THREE.CylinderGeometry(0.26, 0.28, 0.22, 18);
    topCapDrum.translate(0.06, 3.62, 0);
    gantryGoldParts.push(topCapDrum);

    // Horizontal 100 mK Thermal-Anchor Bridge Strut bolting gantry top directly to 100 mK cold plate rim!
    const anchorStrut = new THREE.BoxGeometry(1.44, 0.075, 0.14);
    anchorStrut.translate(-0.74, 3.46, 0);
    gantryGoldParts.push(anchorStrut);

    const anchorClamp = new THREE.CylinderGeometry(0.11, 0.11, 0.18, 12);
    anchorClamp.translate(-1.44, 3.46, 0);
    gantryGoldParts.push(anchorClamp);

    // Coiled semi-rigid golden RF coaxial umbilical curving gracefully along the gantry side
    const coaxLoop = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.36, -0.30),
      new THREE.Vector3(0.32, 1.08, -0.38),
      new THREE.Vector3(0.38, 2.02, -0.34),
      new THREE.Vector3(0.28, 2.86, -0.28),
      new THREE.Vector3(0.08, 3.52, -0.18),
    ]);
    gantryGoldParts.push(new THREE.TubeGeometry(coaxLoop, 20, 0.032, 8, false));

    const mergedGantryGold = mergeActorParts(gantryGoldParts);
    gantryGoldParts.forEach((g) => g.dispose());
    const gantryGoldMesh = new THREE.Mesh(mergedGantryGold, goldMat);
    gantryGoldMesh.castShadow = true;
    gantryGoldMesh.receiveShadow = true;
    this.probeGantryRoot.add(gantryGoldMesh);

    this.probeCapBeaconMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const capBeaconRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.285, 0.026, 8, 28),
      this.probeCapBeaconMat,
    );
    capBeaconRing.rotation.x = Math.PI / 2;
    capBeaconRing.position.set(0.06, 3.64, 0);
    this.probeGantryRoot.add(capBeaconRing);

    // Motorized Cryo Z-Carriage (local y = 2.66 => world y = 1.68 right beside 15 mK MXC plate!)
    this.probeCarriageGroup.position.set(0.0, 2.66, 0.0);
    this.probeGantryRoot.add(this.probeCarriageGroup);

    const carriageBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.52), darkAnodizedMat);
    carriageBody.position.set(0.02, 0, 0);
    carriageBody.castShadow = true;
    this.probeCarriageGroup.add(carriageBody);

    const carriageCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.20, 0.26, 16),
      goldMat,
    );
    carriageCollar.rotation.z = Math.PI / 2;
    carriageCollar.position.set(-0.20, 0, 0);
    carriageCollar.castShadow = true;
    this.probeCarriageGroup.add(carriageCollar);

    const carriageLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.22, 0.34),
      this.probeCapBeaconMat,
    );
    carriageLed.position.set(-0.17, 0, 0);
    this.probeCarriageGroup.add(carriageLed);

    // Shoulder Yaw Turret
    this.probeShoulderYaw.position.set(-0.30, 0, 0);
    this.probeCarriageGroup.add(this.probeShoulderYaw);

    const shoulderDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.30, 18),
      goldMat,
    );
    shoulderDrum.rotation.x = Math.PI / 2;
    shoulderDrum.castShadow = true;
    this.probeShoulderYaw.add(shoulderDrum);

    for (const fz of [-0.11, 0.0, 0.11]) {
      const fin = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.016, 6, 20), copperCoaxMat);
      fin.position.z = fz;
      this.probeShoulderYaw.add(fin);
    }

    // Articulated Upper Boom (length 1.08 along -X, twin gold spars + RF coax waveguide spine)
    this.probeUpperArmPivot.position.set(0, 0, 0);
    this.probeShoulderYaw.add(this.probeUpperArmPivot);

    const upperBoomGoldParts: THREE.BufferGeometry[] = [];
    for (const sz of [-0.085, 0.085]) {
      const spar = new THREE.BoxGeometry(1.08, 0.068, 0.042);
      spar.translate(-0.54, 0, sz);
      upperBoomGoldParts.push(spar);
    }
    const upperCoaxPipe = new THREE.CylinderGeometry(0.032, 0.032, 1.04, 10);
    upperCoaxPipe.rotateZ(Math.PI / 2);
    upperCoaxPipe.translate(-0.54, 0.068, 0);
    upperBoomGoldParts.push(upperCoaxPipe);

    for (const bx of [-0.28, -0.56, -0.84]) {
      const rib = new THREE.BoxGeometry(0.05, 0.12, 0.21);
      rib.translate(bx, 0.01, 0);
      upperBoomGoldParts.push(rib);
    }
    const mergedUpperBoom = mergeActorParts(upperBoomGoldParts);
    upperBoomGoldParts.forEach((g) => g.dispose());
    const upperBoomMesh = new THREE.Mesh(mergedUpperBoom, goldMat);
    upperBoomMesh.castShadow = true;
    this.probeUpperArmPivot.add(upperBoomMesh);

    // Precision Elbow Cryo-Actuator & Fluted Forearm RF Waveguide (length 0.88 along -X)
    this.probeElbowPivot.position.set(-1.08, 0, 0);
    this.probeUpperArmPivot.add(this.probeElbowPivot);

    const elbowDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.26, 18), titaniumMat);
    elbowDrum.rotation.x = Math.PI / 2;
    elbowDrum.castShadow = true;
    this.probeElbowPivot.add(elbowDrum);

    const elbowRing = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.02, 8, 22), goldMat);
    this.probeElbowPivot.add(elbowRing);

    const forearmGoldParts: THREE.BufferGeometry[] = [];
    const wgBarrel = new THREE.CylinderGeometry(0.056, 0.066, 0.86, 14);
    wgBarrel.rotateZ(Math.PI / 2);
    wgBarrel.translate(-0.44, 0, 0);
    forearmGoldParts.push(wgBarrel);

    // Inline 20 dB cryogenic microwave attenuator barrel + stepped choke flanges
    const attBody = new THREE.CylinderGeometry(0.095, 0.095, 0.24, 12);
    attBody.rotateZ(Math.PI / 2);
    attBody.translate(-0.36, 0, 0);
    forearmGoldParts.push(attBody);

    for (const fx of [-0.20, -0.54, -0.74]) {
      const flange = new THREE.BoxGeometry(0.042, 0.165, 0.165);
      flange.translate(fx, 0, 0);
      forearmGoldParts.push(flange);
    }

    const mergedForearm = mergeActorParts(forearmGoldParts);
    forearmGoldParts.forEach((g) => g.dispose());
    const forearmMesh = new THREE.Mesh(mergedForearm, copperCoaxMat);
    forearmMesh.castShadow = true;
    this.probeElbowPivot.add(forearmMesh);

    // 2-Axis Golden RF Waveguide Gimbal & Conical Microwave Readout Horn
    this.probeGimbalPivot.position.set(-0.88, 0, 0);
    this.probeElbowPivot.add(this.probeGimbalPivot);

    const gimbalYokeParts: THREE.BufferGeometry[] = [];
    const yokeBase = new THREE.CylinderGeometry(0.09, 0.09, 0.10, 14);
    yokeBase.rotateZ(Math.PI / 2);
    yokeBase.translate(0.03, 0, 0);
    gimbalYokeParts.push(yokeBase);

    const outerGimbalRing = new THREE.TorusGeometry(0.19, 0.024, 8, 24);
    outerGimbalRing.rotateY(Math.PI / 2);
    gimbalYokeParts.push(outerGimbalRing);

    const mergedGimbalYoke = mergeActorParts(gimbalYokeParts);
    gimbalYokeParts.forEach((g) => g.dispose());
    const gimbalYokeMesh = new THREE.Mesh(mergedGimbalYoke, goldMat);
    gimbalYokeMesh.castShadow = true;
    this.probeGimbalPivot.add(gimbalYokeMesh);

    // Inner RF Waveguide Readout Horn (aligned along local +Z so lookAt() aims horn dead-on!)
    this.probeGimbalPivot.add(this.probeHornGroup);

    const hornGoldParts: THREE.BufferGeometry[] = [];
    const hornChamber = new THREE.CylinderGeometry(0.088, 0.088, 0.18, 16);
    hornChamber.rotateX(Math.PI / 2);
    hornChamber.translate(0, 0, -0.02);
    hornGoldParts.push(hornChamber);

    // Flared RF microwave feed horn opening toward +Z
    const hornFlare = new THREE.CylinderGeometry(0.135, 0.068, 0.24, 18);
    hornFlare.rotateX(Math.PI / 2);
    hornFlare.translate(0, 0, 0.16);
    hornGoldParts.push(hornFlare);

    const hornLip = new THREE.TorusGeometry(0.135, 0.018, 8, 22);
    hornLip.translate(0, 0, 0.28);
    hornGoldParts.push(hornLip);

    // 3 Micro-Coax SMA launcher pins around the horn collar
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const pin = new THREE.CylinderGeometry(0.016, 0.016, 0.14, 8);
      pin.rotateX(Math.PI / 2);
      pin.translate(Math.cos(ang) * 0.115, Math.sin(ang) * 0.115, 0.05);
      hornGoldParts.push(pin);
    }

    const mergedHorn = mergeActorParts(hornGoldParts);
    hornGoldParts.forEach((g) => g.dispose());
    const hornMesh = new THREE.Mesh(mergedHorn, goldMat);
    hornMesh.castShadow = true;
    this.probeHornGroup.add(hornMesh);

    this.probeLensMat = new THREE.MeshBasicMaterial({ color: '#a78bfa' });
    const hornLens = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 10), this.probeLensMat);
    hornLens.scale.set(1.0, 1.0, 0.55);
    hornLens.position.set(0, 0, 0.26);
    this.probeHornGroup.add(hornLens);

    // Directional Microwave Readout Beam Core + Outer Waveguide Cone (world-space updated per frame)
    this.probeBeamCoreMat = new THREE.MeshBasicMaterial({
      color: '#a78bfa',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.probeBeamCoreMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.048, 1.0, 8, 1, true),
      this.probeBeamCoreMat,
    );
    this.root.add(this.probeBeamCoreMesh);

    this.probeBeamConeMat = new THREE.MeshBasicMaterial({
      color: '#f4c85b',
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.probeBeamConeMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.28, 1.0, 14, 1, true),
      this.probeBeamConeMat,
    );
    this.root.add(this.probeBeamConeMesh);

    // 5 Traveling Directional Microwave Readout Pulse Wavefront Rings (1 InstancedMesh)
    const waveRingGeo = new THREE.TorusGeometry(0.19, 0.028, 8, 24);
    waveRingGeo.rotateX(Math.PI / 2); // Normal along +Y so quaternion from +Y -> beamDir aligns ring perpendicular to beam!
    this.probeWaveRingMat = new THREE.MeshBasicMaterial({
      color: '#fae08c',
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.probeWaveRingsInstanced = new THREE.InstancedMesh(waveRingGeo, this.probeWaveRingMat, 5);
    this.probeWaveRingsInstanced.frustumCulled = false;
    this.root.add(this.probeWaveRingsInstanced);

    // Active X/Z Ancilla Stabilizer Target Lock Reticle on the 15 mK Sapphire Die
    const reticleGeo = new THREE.RingGeometry(0.24, 0.34, 8);
    reticleGeo.rotateX(-Math.PI / 2);
    this.probeTargetReticleMat = new THREE.MeshBasicMaterial({
      color: '#fae08c',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.probeTargetReticle = new THREE.Mesh(reticleGeo, this.probeTargetReticleMat);
    this.probeTargetReticle.position.set(0.62, 0.08, 0.31);
    this.root.add(this.probeTargetReticle);

    // =========================================================================
    // 2. SECONDARY NON-HUMAN ACTOR:
    //    AUTOMATED QEC SYNDROME-CORRECTOR LASER/FLUX STABILIZER RING (y=1.50, r=2.26)
    //    + 3 ORBITING CRYOGENIC FLUX-PULSE EMITTER PODS + 6 QUANTUM BUS SHUTTLES
    // =========================================================================
    const fluxRingGroup = new THREE.Group();
    fluxRingGroup.name = 'qec-flux-stabilizer-ring';
    this.root.add(fluxRingGroup);

    const fluxTrackRadius = 2.26;
    const fluxTrackY = 1.50;

    // Merged Static Gold Ring + 6 Radial Brackets bolting onto 15 mK MXC flange rim (1 Draw Call!)
    const fluxGoldParts: THREE.BufferGeometry[] = [];
    const upperRail = new THREE.TorusGeometry(fluxTrackRadius, 0.036, 10, 56);
    upperRail.rotateX(Math.PI / 2);
    upperRail.translate(0, fluxTrackY + 0.045, 0);
    fluxGoldParts.push(upperRail);

    const lowerRail = new THREE.TorusGeometry(fluxTrackRadius, 0.032, 10, 56);
    lowerRail.rotateX(Math.PI / 2);
    lowerRail.translate(0, fluxTrackY - 0.045, 0);
    fluxGoldParts.push(lowerRail);

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.26;
      const bracket = new THREE.BoxGeometry(0.38, 0.065, 0.11);
      bracket.rotateY(-ang);
      bracket.translate(Math.cos(ang) * 2.09, fluxTrackY + 0.075, Math.sin(ang) * 2.09);
      fluxGoldParts.push(bracket);
    }

    const mergedFluxGold = mergeActorParts(fluxGoldParts);
    fluxGoldParts.forEach((g) => g.dispose());
    const fluxGoldMesh = new THREE.Mesh(mergedFluxGold, goldMat);
    fluxGoldMesh.castShadow = true;
    fluxRingGroup.add(fluxGoldMesh);

    // Merged Static Titanium Josephson Flux-Coil Chevrons around the Stabilizer Ring (1 Draw Call!)
    const fluxTiParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const clamp = new THREE.BoxGeometry(0.11, 0.14, 0.085);
      clamp.rotateY(-ang);
      clamp.translate(Math.cos(ang) * fluxTrackRadius, fluxTrackY, Math.sin(ang) * fluxTrackRadius);
      fluxTiParts.push(clamp);
    }
    const mergedFluxTi = mergeActorParts(fluxTiParts);
    fluxTiParts.forEach((g) => g.dispose());
    fluxRingGroup.add(new THREE.Mesh(mergedFluxTi, titaniumMat));

    // Shared Emitter Pod Geometries
    const podChassisParts: THREE.BufferGeometry[] = [];
    const bogie = new THREE.BoxGeometry(0.24, 0.18, 0.34);
    podChassisParts.push(bogie);
    const finL = new THREE.BoxGeometry(0.12, 0.045, 0.26);
    finL.translate(0.13, 0.02, 0);
    podChassisParts.push(finL);
    const finR = new THREE.BoxGeometry(0.12, 0.045, 0.26);
    finR.translate(-0.13, 0.02, 0);
    podChassisParts.push(finR);
    const podChassisGeo = mergeActorParts(podChassisParts);
    podChassisParts.forEach((g) => g.dispose());

    const podBarrelParts: THREE.BufferGeometry[] = [];
    const barrelBody = new THREE.CylinderGeometry(0.068, 0.082, 0.24, 12);
    barrelBody.rotateX(Math.PI / 2);
    barrelBody.translate(0, 0, 0.08);
    podBarrelParts.push(barrelBody);
    const barrelCollar = new THREE.TorusGeometry(0.082, 0.016, 6, 16);
    barrelCollar.translate(0, 0, 0.16);
    podBarrelParts.push(barrelCollar);
    const podBarrelGeo = mergeActorParts(podBarrelParts);
    podBarrelParts.forEach((g) => g.dispose());

    const podLensGeo = new THREE.SphereGeometry(0.068, 10, 8);
    const fluxCoreGeo = new THREE.CylinderGeometry(0.032, 0.042, 1.0, 8, 1, true);
    const fluxHaloGeo = new THREE.CylinderGeometry(0.088, 0.140, 1.0, 10, 1, true);

    // 3 Orbiting Cryogenic Flux-Pulse Emitter Pods
    for (let i = 0; i < 3; i++) {
      const carriageGroup = new THREE.Group();
      carriageGroup.name = `flux-emitter-pod-${i}`;
      fluxRingGroup.add(carriageGroup);

      const podMesh = new THREE.Mesh(podChassisGeo, darkAnodizedMat);
      podMesh.castShadow = true;
      carriageGroup.add(podMesh);

      const statusLedMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#38bdf8' : '#fbbf24',
      });
      const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.036, 0.22), statusLedMat);
      ledStrip.position.y = 0.085;
      carriageGroup.add(ledStrip);

      const barrelGroup = new THREE.Group();
      barrelGroup.position.set(0, -0.14, 0);
      carriageGroup.add(barrelGroup);

      const barrelMesh = new THREE.Mesh(podBarrelGeo, goldMat);
      barrelGroup.add(barrelMesh);

      const lensMesh = new THREE.Mesh(podLensGeo, statusLedMat);
      lensMesh.position.set(0, 0, 0.20);
      barrelGroup.add(lensMesh);

      const beamCoreMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#38bdf8' : '#fbbf24',
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
      });
      const beamCoreMesh = new THREE.Mesh(fluxCoreGeo, beamCoreMat);
      this.root.add(beamCoreMesh);

      const beamHaloMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#0ea5e9' : '#f59e0b',
        transparent: true,
        opacity: 0.30,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const beamHaloMesh = new THREE.Mesh(fluxHaloGeo, beamHaloMat);
      this.root.add(beamHaloMesh);

      const def = DEFAULT_FAULT_TARGETS[i % DEFAULT_FAULT_TARGETS.length];
      this.fluxPods.push({
        carriageGroup,
        barrelGroup,
        lensTipLocal: new THREE.Vector3(0, 0, 0.22),
        beamCoreMesh,
        beamCoreMat,
        beamHaloMesh,
        beamHaloMat,
        statusLedMat,
        baseAngle: (i / 3) * Math.PI * 2 + 0.35,
        targetPos: new THREE.Vector3(def.x, 0.10, def.z),
        smoothTarget: new THREE.Vector3(def.x, 0.10, def.z),
      });
    }

    // 12 Traveling Flux Healing Photon Beads (4 per emitter pod in 1 InstancedMesh)
    this.fluxPhotonMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    this.fluxPhotonInstanced = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.088, 0),
      this.fluxPhotonMat,
      12,
    );
    this.fluxPhotonInstanced.frustumCulled = false;
    for (let i = 0; i < 12; i++) {
      this.tmpColor.setHex(i % 2 === 0 ? 0x38bdf8 : 0xfbbf24);
      this.fluxPhotonInstanced.setColorAt(i, this.tmpColor);
    }
    if (this.fluxPhotonInstanced.instanceColor) {
      this.fluxPhotonInstanced.instanceColor.needsUpdate = true;
    }
    this.root.add(this.fluxPhotonInstanced);

    // Red Pauli X/Z Fault Core Halos + Cyan/Gold Healing Shockwave Rings over Targeted Error Qubits
    const faultCoreGeo = new THREE.TorusGeometry(0.24, 0.048, 8, 22);
    faultCoreGeo.rotateX(Math.PI / 2);
    this.faultCoreMat = new THREE.MeshBasicMaterial({
      color: '#f43f5e',
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });
    this.faultCoreInstanced = new THREE.InstancedMesh(faultCoreGeo, this.faultCoreMat, 3);
    this.faultCoreInstanced.frustumCulled = false;
    this.root.add(this.faultCoreInstanced);

    const healRingGeo = new THREE.TorusGeometry(0.36, 0.032, 8, 24);
    healRingGeo.rotateX(Math.PI / 2);
    this.faultHealRingMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.faultHealRingInstanced = new THREE.InstancedMesh(healRingGeo, this.faultHealRingMat, 3);
    this.faultHealRingInstanced.frustumCulled = false;
    this.root.add(this.faultHealRingInstanced);

    // =========================================================================
    // 2B. TRAVELING QUANTUM BUS SHUTTLES (Outer PCB Perimeter Cryo-Bus Rail)
    // =========================================================================
    const busRailGeo = new THREE.TorusGeometry(3.04, 0.030, 8, 60);
    busRailGeo.rotateX(Math.PI / 2);
    const busRailMesh = new THREE.Mesh(busRailGeo, titaniumMat);
    busRailMesh.position.y = -0.18;
    busRailMesh.name = 'quantum-bus-perimeter-rail';
    this.root.add(busRailMesh);

    const shuttleGeo = createQuantumBusShuttleGeometry();
    this.busShuttleInstanced = new THREE.InstancedMesh(shuttleGeo, goldMat, 6);
    this.busShuttleInstanced.castShadow = true;
    this.busShuttleInstanced.frustumCulled = false;
    this.busShuttleInstanced.name = 'quantum-bus-shuttles';
    this.root.add(this.busShuttleInstanced);

    this.busCoreMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    this.busCoreInstanced = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.072, 10, 8),
      this.busCoreMat,
      6,
    );
    this.busCoreInstanced.frustumCulled = false;
    this.root.add(this.busCoreInstanced);

    // =========================================================================
    // 3. ILLUMINATED 15 mK CRYO-PULSE TELEMETRY CONSOLE HARDWARE
    //    Positioned cleanly to the right-rear of the Probe Gantry with zero overlap!
    // =========================================================================
    const consoleRoot = new THREE.Group();
    consoleRoot.name = 'cryo-pulse-telemetry-console';
    consoleRoot.position.set(4.66, -0.98, -1.36);
    consoleRoot.rotation.y = -0.34;
    this.root.add(consoleRoot);

    const consoleShadow = new THREE.Mesh(
      new THREE.CircleGeometry(1.15, 24),
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    consoleShadow.rotation.x = -Math.PI / 2;
    consoleShadow.position.y = 0.015;
    consoleRoot.add(consoleShadow);

    const deskBase = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 0.92), darkAnodizedMat);
    deskBase.position.y = 0.07;
    deskBase.castShadow = true;
    deskBase.receiveShadow = true;
    consoleRoot.add(deskBase);

    this.consoleFloorGlowMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const floorStrip = new THREE.Mesh(
      new THREE.BoxGeometry(1.60, 0.036, 0.96),
      this.consoleFloorGlowMat,
    );
    floorStrip.position.y = 0.025;
    consoleRoot.add(floorStrip);

    const deskBody = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.12, 0.74), darkAnodizedMat);
    deskBody.position.y = 0.68;
    deskBody.castShadow = true;
    deskBody.receiveShadow = true;
    consoleRoot.add(deskBody);

    for (const sx of [-0.70, 0.70]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.18, 0.78), goldMat);
      rail.position.set(sx, 0.70, 0);
      consoleRoot.add(rail);
    }

    const deskDeck = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.11, 0.94), darkAnodizedMat);
    deskDeck.position.set(0, 1.28, 0.08);
    deskDeck.rotation.x = 0.16;
    deskDeck.castShadow = true;
    consoleRoot.add(deskDeck);

    const ledColors = ['#f4d382', '#38bdf8', '#8b7cf6', '#f59e0b', '#10b981'];
    for (let i = 0; i < 5; i++) {
      const ledMat = new THREE.MeshBasicMaterial({ color: ledColors[i] });
      this.consoleStageLedMats.push(ledMat);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.14), ledMat);
      led.position.set(-0.46 + i * 0.23, 1.36, 0.24);
      led.rotation.x = 0.16;
      consoleRoot.add(led);
    }

    for (const sx of [-0.46, 0.46]) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.042, 0.48, 10), goldMat);
      stand.position.set(sx, 1.48, -0.22);
      stand.rotation.x = -0.18;
      consoleRoot.add(stand);
    }

    for (let p = 0; p < 4; p++) {
      this.consolePhaseTextures.push(createConsoleScreenTexture(p, registry));
    }

    const screenBezel = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.92, 0.07), darkAnodizedMat);
    screenBezel.position.set(0, 1.98, -0.24);
    screenBezel.rotation.x = -0.14;
    screenBezel.castShadow = true;
    consoleRoot.add(screenBezel);

    const screenFrameGold = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.96, 0.04), goldMat);
    screenFrameGold.position.set(0, 1.98, -0.255);
    screenFrameGold.rotation.x = -0.14;
    consoleRoot.add(screenFrameGold);

    this.consoleScreenMat = new THREE.MeshStandardMaterial({
      map: this.consolePhaseTextures[0],
      emissiveMap: this.consolePhaseTextures[0],
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.92,
      roughness: 0.22,
      metalness: 0.08,
    });
    const screenPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.80), this.consoleScreenMat);
    screenPlane.position.set(0, 1.98, -0.20);
    screenPlane.rotation.x = -0.14;
    consoleRoot.add(screenPlane);

    this.consoleLockHaloMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.consoleLockHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.88, 0.024, 10, 36),
      this.consoleLockHaloMat,
    );
    this.consoleLockHalo.rotation.x = Math.PI / 2;
    this.consoleLockHalo.position.set(0, 2.60, -0.22);
    consoleRoot.add(this.consoleLockHalo);

    // Braided Golden Cryogenic RF Umbilical linking Console Base -> Probe Gantry -> QPU Pedestal
    const umbilicalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(4.15, -0.92, -0.92),
      new THREE.Vector3(3.85, -0.92, -0.35),
      new THREE.Vector3(3.32, -0.92, 0.04),
      new THREE.Vector3(2.68, -0.52, 0.06),
    ]);
    const umbilicalMesh = new THREE.Mesh(
      new THREE.TubeGeometry(umbilicalCurve, 22, 0.052, 8, false),
      goldMat,
    );
    this.root.add(umbilicalMesh);

    // =========================================================================
    // 4. CRYOGENIC PHOTONIC READOUT COLLIMATOR TOWER (Left Balance)
    // =========================================================================
    const turretRoot = new THREE.Group();
    turretRoot.name = 'optical-laser-readout-turret';
    turretRoot.position.set(-4.22, -0.98, 1.44);
    turretRoot.lookAt(0, -0.98, 0);
    this.root.add(turretRoot);

    const turretShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.76, 24),
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    turretShadow.rotation.x = -Math.PI / 2;
    turretShadow.position.y = 0.015;
    turretRoot.add(turretShadow);

    const turretBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.56, 0.24, 18),
      darkAnodizedMat,
    );
    turretBase.position.y = 0.12;
    turretBase.castShadow = true;
    turretRoot.add(turretBase);

    const turretPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.24, 1.98, 16),
      darkAnodizedMat,
    );
    turretPillar.position.y = 1.18;
    turretPillar.castShadow = true;
    turretRoot.add(turretPillar);

    for (const fy of [0.75, 1.32, 1.88]) {
      const turretGoldRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 8, 22), goldMat);
      turretGoldRing.rotation.x = Math.PI / 2;
      turretGoldRing.position.y = fy;
      turretRoot.add(turretGoldRing);
    }

    const emitterHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.24, 0.52, 16),
      darkAnodizedMat,
    );
    emitterHead.rotation.x = Math.PI / 2 + 0.24;
    emitterHead.position.set(0, 2.24, 0.12);
    emitterHead.castShadow = true;
    turretRoot.add(emitterHead);

    const emitterLens = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 10),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
    );
    emitterLens.position.set(0, 2.18, 0.36);
    turretRoot.add(emitterLens);

    const beamDir = new THREE.Vector3().subVectors(this.laserTarget, this.laserOrigin);
    const beamLen = beamDir.length();
    const beamMid = new THREE.Vector3()
      .addVectors(this.laserOrigin, this.laserTarget)
      .multiplyScalar(0.5);
    const beamQuat = new THREE.Quaternion().setFromUnitVectors(
      this.upAxis,
      beamDir.clone().normalize(),
    );

    this.laserCoreMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const laserCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.030, 0.030, beamLen, 8, 1, true),
      this.laserCoreMat,
    );
    laserCore.position.copy(beamMid);
    laserCore.quaternion.copy(beamQuat);
    this.root.add(laserCore);

    this.laserHaloMat = new THREE.MeshBasicMaterial({
      color: '#0ea5e9',
      transparent: true,
      opacity: 0.30,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const laserHalo = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.135, beamLen, 10, 1, true),
      this.laserHaloMat,
    );
    laserHalo.position.copy(beamMid);
    laserHalo.quaternion.copy(beamQuat);
    this.root.add(laserHalo);

    const photonCount = 6;
    const photonGeo = new THREE.SphereGeometry(0.095, 10, 8);
    const photonMat = new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    this.laserPhotonInstanced = new THREE.InstancedMesh(photonGeo, photonMat, photonCount);
    this.laserPhotonInstanced.frustumCulled = false;
    for (let i = 0; i < photonCount; i++) {
      this.laserPhotonMeta.push({ phase: i / photonCount });
    }
    this.root.add(this.laserPhotonInstanced);

    // =========================================================================
    // 5. ANIMATED MICROWAVE QUBIT CONTROL PULSES (6 Rings + 18 Coax RF Packets)
    // =========================================================================
    const ringCount = 6;
    const baseRingGeo = new THREE.TorusGeometry(1.0, 0.044, 12, 56);
    baseRingGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < ringCount; i++) {
      const isViolet = i % 2 === 1;
      const mat = new THREE.MeshBasicMaterial({
        color: isViolet ? '#a855f7' : '#38bdf8',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(baseRingGeo, mat);
      mesh.position.y = 3.0;
      this.root.add(mesh);
      this.microwaveRings.push({ mesh, mat, phase: i / ringCount });
    }

    const coaxPacketCount = 18;
    const packetGeo = new THREE.SphereGeometry(0.11, 10, 8);
    const packetMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    this.coaxPacketInstanced = new THREE.InstancedMesh(packetGeo, packetMat, coaxPacketCount);
    this.coaxPacketInstanced.frustumCulled = false;
    for (let i = 0; i < coaxPacketCount; i++) {
      const bundleIdx = i % 6;
      const slotInBundle = Math.floor(i / 6);
      const bundleAngle = (bundleIdx / 6) * Math.PI * 2 + 0.52;
      const colorHex = i % 2 === 0 ? 0x38bdf8 : 0xc084fc;
      this.coaxPackets.push({
        bundleAngle,
        phaseOffset: (slotInBundle + bundleIdx * 0.17) / 3,
        colorHex,
      });
      this.tmpColor.setHex(colorHex);
      this.coaxPacketInstanced.setColorAt(i, this.tmpColor);
    }
    if (this.coaxPacketInstanced.instanceColor) {
      this.coaxPacketInstanced.instanceColor.needsUpdate = true;
    }
    this.root.add(this.coaxPacketInstanced);

    // =========================================================================
    // 6. TRANSLUCENT GOLDEN / EMERALD MWPM SYNDROME CORRECTION ARCS
    // =========================================================================
    const arcPairs: readonly (readonly [number, number, number, number, number, number])[] = [
      [-1.08, -0.92, 0.95, -0.78, 0.92, 0x10b981],
      [-0.86, 0.96, 1.04, 0.84, 1.06, 0xfbbf24],
      [-1.14, 0.12, 0.18, 1.12, 0.88, 0x34d399],
      [0.24, -1.10, 1.12, 0.28, 0.96, 0xf59e0b],
      [-0.64, -0.58, 0.72, 0.62, 1.24, 0x10b981],
      [0.68, -0.52, -0.62, 0.66, 1.16, 0xfbbf24],
    ];

    for (const [x0, z0, x1, z1, peakY, hex] of arcPairs) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x0, 0.12, z0),
        new THREE.Vector3((x0 + x1) * 0.5, peakY, (z0 + z1) * 0.5),
        new THREE.Vector3(x1, 0.12, z1),
      ]);
      const mat = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const arcMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 22, 0.034, 8, false), mat);
      this.root.add(arcMesh);
      this.syndromeArcMats.push(mat);
    }

    // =========================================================================
    // 7. CRYO-SHIELD THERMAL HALO & EMERALD LOGICAL LOCK CROWN
    // =========================================================================
    const frostRingGeo = new THREE.TorusGeometry(1.0, 0.034, 10, 52);
    frostRingGeo.rotateX(Math.PI / 2);
    for (const st of CRYO_STAGE_SPECS) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.54,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(frostRingGeo, mat);
      const r = st.radius + 0.18;
      mesh.scale.set(r, 1, r);
      mesh.position.y = st.elevationY;
      this.root.add(mesh);
      this.cryoHaloRings.push({ mesh, mat, baseY: st.elevationY, baseR: r });
    }

    this.cryoVeilMat = new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.07,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cryoVeilMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(3.48, 2.34, 4.15, 36, 1, true),
      this.cryoVeilMat,
    );
    cryoVeilMesh.position.y = 3.55;
    this.root.add(cryoVeilMesh);

    const moteCount = 24;
    const moteGeo = new THREE.OctahedronGeometry(0.054, 0);
    const moteMat = new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.cryoMoteInstanced = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    this.cryoMoteInstanced.frustumCulled = false;
    for (let i = 0; i < moteCount; i++) {
      this.cryoMotes.push({
        angle: (i / moteCount) * Math.PI * 2,
        radiusBias: ((i % 3) - 1) * 0.18,
        phaseOffset: (i * 0.37) % 1.0,
        speed: 0.14 + (i % 4) * 0.03,
      });
    }
    this.root.add(this.cryoMoteInstanced);

    // Emerald Logical Qubit Lock Crown
    this.lockCrownOuter = new THREE.Group();
    this.lockCrownOuter.position.set(0, 5.76, 0);
    this.root.add(this.lockCrownOuter);

    this.lockCrownMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.lockCrownSoftMat = new THREE.MeshBasicMaterial({
      color: '#6ee7b7',
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const crownMainRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.74, 0.048, 10, 56),
      this.lockCrownMat,
    );
    crownMainRing.rotation.x = Math.PI / 2;
    this.lockCrownOuter.add(crownMainRing);

    const tickGeo = new THREE.BoxGeometry(0.26, 0.045, 0.075);
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const tick = new THREE.Mesh(tickGeo, this.lockCrownSoftMat);
      tick.position.set(Math.cos(ang) * 2.98, 0, Math.sin(ang) * 2.98);
      tick.rotation.y = -ang;
      this.lockCrownOuter.add(tick);
    }

    this.lockCrownInner = new THREE.Mesh(
      new THREE.TorusGeometry(2.26, 0.028, 8, 48),
      this.lockCrownSoftMat,
    );
    this.lockCrownInner.rotation.x = Math.PI / 2;
    this.lockCrownInner.position.set(0, 5.66, 0);
    this.root.add(this.lockCrownInner);

    this.lockBaseMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.lockBaseRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.04, 0.045, 10, 56),
      this.lockBaseMat,
    );
    this.lockBaseRing.rotation.x = Math.PI / 2;
    this.lockBaseRing.position.set(0, 0.34, 0);
    this.root.add(this.lockBaseRing);
  }

  /**
   * Synchronizes real active X/Z ancilla stabilizer & Pauli X/Z error coordinates
   * from the surface-code lattice whenever discrete state changes (zero per-frame calls).
   */
  public syncLatticeTargets(
    stabilizers: readonly LatticeStabilizerTarget[],
    faults: readonly LatticeFaultTarget[],
  ): void {
    this.stabilizerTargets =
      stabilizers.length > 0 ? [...stabilizers] : [...DEFAULT_ANCILLA_TARGETS];
    this.faultTargets = faults.length > 0 ? [...faults] : [...DEFAULT_FAULT_TARGETS];
  }

  private alignBeamBetween(
    mesh: THREE.Mesh,
    start: THREE.Vector3,
    end: THREE.Vector3,
    radiusScale: number,
  ): void {
    this.tmpDir.subVectors(end, start);
    const len = Math.max(0.05, this.tmpDir.length());
    this.tmpMid.addVectors(start, end).multiplyScalar(0.5);
    this.tmpDir.divideScalar(len);
    this.tmpQuat.setFromUnitVectors(this.upAxis, this.tmpDir);
    mesh.position.copy(this.tmpMid);
    mesh.quaternion.copy(this.tmpQuat);
    mesh.scale.set(radiusScale, len, radiusScale);
  }

  public update(
    dt: number,
    simTime: number,
    choreo: QuantumChoreographyFrame,
    lightingMode: CryoLightingMode,
  ): void {
    if (this.disposed) return;

    const clampedDt = Math.min(0.05, Math.max(0, dt));
    const blendSpeed = 5.5;
    this.smCryo = dampValue(this.smCryo, choreo.cryoFrostIntensity, blendSpeed, clampedDt);
    this.smPulse = dampValue(this.smPulse, choreo.microwavePulseIntensity, blendSpeed, clampedDt);
    this.smProbe = dampValue(this.smProbe, choreo.probeReadoutIntensity, blendSpeed, clampedDt);
    this.smFlux = dampValue(this.smFlux, choreo.fluxBeamIntensity, blendSpeed, clampedDt);
    this.smBusSpeed = dampValue(this.smBusSpeed, choreo.busShuttleSpeed, blendSpeed, clampedDt);
    this.smLaser = dampValue(this.smLaser, choreo.laserReadoutIntensity, blendSpeed, clampedDt);
    this.smArc = dampValue(this.smArc, choreo.syndromeArcIntensity, blendSpeed, clampedDt);
    this.smAnomaly = dampValue(this.smAnomaly, choreo.anomalyFlashIntensity, blendSpeed, clampedDt);
    this.smLock = dampValue(this.smLock, choreo.logicalLockIntensity, blendSpeed, clampedDt);

    // 1. Update Console Screen & Phase Accents only on discrete phase change
    if (this.currentConsolePhase !== choreo.phaseIndex) {
      this.currentConsolePhase = choreo.phaseIndex;
      const nextTex = this.consolePhaseTextures[choreo.phaseIndex] ?? this.consolePhaseTextures[0];
      this.consoleScreenMat.map = nextTex;
      this.consoleScreenMat.emissiveMap = nextTex;
      this.consoleScreenMat.needsUpdate = true;

      const accentHex =
        choreo.phaseIndex === 0
          ? '#38bdf8'
          : choreo.phaseIndex === 1
            ? '#a78bfa'
            : choreo.phaseIndex === 2
              ? '#f59e0b'
              : '#10b981';
      this.consoleFloorGlowMat.color.set(accentHex);
      this.probeCapBeaconMat.color.set(accentHex);
      this.probeLensMat.color.set(accentHex);
      this.probeBeamCoreMat.color.set(accentHex);
      this.probeTargetReticleMat.color.set(
        choreo.phaseIndex === 1 ? '#f4d382' : accentHex,
      );
      this.busCoreMat.color.set(choreo.phaseIndex === 3 ? '#10b981' : '#38bdf8');
    }

    // =========================================================================
    // 2. PRIMARY NON-HUMAN ACTOR:
    //    Articulated Cryo Microwave-Coax Readout Probe Arm & Golden RF Gimbal
    // =========================================================================
    const stabCount = this.stabilizerTargets.length;
    const scanRate = choreo.probeMode === 'syndrome-sweep' ? 0.55 : 0.36;
    const activeStabIdx = Math.floor(simTime * scanRate) % Math.max(1, stabCount);
    const activeStab = this.stabilizerTargets[activeStabIdx] ?? DEFAULT_ANCILLA_TARGETS[0];
    this.probeGoalPos.set(activeStab.x, 0.08, activeStab.z);
    this.probeTargetPos.x = dampValue(this.probeTargetPos.x, this.probeGoalPos.x, 4.5, clampedDt);
    this.probeTargetPos.y = 0.08;
    this.probeTargetPos.z = dampValue(this.probeTargetPos.z, this.probeGoalPos.z, 4.5, clampedDt);

    // Phase-authentic cryogenic probe arm elevation & posture
    let targetCarriageY = 2.66;
    let targetUpperPitch = 0.52;
    let targetElbowPitch = -0.34;
    if (choreo.probeMode === 'thermal-calibrate') {
      targetCarriageY = 2.74 + Math.sin(simTime * 1.1) * 0.06;
      targetUpperPitch = 0.44 + Math.sin(simTime * 0.9) * 0.03;
      targetElbowPitch = -0.26;
    } else if (choreo.probeMode === 'ancilla-readout') {
      targetCarriageY = 2.58 + Math.sin(simTime * 1.8) * 0.05;
      targetUpperPitch = 0.58 + Math.sin(simTime * 1.4) * 0.04;
      targetElbowPitch = -0.38;
    } else if (choreo.probeMode === 'syndrome-sweep') {
      targetCarriageY = 2.52 + Math.sin(simTime * 2.4) * 0.07;
      targetUpperPitch = 0.62 + Math.sin(simTime * 1.9) * 0.04;
      targetElbowPitch = -0.40;
    } else {
      // 'harmonic-verify'
      targetCarriageY = 2.68 + Math.sin(simTime * 1.3) * 0.04;
      targetUpperPitch = 0.48;
      targetElbowPitch = -0.30;
    }

    // Subtle lateral shoulder tracking toward the target ancilla stabilizer Z coordinate
    const targetShoulderYaw = Math.max(-0.22, Math.min(0.22, -this.probeTargetPos.z * 0.14));
    this.probeCarriageGroup.position.y = dampValue(
      this.probeCarriageGroup.position.y,
      targetCarriageY,
      4.8,
      clampedDt,
    );
    this.probeShoulderYaw.rotation.y = dampValue(
      this.probeShoulderYaw.rotation.y,
      targetShoulderYaw,
      4.8,
      clampedDt,
    );
    this.probeUpperArmPivot.rotation.z = dampValue(
      this.probeUpperArmPivot.rotation.z,
      targetUpperPitch,
      4.8,
      clampedDt,
    );
    this.probeElbowPivot.rotation.z = dampValue(
      this.probeElbowPivot.rotation.z,
      targetElbowPitch,
      4.8,
      clampedDt,
    );

    // Update world matrices once & aim Golden RF Waveguide Horn directly at active X/Z ancilla stabilizer!
    this.probeGantryRoot.updateMatrixWorld(true);
    this.probeHornGroup.lookAt(this.probeTargetPos);
    this.probeHornGroup.updateMatrixWorld(true);

    // World position of the sapphire horn nozzle tip
    this.tmpPos.copy(this.probeHornTipLocal).applyMatrix4(this.probeHornGroup.matrixWorld);

    // Align directional microwave readout beam & tapered RF cone directly onto target ancilla!
    const probePulse = 0.78 + 0.22 * Math.sin(simTime * 8.5);
    this.alignBeamBetween(this.probeBeamCoreMesh, this.tmpPos, this.probeTargetPos, 0.8 + this.smProbe * 0.5);
    this.alignBeamBetween(this.probeBeamConeMesh, this.tmpPos, this.probeTargetPos, 0.85 + this.smProbe * 0.45);
    this.probeBeamCoreMat.opacity = (0.28 + this.smProbe * 0.64) * probePulse;
    this.probeBeamConeMat.opacity = (0.08 + this.smProbe * 0.24) * probePulse;

    // Propagate 5 directional microwave wavefront rings from horn nozzle -> active X/Z ancilla
    this.tmpDir.subVectors(this.probeTargetPos, this.tmpPos).normalize();
    this.tmpQuat.setFromUnitVectors(this.upAxis, this.tmpDir);
    for (let i = 0; i < 5; i++) {
      const u = (i / 5 + simTime * (0.52 + this.smProbe * 0.68)) % 1.0;
      this.tmpPos2.lerpVectors(this.tmpPos, this.probeTargetPos, u);
      const ringScale = (0.48 + u * 1.15) * (0.65 + this.smProbe * 0.45);
      this.tmpScale.set(ringScale, ringScale, ringScale);
      this.tmpMat4.compose(this.tmpPos2, this.tmpQuat, this.tmpScale);
      this.probeWaveRingsInstanced.setMatrixAt(i, this.tmpMat4);
    }
    this.probeWaveRingsInstanced.instanceMatrix.needsUpdate = true;
    this.probeWaveRingMat.opacity = (0.24 + this.smProbe * 0.68) * probePulse;

    // Ancilla target lock reticle spinning cleanly on the sapphire surface
    this.probeTargetReticle.position.set(this.probeTargetPos.x, 0.08, this.probeTargetPos.z);
    this.probeTargetReticle.rotation.z = simTime * 1.4;
    const retScale = 0.90 + 0.18 * Math.sin(simTime * 5.2);
    this.probeTargetReticle.scale.set(retScale, retScale, 1);
    this.probeTargetReticleMat.opacity = 0.34 + this.smProbe * 0.60;

    // =========================================================================
    // 3. SECONDARY NON-HUMAN ACTOR:
    //    Automated QEC Flux Stabilizer Ring (3 Orbiting Emitter Pods) + Fault Healing
    // =========================================================================
    const podOrbitSpeed =
      choreo.emitterMode === 'fault-heal-fire'
        ? 0.56
        : choreo.emitterMode === 'rf-lock-track'
          ? 0.44
          : 0.28;
    this.fluxOrbitAccum += clampedDt * podOrbitSpeed;

    const faultCount = this.faultTargets.length;
    const fluxTrackRadius = 2.26;
    const fluxTrackY = 1.50;
    const isHealingPhase = choreo.phaseIndex === 2 || choreo.phaseIndex === 1;
    const isLockedPhase = choreo.phaseIndex === 3;

    let photonInstanceIdx = 0;
    for (let i = 0; i < this.fluxPods.length; i++) {
      const pod = this.fluxPods[i];
      const ang = pod.baseAngle + this.fluxOrbitAccum;
      pod.carriageGroup.position.set(
        Math.cos(ang) * fluxTrackRadius,
        fluxTrackY,
        Math.sin(ang) * fluxTrackRadius,
      );
      pod.carriageGroup.rotation.y = -ang;

      // Assign each orbiting pod to a live Pauli X/Z error qubit on the 15 mK surface code
      const faultMeta = this.faultTargets[i % Math.max(1, faultCount)] ?? DEFAULT_FAULT_TARGETS[i];
      pod.targetPos.set(faultMeta.x, 0.10, faultMeta.z);
      pod.smoothTarget.x = dampValue(pod.smoothTarget.x, pod.targetPos.x, 6.0, clampedDt);
      pod.smoothTarget.y = 0.10;
      pod.smoothTarget.z = dampValue(pod.smoothTarget.z, pod.targetPos.z, 6.0, clampedDt);

      pod.carriageGroup.updateMatrixWorld(true);
      pod.barrelGroup.lookAt(pod.smoothTarget);
      pod.barrelGroup.updateMatrixWorld(true);

      // Compute emitter lens world position
      this.tmpPos.copy(pod.lensTipLocal).applyMatrix4(pod.barrelGroup.matrixWorld);

      // Crisp cyan/gold correction beams firing straight onto red Pauli X/Z faults!
      const beamFlicker = 0.80 + 0.20 * Math.sin(simTime * 11.0 + i * 2.1);
      const podColorHex = isLockedPhase
        ? '#10b981'
        : i % 2 === 0
          ? '#38bdf8'
          : '#fbbf24';
      pod.beamCoreMat.color.set(podColorHex);
      pod.beamHaloMat.color.set(isLockedPhase ? '#34d399' : i % 2 === 0 ? '#0ea5e9' : '#f59e0b');
      pod.statusLedMat.color.set(podColorHex);

      this.alignBeamBetween(
        pod.beamCoreMesh,
        this.tmpPos,
        pod.smoothTarget,
        0.72 + this.smFlux * 0.58,
      );
      this.alignBeamBetween(
        pod.beamHaloMesh,
        this.tmpPos,
        pod.smoothTarget,
        0.78 + this.smFlux * 0.55,
      );
      pod.beamCoreMat.opacity = (0.28 + this.smFlux * 0.68) * beamFlicker;
      pod.beamHaloMat.opacity = (0.10 + this.smFlux * 0.32) * beamFlicker;

      // 4 Traveling Flux Healing Photon Beads racing down each pod's beam -> fault qubit
      this.tmpQuat.identity();
      for (let k = 0; k < 4; k++) {
        const u = (k / 4 + simTime * (0.62 + this.smFlux * 0.78) + i * 0.21) % 1.0;
        this.tmpPos2.lerpVectors(this.tmpPos, pod.smoothTarget, u);
        const ps = (0.48 + this.smFlux * 0.78) * Math.sin(u * Math.PI);
        this.tmpScale.set(ps, ps, ps);
        this.tmpMat4.compose(this.tmpPos2, this.tmpQuat, this.tmpScale);
        this.fluxPhotonInstanced.setMatrixAt(photonInstanceIdx++, this.tmpMat4);
      }

      // Red Pauli X/Z Fault Core Ring + Cyan/Gold Healing Shockwave Ring at impact point!
      const faultBeat = 0.5 + 0.5 * Math.sin(simTime * 7.2 + i * 1.6);
      const faultStrength = isLockedPhase ? 0.0 : isHealingPhase ? 0.85 + 0.35 * faultBeat : 0.55 + 0.25 * faultBeat;
      const coreScale = faultStrength * (0.35 + this.smAnomaly * 0.85);
      this.tmpPos2.set(pod.smoothTarget.x, 0.16 + 0.04 * faultBeat, pod.smoothTarget.z);
      this.tmpScale.set(coreScale, coreScale, coreScale);
      this.tmpMat4.compose(this.tmpPos2, this.tmpQuat, this.tmpScale);
      this.faultCoreInstanced.setMatrixAt(i, this.tmpMat4);

      const healWave = (simTime * 1.35 + i * 0.33) % 1.0;
      const healScale = (0.45 + healWave * 1.15) * (0.38 + this.smFlux * 0.68);
      this.tmpPos2.set(pod.smoothTarget.x, 0.12 + healWave * 0.14, pod.smoothTarget.z);
      this.tmpScale.set(healScale, healScale, healScale);
      this.tmpMat4.compose(this.tmpPos2, this.tmpQuat, this.tmpScale);
      this.faultHealRingInstanced.setMatrixAt(i, this.tmpMat4);
    }
    this.fluxPhotonInstanced.instanceMatrix.needsUpdate = true;
    this.faultCoreInstanced.instanceMatrix.needsUpdate = true;
    this.faultHealRingInstanced.instanceMatrix.needsUpdate = true;
    this.faultHealRingMat.color.set(isLockedPhase ? '#10b981' : '#38bdf8');
    this.faultHealRingMat.opacity = 0.25 + this.smFlux * 0.62;
    this.faultCoreMat.opacity = isLockedPhase ? 0.0 : 0.45 + this.smAnomaly * 0.50;

    // =========================================================================
    // 3B. 6 TRAVELING QUANTUM BUS SHUTTLES (Outer PCB Perimeter Cryo-Bus Rail)
    // =========================================================================
    this.busOrbitAccum += clampedDt * (0.42 + this.smBusSpeed * 0.72);
    const busRadius = 3.04;
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + this.busOrbitAccum;
      const sx = Math.cos(ang) * busRadius;
      const sz = Math.sin(ang) * busRadius;
      const bobY = -0.14 + Math.sin(simTime * 4.5 + i * 1.2) * 0.015;

      // Tangent direction along counter-clockwise orbit: (-sin(ang), 0, cos(ang))
      this.tmpDir.set(-Math.sin(ang), 0, Math.cos(ang)).normalize();
      this.tmpPos.set(sx, bobY, sz);
      this.tmpQuat.setFromAxisAngle(this.upAxis, Math.atan2(this.tmpDir.x, this.tmpDir.z));
      this.tmpScale.set(1.28, 1.28, 1.28);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.busShuttleInstanced.setMatrixAt(i, this.tmpMat4);

      const corePulse = 0.92 + 0.35 * Math.sin(simTime * 7.5 + i);
      this.tmpPos2.set(sx, bobY + 0.075, sz);
      this.tmpScale.set(corePulse, corePulse, corePulse);
      this.tmpMat4.compose(this.tmpPos2, this.tmpQuat, this.tmpScale);
      this.busCoreInstanced.setMatrixAt(i, this.tmpMat4);
    }
    this.busShuttleInstanced.instanceMatrix.needsUpdate = true;
    this.busCoreInstanced.instanceMatrix.needsUpdate = true;

    // =========================================================================
    // 4. Console LEDs & Console Verification Halo
    // =========================================================================
    const ledPulse = 0.65 + 0.35 * Math.sin(simTime * 4.2);
    for (let i = 0; i < this.consoleStageLedMats.length; i++) {
      const stageBoost = i === 4 ? 1.0 : 0.72 + 0.28 * Math.sin(simTime * 3.0 + i * 0.9);
      this.consoleStageLedMats[i].opacity = Math.min(1, stageBoost * ledPulse);
    }
    this.consoleLockHalo.rotation.z = simTime * 0.65;
    this.consoleLockHalo.position.y = 2.58 + Math.sin(simTime * 2.2) * 0.05;
    this.consoleLockHaloMat.opacity = 0.08 + this.smLock * 0.72;
    const consoleHaloScale = 0.92 + this.smLock * 0.18 + 0.03 * Math.sin(simTime * 3.2);
    this.consoleLockHalo.scale.set(consoleHaloScale, consoleHaloScale, 1);

    // =========================================================================
    // 5. Cryogenic Photonic Collimator Beam & Traveling Photon Stream
    // =========================================================================
    const laserShimmer = 0.84 + 0.16 * Math.sin(simTime * 9.0);
    this.laserCoreMat.opacity = (0.30 + this.smLaser * 0.58) * laserShimmer;
    this.laserHaloMat.opacity = (0.12 + this.smLaser * 0.34) * laserShimmer;
    const beamTint =
      choreo.phaseIndex === 3
        ? '#10b981'
        : choreo.phaseIndex === 2
          ? '#fbbf24'
          : choreo.phaseIndex === 1
            ? '#a855f7'
            : lightingMode === 'quantum-violet'
              ? '#a78bfa'
              : '#38bdf8';
    this.laserCoreMat.color.set(beamTint);
    this.laserHaloMat.color.set(beamTint);

    this.tmpQuat.identity();
    for (let i = 0; i < this.laserPhotonMeta.length; i++) {
      const p = this.laserPhotonMeta[i];
      const u = (p.phase + simTime * (0.42 + this.smLaser * 0.58)) % 1.0;
      this.tmpPos.lerpVectors(this.laserOrigin, this.laserTarget, u);
      const s = (0.62 + this.smLaser * 0.80) * Math.sin(u * Math.PI);
      this.tmpScale.set(s, s, s);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.laserPhotonInstanced.setMatrixAt(i, this.tmpMat4);
    }
    this.laserPhotonInstanced.instanceMatrix.needsUpdate = true;

    // =========================================================================
    // 6. Animated Microwave Qubit Control Pulse Rings + 18 Coax RF Packets
    // =========================================================================
    const pulseSpeed = 0.22 + this.smPulse * 0.44;
    for (let i = 0; i < this.microwaveRings.length; i++) {
      const ring = this.microwaveRings[i];
      const u = (ring.phase + simTime * pulseSpeed) % 1.0;
      const y = 5.44 - u * 5.34;
      const r = sampleChandelierRadiusAtY(y) * (1.03 + 0.03 * Math.sin(simTime * 6.0 + i));
      ring.mesh.position.y = y;
      ring.mesh.scale.set(r, 1.0 + this.smPulse * 0.95, r);
      const env = Math.sin(u * Math.PI);
      ring.mat.opacity = (0.06 + this.smPulse * 0.84) * env;
    }

    for (let i = 0; i < this.coaxPackets.length; i++) {
      const pkt = this.coaxPackets[i];
      const u = (pkt.phaseOffset + simTime * (0.34 + this.smPulse * 0.65)) % 1.0;
      const y = 5.42 - u * 5.56;
      const r = sampleChandelierRadiusAtY(y) - 0.36;
      const ang = pkt.bundleAngle + Math.sin(u * Math.PI * 2) * 0.04;
      this.tmpPos.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
      const s = (0.42 + this.smPulse * 1.10) * Math.sin(u * Math.PI);
      this.tmpScale.set(s, s * 1.65, s);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.coaxPacketInstanced.setMatrixAt(i, this.tmpMat4);
    }
    this.coaxPacketInstanced.instanceMatrix.needsUpdate = true;

    // =========================================================================
    // 7. Translucent Golden / Emerald MWPM Syndrome Correction Arcs
    // =========================================================================
    for (let i = 0; i < this.syndromeArcMats.length; i++) {
      const flash = 0.62 + 0.38 * Math.sin(simTime * 5.2 + i * 1.15);
      this.syndromeArcMats[i].opacity = (0.06 + this.smArc * 0.78) * flash;
    }

    // =========================================================================
    // 8. Cryo-Shield Thermal Halo (Frosty Blue Helium Veil & Motes)
    // =========================================================================
    for (let i = 0; i < this.cryoHaloRings.length; i++) {
      const hr = this.cryoHaloRings[i];
      const settle = Math.sin(simTime * 1.8 - i * 0.7);
      hr.mesh.position.y = hr.baseY + settle * 0.09 * this.smCryo;
      const rScale = hr.baseR * (1.0 + 0.025 * settle * this.smCryo);
      hr.mesh.scale.set(rScale, 1.0, rScale);
      hr.mat.opacity =
        (0.05 + this.smCryo * 0.64) * (0.78 + 0.22 * Math.cos(simTime * 2.0 + i));
    }
    this.cryoVeilMat.opacity = 0.008 + this.smCryo * 0.036;

    for (let i = 0; i < this.cryoMotes.length; i++) {
      const m = this.cryoMotes[i];
      const u = (m.phaseOffset + simTime * m.speed) % 1.0;
      const y = 5.45 - u * 4.45;
      const r = sampleChandelierRadiusAtY(y) + 0.24 + m.radiusBias;
      const ang = m.angle + simTime * 0.28;
      this.tmpPos.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
      const s = (0.28 + this.smCryo * 0.84) * Math.sin(u * Math.PI);
      this.tmpScale.set(s, s, s);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.cryoMoteInstanced.setMatrixAt(i, this.tmpMat4);
    }
    this.cryoMoteInstanced.instanceMatrix.needsUpdate = true;

    // =========================================================================
    // 9. Emerald Logical Qubit Lock Crown & Base Ring
    // =========================================================================
    this.lockCrownOuter.rotation.y = simTime * 0.42;
    this.lockCrownInner.rotation.z = -simTime * 0.58;
    const crownScale = 0.90 + this.smLock * 0.14 + 0.015 * Math.sin(simTime * 2.8);
    this.lockCrownOuter.scale.set(crownScale, 1, crownScale);
    this.lockCrownInner.scale.set(crownScale, crownScale, 1);
    this.lockCrownMat.opacity = 0.08 + this.smLock * 0.84;
    this.lockCrownSoftMat.opacity = 0.06 + this.smLock * 0.68;

    this.lockBaseRing.rotation.z = simTime * 0.32;
    this.lockBaseRing.position.y = 0.34 + Math.sin(simTime * 2.2) * 0.04;
    this.lockBaseMat.opacity = 0.06 + this.smLock * 0.74;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        if (obj.geometry) geos.add(obj.geometry);
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) {
          if (m) mats.add(m);
        }
      }
    });
    for (const m of mats) m.dispose();
    for (const g of geos) g.dispose();
    this.root.clear();
  }
}
