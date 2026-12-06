import * as THREE from 'three';
import type { CryoLightingMode } from './cryoChandelierScene';
import { CRYO_STAGE_SPECS } from './cryoChandelierScene';
import type { QuantumChoreographyFrame } from './quantumActivityDirector';
import { dampValue, type DisposableRegistry } from '../graphics';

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

interface AnomalySlotMeta {
  readonly x: number;
  readonly z: number;
  readonly phase: number;
}

interface LaserPhotonMeta {
  readonly phase: number;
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
    const t = (y - 2.48) / 0.90;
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
    '15.0 mK CRYO CASCADE',
    '5.24 GHz DRAG PULSE',
    'MWPM SYNDROME DECODE',
    'LOGICAL QUBIT LOCKED',
  ];
  const subBadges = ['HE-3 COOLING', 'RF LOOMS ACTIVE', 'MATCHING ARCS', '0 RESIDUAL ERR'];
  const accent = accents[phaseIndex] ?? '#38bdf8';

  // Deep obsidian lab background
  ctx.fillStyle = '#070c1a';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle calibration grid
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

  // Outer telemetry border
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 240);

  // Header strip
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(14, 14, 484, 44);

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(34, 36, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px Consolas, monospace';
  ctx.fillText(titles[phaseIndex] ?? titles[0], 52, 43);

  ctx.fillStyle = accent;
  ctx.font = 'bold 14px Consolas, monospace';
  ctx.fillText(subBadges[phaseIndex] ?? subBadges[0], 348, 42);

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

  // Right block: Live Waveform Oscilloscope / Surface Code Grid
  ctx.strokeStyle = 'rgba(229, 185, 92, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(232, 74, 254, 152);

  // Oscilloscope waveform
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

  // Footer readout inside scope
  ctx.fillStyle = '#f4d382';
  ctx.font = 'bold 14px Consolas, monospace';
  const metricText =
    phaseIndex === 0
      ? 'MXC: 15.0 mK | VAC: 1e-8 Pa'
      : phaseIndex === 1
        ? 'RF: 5.24 GHz | 48 COAX OK'
        : phaseIndex === 2
          ? 'MWPM: 3 CHAINS | LAMBDA 2.14x'
          : 'FIDELITY: 99.64% | LOCKED';
  ctx.fillText(metricText, 242, 214);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return registry.track(tex);
}

function createTabletScreenTexture(registry: DisposableRegistry): THREE.Texture {
  if (typeof document === 'undefined') {
    const fallback = new THREE.DataTexture(new Uint8Array([14, 34, 62, 255]), 1, 1);
    fallback.needsUpdate = true;
    return registry.track(fallback);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = new THREE.DataTexture(new Uint8Array([14, 34, 62, 255]), 1, 1);
    fallback.needsUpdate = true;
    return registry.track(fallback);
  }

  ctx.fillStyle = '#081224';
  ctx.fillRect(0, 0, 256, 192);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 244, 180);

  ctx.fillStyle = '#7dd3fc';
  ctx.font = 'bold 16px Consolas, monospace';
  ctx.fillText('QPU 15mK CAL', 18, 30);

  // Mini 5x5 surface code dots
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const px = 34 + c * 24;
      const py = 54 + r * 24;
      ctx.fillStyle = (r + c) % 4 === 0 ? '#10b981' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Mini bar telemetry on right
  ctx.fillStyle = '#e5b95c';
  ctx.fillRect(166, 52, 68, 12);
  ctx.fillStyle = '#8b7cf6';
  ctx.fillRect(166, 76, 54, 12);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(166, 100, 64, 12);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(166, 124, 48, 12);

  ctx.fillStyle = '#f4d382';
  ctx.font = 'bold 14px Consolas, monospace';
  ctx.fillText('15.0 mK OK', 160, 168);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return registry.track(tex);
}

/**
 * Wave 18 Living Quantum Laboratory Actors:
 * 1. Sculpted Expressive 3D Chief Quantum Physicist (open bright smiling face, 3D eyes w/ catchlights,
 *    arched brows, titanium-gold spectacles, back-tilted hair NEVER covering face, white lab coat
 *    over cobalt sweater, calibration tablet & optical calibration wand).
 * 2. Illuminated 15 mK Cryo-Pulse Telemetry Console Desk with phase-synced OLED telemetry screen.
 * 3. Optical Laser Readout Collimator Turret + translucent readout beams & photon stream.
 * 4. Animated Microwave Qubit Control Pulse Rings + 18 coaxial RF pulse packets descending to 15 mK.
 * 5. Translucent Golden/Emerald MWPM Syndrome Correction Arcs + amber anomaly beacons.
 * 6. Cryo-Shield Thermal Halo (frosty blue helium veil + drifting frost motes) & Emerald Logical Lock Crown.
 *
 * Strict invariants: ZERO PointLights, ZERO per-frame allocations, complete dispose().
 */
export class LivingQuantumActors {
  public readonly root = new THREE.Group();

  // Physicist animated joints
  private readonly physicistRoot = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly leftEyeGroup = new THREE.Group();
  private readonly rightEyeGroup = new THREE.Group();
  private readonly leftBrowMesh: THREE.Mesh;
  private readonly rightBrowMesh: THREE.Mesh;
  private readonly rightArmPivot = new THREE.Group();
  private readonly rightForearmPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly leftForearmPivot = new THREE.Group();
  private readonly wandTipMat: THREE.MeshBasicMaterial;
  private readonly wandBeamMesh: THREE.Mesh;
  private readonly wandBeamMat: THREE.MeshBasicMaterial;

  // Console Desk animated components
  private readonly consoleScreenMat: THREE.MeshStandardMaterial;
  private readonly consolePhaseTextures: THREE.Texture[] = [];
  private readonly consoleStageLedMats: THREE.MeshBasicMaterial[] = [];
  private readonly consoleLockHalo: THREE.Mesh;
  private readonly consoleLockHaloMat: THREE.MeshBasicMaterial;
  private readonly consoleFloorGlowMat: THREE.MeshBasicMaterial;

  // Optical Laser Readout Turret & Beams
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

  // MWPM Syndrome Correction Arcs & Amber Anomaly Flares
  private readonly syndromeArcMats: THREE.MeshBasicMaterial[] = [];
  private readonly anomalyInstanced: THREE.InstancedMesh;
  private readonly anomalySlots: AnomalySlotMeta[] = [];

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

  // Pre-allocated scratch transforms (ZERO allocations in update loop!)
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpColor = new THREE.Color();

  // Smoothly damped channel intensities
  private smCryo = 0.9;
  private smPulse = 0.25;
  private smLaser = 0.45;
  private smArc = 0.16;
  private smAnomaly = 0.04;
  private smLock = 0.12;
  private smWand = 0.34;
  private currentConsolePhase = -1;
  private disposed = false;

  public constructor(registry: DisposableRegistry) {
    this.root.name = 'living-quantum-actors-root';

    const contactTex = registry.track(createSoftContactDiscTexture());

    // -------------------------------------------------------------------------
    // 1. CHIEF QUANTUM PHYSICIST (Sculpted Expressive 3D Researcher)
    //    Positioned on the optical table right beside the 15 mK Cryo-Pulse Console,
    //    angled 3/4 toward BOTH the chandelier/QPU and the hero camera!
    // -------------------------------------------------------------------------
    this.physicistRoot.name = 'chief-quantum-physicist';
    this.physicistRoot.position.set(4.82, -0.98, -0.82);
    this.physicistRoot.rotation.y = -0.34;
    this.root.add(this.physicistRoot);

    const physicistShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.72, 24),
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    physicistShadow.rotation.x = -Math.PI / 2;
    physicistShadow.position.y = 0.015;
    this.physicistRoot.add(physicistShadow);

    // Tailored Cleanroom Materials (Zero PointLights: bright emissive lift keeps face & coat vivid!)
    const skinMat = new THREE.MeshStandardMaterial({
      color: '#f5cfb4',
      emissive: '#3e2518',
      emissiveIntensity: 0.28,
      roughness: 0.56,
      metalness: 0.02,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: '#231916',
      emissive: '#140d0a',
      emissiveIntensity: 0.22,
      roughness: 0.64,
      metalness: 0.08,
    });
    const coatMat = new THREE.MeshStandardMaterial({
      color: '#f1f5fb',
      emissive: '#222d42',
      emissiveIntensity: 0.24,
      roughness: 0.54,
      metalness: 0.05,
    });
    const sweaterMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      emissive: '#112c6b',
      emissiveIntensity: 0.34,
      roughness: 0.62,
      metalness: 0.06,
    });
    const trouserMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      emissive: '#0c1324',
      emissiveIntensity: 0.2,
      roughness: 0.68,
      metalness: 0.08,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.44,
      metalness: 0.24,
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: '#e5b95c',
      emissive: '#4d360d',
      emissiveIntensity: 0.32,
      roughness: 0.24,
      metalness: 0.88,
    });
    const scleraMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#8fa3bf',
      emissiveIntensity: 0.42,
      roughness: 0.25,
      metalness: 0.0,
    });
    const irisMat = new THREE.MeshStandardMaterial({
      color: '#1d3b66',
      emissive: '#0e2242',
      emissiveIntensity: 0.22,
      roughness: 0.2,
      metalness: 0.1,
    });
    const pupilMat = new THREE.MeshBasicMaterial({ color: '#050811' });
    const catchlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const browMat = new THREE.MeshStandardMaterial({
      color: '#2a1d17',
      roughness: 0.72,
      metalness: 0.0,
    });
    const smileMat = new THREE.MeshStandardMaterial({
      color: '#c9625d',
      emissive: '#4a1b18',
      emissiveIntensity: 0.22,
      roughness: 0.45,
      metalness: 0.0,
    });
    const blushMat = new THREE.MeshStandardMaterial({
      color: '#e89b8d',
      emissive: '#4d221c',
      emissiveIntensity: 0.18,
      roughness: 0.75,
      metalness: 0.0,
      transparent: true,
      opacity: 0.48,
    });
    const glassLensMat = new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
    });

    // Cleanroom Shoes & Tailored Legs (local y = 0.0 -> 1.78)
    const leftLegGroup = new THREE.Group();
    leftLegGroup.position.set(0.18, 0, -0.03);
    const rightLegGroup = new THREE.Group();
    rightLegGroup.position.set(-0.18, 0, 0.05);
    this.physicistRoot.add(leftLegGroup, rightLegGroup);

    const buildLeg = (target: THREE.Group): void => {
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.36), shoeMat);
      shoe.position.set(0, 0.06, 0.05);
      shoe.castShadow = true;
      target.add(shoe);

      const soleTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.21, 0.032, 0.37),
        new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
      );
      soleTrim.position.set(0, 0.02, 0.05);
      target.add(soleTrim);

      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.088, 0.78, 12), trouserMat);
      calf.position.set(0, 0.50, 0);
      calf.castShadow = true;
      target.add(calf);

      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.112, 0.86, 12), trouserMat);
      thigh.position.set(0, 1.30, 0);
      thigh.castShadow = true;
      target.add(thigh);
    };
    buildLeg(leftLegGroup);
    buildLeg(rightLegGroup);

    // Pelvis / Waist Base
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.30, 0.24, 16), trouserMat);
    pelvis.position.set(0, 1.76, 0);
    pelvis.castShadow = true;
    this.physicistRoot.add(pelvis);

    // Animated Breathing Torso Group (Cobalt Sweater + Crisp White Cryogenics Lab Coat)
    this.torsoGroup.position.set(0, 1.84, 0);
    this.physicistRoot.add(this.torsoGroup);

    // Inner Cobalt Sweater
    const sweaterBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.28, 0.96, 18),
      sweaterMat,
    );
    sweaterBody.scale.set(1.06, 1.0, 0.72);
    sweaterBody.position.set(0, 0.48, 0.02);
    sweaterBody.castShadow = true;
    this.torsoGroup.add(sweaterBody);

    const sweaterCollar = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.042, 10, 20), sweaterMat);
    sweaterCollar.rotation.x = Math.PI / 2;
    sweaterCollar.position.set(0, 0.97, 0.02);
    this.torsoGroup.add(sweaterCollar);

    // Crisp White Cryogenics Lab Coat: Back shell + Open Front Panels + Flared Tails + Lapels
    const coatBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.385, 0.44, 1.56, 20, 1, false, Math.PI * 0.44, Math.PI * 1.12),
      coatMat,
    );
    coatBack.scale.set(1.05, 1.0, 0.78);
    coatBack.position.set(0, 0.20, -0.02);
    coatBack.castShadow = true;
    this.torsoGroup.add(coatBack);

    const coatPanelL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.48, 0.14), coatMat);
    coatPanelL.position.set(0.23, 0.22, 0.18);
    coatPanelL.rotation.y = 0.20;
    coatPanelL.castShadow = true;
    this.torsoGroup.add(coatPanelL);

    const coatPanelR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.48, 0.14), coatMat);
    coatPanelR.position.set(-0.23, 0.22, 0.18);
    coatPanelR.rotation.y = -0.20;
    coatPanelR.castShadow = true;
    this.torsoGroup.add(coatPanelR);

    // Sculpted Notched Lapels & Shoulders
    const shoulderYoke = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.84, 12),
      coatMat,
    );
    shoulderYoke.rotation.z = Math.PI / 2;
    shoulderYoke.position.set(0, 0.90, -0.01);
    shoulderYoke.castShadow = true;
    this.torsoGroup.add(shoulderYoke);

    const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.46, 0.05), coatMat);
    lapelL.position.set(0.16, 0.74, 0.25);
    lapelL.rotation.z = -0.22;
    lapelL.rotation.y = 0.16;
    this.torsoGroup.add(lapelL);

    const lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.46, 0.05), coatMat);
    lapelR.position.set(-0.16, 0.74, 0.25);
    lapelR.rotation.z = 0.22;
    lapelR.rotation.y = -0.16;
    this.torsoGroup.add(lapelR);

    // Quantum Lab Gold-Cyan ID Badge clipped to Left Chest Lapel
    const badgeBody = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.025), goldTrimMat);
    badgeBody.position.set(0.24, 0.62, 0.265);
    this.torsoGroup.add(badgeBody);

    const badgeGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.088, 0.052, 0.028),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
    );
    badgeGlow.position.set(0.24, 0.65, 0.268);
    this.torsoGroup.add(badgeGlow);

    // Neck + Expressive Sculpted Human Head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.24, 14), skinMat);
    neck.position.set(0, 1.07, 0.01);
    this.torsoGroup.add(neck);

    this.headPivot.position.set(0, 1.18, 0.02);
    this.torsoGroup.add(this.headPivot);

    const headCenterY = 0.34;
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.355, 22, 18), skinMat);
    cranium.scale.set(0.95, 1.08, 0.96);
    cranium.position.set(0, headCenterY, 0);
    cranium.castShadow = true;
    this.headPivot.add(cranium);

    // Soft Sculpted Ears
    const earGeo = new THREE.SphereGeometry(0.072, 10, 10);
    const leftEar = new THREE.Mesh(earGeo, skinMat);
    leftEar.scale.set(0.52, 1.05, 0.75);
    leftEar.position.set(0.335, headCenterY - 0.02, -0.02);
    const rightEar = new THREE.Mesh(earGeo, skinMat);
    rightEar.scale.set(0.52, 1.05, 0.75);
    rightEar.position.set(-0.335, headCenterY - 0.02, -0.02);
    this.headPivot.add(leftEar, rightEar);

    // CRITICAL HAIR RULE: Back-tilted hair dome (thetaLength = 0.46*PI <= 0.5*PI,
    // rotation.x = -0.60, z = -0.09) so forehead, brows, eyes, spectacles, nose, and smile on +Z
    // are 100% OPEN, BRIGHT, and EXPRESSIVE!
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.382, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.46),
      hairMat,
    );
    hairCrown.position.set(0, headCenterY + 0.055, -0.095);
    hairCrown.rotation.x = -0.60;
    hairCrown.castShadow = true;
    this.headPivot.add(hairCrown);

    // Rear hair volume & neat academic bun strictly behind z = -0.08
    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 14), hairMat);
    hairBack.scale.set(0.96, 0.94, 0.80);
    hairBack.position.set(0, headCenterY - 0.02, -0.17);
    this.headPivot.add(hairBack);

    const hairBun = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), hairMat);
    hairBun.position.set(0, headCenterY - 0.06, -0.42);
    this.headPivot.add(hairBun);

    const hairPin = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 8, 16), goldTrimMat);
    hairPin.position.set(0, headCenterY - 0.06, -0.35);
    this.headPivot.add(hairPin);

    // Distinct 3D Eyes: White Sclera + Deep Iris + Dark Pupil + Bright White Catchlight
    const buildEye = (eyeGroup: THREE.Group, xPos: number): void => {
      eyeGroup.position.set(xPos, headCenterY + 0.032, 0.285);
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), scleraMat);
      sclera.scale.set(1.04, 0.94, 0.74);
      eyeGroup.add(sclera);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), irisMat);
      iris.scale.set(1.0, 1.0, 0.55);
      iris.position.set(0, 0, 0.036);
      eyeGroup.add(iris);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), pupilMat);
      pupil.scale.set(1.0, 1.0, 0.5);
      pupil.position.set(0, 0, 0.048);
      eyeGroup.add(pupil);

      const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), catchlightMat);
      catchlight.position.set(0.017, 0.017, 0.055);
      eyeGroup.add(catchlight);

      this.headPivot.add(eyeGroup);
    };
    buildEye(this.leftEyeGroup, 0.125);
    buildEye(this.rightEyeGroup, -0.125);

    // Arched Expressive Eyebrows (arc = 0.66*PI, z-rot = 0.17*PI => clean upward arch)
    const browGeo = new THREE.TorusGeometry(0.066, 0.012, 6, 12, Math.PI * 0.66);
    this.leftBrowMesh = new THREE.Mesh(browGeo, browMat);
    this.leftBrowMesh.position.set(0.126, headCenterY + 0.088, 0.318);
    this.leftBrowMesh.rotation.z = Math.PI * 0.17;
    this.headPivot.add(this.leftBrowMesh);

    this.rightBrowMesh = new THREE.Mesh(browGeo, browMat);
    this.rightBrowMesh.position.set(-0.126, headCenterY + 0.088, 0.318);
    this.rightBrowMesh.rotation.z = Math.PI * 0.17;
    this.headPivot.add(this.rightBrowMesh);

    // Sleek Gold-Titanium Spectacles (frames + bridge + temple arms + clear subtle lenses)
    const specFrameGeo = new THREE.TorusGeometry(0.094, 0.011, 8, 22);
    const specLensGeo = new THREE.CircleGeometry(0.086, 18);
    for (const side of [-1, 1] as const) {
      const rim = new THREE.Mesh(specFrameGeo, goldTrimMat);
      rim.position.set(side * 0.126, headCenterY + 0.032, 0.355);
      this.headPivot.add(rim);

      const lens = new THREE.Mesh(specLensGeo, glassLensMat);
      lens.position.set(side * 0.126, headCenterY + 0.032, 0.353);
      this.headPivot.add(lens);

      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.36), goldTrimMat);
      temple.position.set(side * 0.258, headCenterY + 0.034, 0.17);
      temple.rotation.y = side * 0.16;
      this.headPivot.add(temple);
    }
    const specBridge = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.013, 0.014), goldTrimMat);
    specBridge.position.set(0, headCenterY + 0.044, 0.358);
    this.headPivot.add(specBridge);

    // Sculpted Nose + Rosy Cheeks + Warm Upward Smiling Mouth
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 10), skinMat);
    nose.scale.set(0.82, 1.12, 1.15);
    nose.position.set(0, headCenterY - 0.042, 0.342);
    this.headPivot.add(nose);

    const cheekGeo = new THREE.SphereGeometry(0.056, 10, 8);
    const cheekL = new THREE.Mesh(cheekGeo, blushMat);
    cheekL.scale.set(1.1, 0.65, 0.35);
    cheekL.position.set(0.185, headCenterY - 0.068, 0.285);
    const cheekR = new THREE.Mesh(cheekGeo, blushMat);
    cheekR.scale.set(1.1, 0.65, 0.35);
    cheekR.position.set(-0.185, headCenterY - 0.068, 0.285);
    this.headPivot.add(cheekL, cheekR);

    // Warm upward-curving smile (arc = 0.76*PI, rotZ = PI + 0.12*PI => happy U-curve!)
    const smileArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.072, 0.015, 8, 16, Math.PI * 0.76),
      smileMat,
    );
    smileArc.position.set(0, headCenterY - 0.095, 0.326);
    smileArc.rotation.z = Math.PI * 1.12;
    this.headPivot.add(smileArc);

    const smileHighlight = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.018, 0.012),
      new THREE.MeshBasicMaterial({ color: '#fff7ed' }),
    );
    smileHighlight.position.set(0, headCenterY - 0.148, 0.324);
    this.headPivot.add(smileHighlight);

    // Right Arm (-X side, facing Chandelier & Console): holds Cryogenic Calibration Wand!
    this.rightArmPivot.position.set(-0.44, 0.88, 0.02);
    this.torsoGroup.add(this.rightArmPivot);

    const shoulderCapGeo = new THREE.SphereGeometry(0.115, 12, 10);
    const elbowCapGeo = new THREE.SphereGeometry(0.092, 10, 10);

    const rShoulderCap = new THREE.Mesh(shoulderCapGeo, coatMat);
    this.rightArmPivot.add(rShoulderCap);

    const rUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.092, 0.56, 12), coatMat);
    rUpperArm.position.set(0, -0.26, 0);
    rUpperArm.castShadow = true;
    this.rightArmPivot.add(rUpperArm);

    this.rightForearmPivot.position.set(0, -0.54, 0);
    this.rightArmPivot.add(this.rightForearmPivot);

    const rElbowCap = new THREE.Mesh(elbowCapGeo, coatMat);
    this.rightForearmPivot.add(rElbowCap);

    const rForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.090, 0.078, 0.50, 12), coatMat);
    rForearm.position.set(0, -0.24, 0);
    rForearm.castShadow = true;
    this.rightForearmPivot.add(rForearm);

    const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 10), skinMat);
    rHand.position.set(0, -0.52, 0.03);
    this.rightForearmPivot.add(rHand);

    // Cryogenic Calibration Wand held in Right Hand (angled cleanly toward the gold chandelier!)
    const wandGroup = new THREE.Group();
    wandGroup.position.set(-0.04, -0.52, 0.06);
    wandGroup.rotation.set(0.14, 0.06, 1.32);
    this.rightForearmPivot.add(wandGroup);

    const wandShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.034, 0.56, 10), goldTrimMat);
    wandShaft.position.y = 0.24;
    wandGroup.add(wandShaft);

    const wandCollar = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.012, 8, 16), goldTrimMat);
    wandCollar.rotation.x = Math.PI / 2;
    wandCollar.position.y = 0.46;
    wandGroup.add(wandCollar);

    this.wandTipMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const wandTip = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), this.wandTipMat);
    wandTip.position.y = 0.54;
    wandGroup.add(wandTip);

    this.wandBeamMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wandBeamGeo = new THREE.CylinderGeometry(0.018, 0.062, 2.65, 10, 1, true);
    wandBeamGeo.translate(0, 1.88, 0);
    this.wandBeamMesh = new THREE.Mesh(wandBeamGeo, this.wandBeamMat);
    wandGroup.add(this.wandBeamMesh);

    // Left Arm (+X side): holds Illuminated Cryogenic Calibration Tablet!
    this.leftArmPivot.position.set(0.44, 0.88, 0.02);
    this.torsoGroup.add(this.leftArmPivot);

    const lShoulderCap = new THREE.Mesh(shoulderCapGeo, coatMat);
    this.leftArmPivot.add(lShoulderCap);

    const lUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.092, 0.56, 12), coatMat);
    lUpperArm.position.set(0, -0.26, 0);
    lUpperArm.castShadow = true;
    this.leftArmPivot.add(lUpperArm);

    this.leftForearmPivot.position.set(0, -0.54, 0);
    this.leftArmPivot.add(this.leftForearmPivot);

    const lElbowCap = new THREE.Mesh(elbowCapGeo, coatMat);
    this.leftForearmPivot.add(lElbowCap);

    const lForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.090, 0.078, 0.50, 12), coatMat);
    lForearm.position.set(0, -0.24, 0);
    lForearm.castShadow = true;
    this.leftForearmPivot.add(lForearm);

    const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 10), skinMat);
    lHand.position.set(0, -0.52, 0.03);
    this.leftForearmPivot.add(lHand);

    // Illuminated Cryogenic Tablet held cleanly in Left Hand (screen angled visibly!)
    const tabletGroup = new THREE.Group();
    tabletGroup.position.set(-0.06, -0.49, 0.17);
    tabletGroup.rotation.set(-0.46, 0.24, 0.06);
    this.leftForearmPivot.add(tabletGroup);

    const tabletChassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.38, 0.034),
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        metalness: 0.78,
        roughness: 0.28,
      }),
    );
    tabletChassis.castShadow = true;
    tabletGroup.add(tabletChassis);

    const tabletTex = createTabletScreenTexture(registry);
    const tabletScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.48, 0.32),
      new THREE.MeshBasicMaterial({ map: tabletTex }),
    );
    tabletScreen.position.z = 0.019;
    tabletGroup.add(tabletScreen);

    // -------------------------------------------------------------------------
    // 2. ILLUMINATED 15 mK CRYO-PULSE TELEMETRY CONSOLE DESK
    //    Positioned cleanly beside the Chief Quantum Physicist with zero overlap!
    // -------------------------------------------------------------------------
    const consoleRoot = new THREE.Group();
    consoleRoot.name = 'cryo-pulse-telemetry-console';
    consoleRoot.position.set(3.74, -0.98, 0.54);
    consoleRoot.rotation.y = -0.24;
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

    const consoleChassisMat = new THREE.MeshStandardMaterial({
      color: '#131b2e',
      emissive: '#090f20',
      emissiveIntensity: 0.3,
      metalness: 0.72,
      roughness: 0.32,
    });

    // Machined Pedestal Base + Gold Structural Accent Pillars
    const deskBase = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 0.92), consoleChassisMat);
    deskBase.position.y = 0.07;
    deskBase.castShadow = true;
    deskBase.receiveShadow = true;
    consoleRoot.add(deskBase);

    this.consoleFloorGlowMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const floorStrip = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.036, 0.96), this.consoleFloorGlowMat);
    floorStrip.position.y = 0.025;
    consoleRoot.add(floorStrip);

    const deskBody = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.12, 0.74), consoleChassisMat);
    deskBody.position.y = 0.68;
    deskBody.castShadow = true;
    deskBody.receiveShadow = true;
    consoleRoot.add(deskBody);

    // Champagne-gold corner mullions
    for (const sx of [-0.70, 0.70]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.18, 0.78), goldTrimMat);
      rail.position.set(sx, 0.70, 0);
      consoleRoot.add(rail);
    }

    // Slanted Ergonomic Touch Control Deck
    const deskDeck = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.11, 0.94), consoleChassisMat);
    deskDeck.position.set(0, 1.28, 0.08);
    deskDeck.rotation.x = 0.16;
    deskDeck.castShadow = true;
    consoleRoot.add(deskDeck);

    // 5 Illuminated Cryo-Stage Telemetry Bar LEDs on the Control Deck
    const ledColors = ['#f4d382', '#38bdf8', '#8b7cf6', '#f59e0b', '#10b981'];
    for (let i = 0; i < 5; i++) {
      const ledMat = new THREE.MeshBasicMaterial({ color: ledColors[i] });
      this.consoleStageLedMats.push(ledMat);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.14), ledMat);
      led.position.set(-0.46 + i * 0.23, 1.36, 0.24);
      led.rotation.x = 0.16;
      consoleRoot.add(led);
    }

    // Dual Gold Support Stanchions holding the Floating 15 mK OLED Telemetry Screen
    for (const sx of [-0.46, 0.46]) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.042, 0.48, 10), goldTrimMat);
      stand.position.set(sx, 1.48, -0.22);
      stand.rotation.x = -0.18;
      consoleRoot.add(stand);
    }

    // Pre-generate 4 Phase Telemetry Screen Textures (0 per-frame allocation!)
    for (let p = 0; p < 4; p++) {
      this.consolePhaseTextures.push(createConsoleScreenTexture(p, registry));
    }

    const screenBezel = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.92, 0.07), consoleChassisMat);
    screenBezel.position.set(0, 1.98, -0.24);
    screenBezel.rotation.x = -0.14;
    screenBezel.castShadow = true;
    consoleRoot.add(screenBezel);

    const screenFrameGold = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.96, 0.04), goldTrimMat);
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

    // Floating Emerald Verification Halo crowning the Control Console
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

    // Braided Golden-Cyan Cryogenic Umbilical Cable linking Console Base -> QPU Pedestal
    const umbilicalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(3.15, -0.92, 0.45),
      new THREE.Vector3(2.90, -0.94, 0.34),
      new THREE.Vector3(2.74, -0.82, 0.22),
      new THREE.Vector3(2.62, -0.45, 0.12),
    ]);
    const umbilicalMesh = new THREE.Mesh(
      new THREE.TubeGeometry(umbilicalCurve, 18, 0.055, 8, false),
      goldTrimMat,
    );
    this.root.add(umbilicalMesh);

    // -------------------------------------------------------------------------
    // 3. OPTICAL LASER READOUT COLLIMATOR TURRET & READOUT BEAMS (Left Balance)
    // -------------------------------------------------------------------------
    const turretRoot = new THREE.Group();
    turretRoot.name = 'optical-laser-readout-turret';
    turretRoot.position.set(-4.22, -0.98, 1.44);
    turretRoot.lookAt(0, -0.98, 0);
    this.root.add(turretRoot);

    const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.24, 18), consoleChassisMat);
    turretBase.position.y = 0.12;
    turretBase.castShadow = true;
    turretRoot.add(turretBase);

    const turretPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.98, 16), consoleChassisMat);
    turretPillar.position.y = 1.18;
    turretPillar.castShadow = true;
    turretRoot.add(turretPillar);

    const turretGoldRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.036, 8, 22), goldTrimMat);
    turretGoldRing.rotation.x = Math.PI / 2;
    turretGoldRing.position.y = 1.88;
    turretRoot.add(turretGoldRing);

    const emitterHead = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.52, 16), consoleChassisMat);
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

    // Optical Laser Readout Beam (Core + Outer Additive Sheath from Turret -> 15 mK QPU Chip)
    const beamDir = new THREE.Vector3().subVectors(this.laserTarget, this.laserOrigin);
    const beamLen = beamDir.length();
    const beamMid = new THREE.Vector3().addVectors(this.laserOrigin, this.laserTarget).multiplyScalar(0.5);
    const beamQuat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      beamDir.clone().normalize(),
    );

    this.laserCoreMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
    });
    const laserCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, beamLen, 8, 1, true),
      this.laserCoreMat,
    );
    laserCore.position.copy(beamMid);
    laserCore.quaternion.copy(beamQuat);
    this.root.add(laserCore);

    this.laserHaloMat = new THREE.MeshBasicMaterial({
      color: '#0ea5e9',
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const laserHalo = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.15, beamLen, 10, 1, true),
      this.laserHaloMat,
    );
    laserHalo.position.copy(beamMid);
    laserHalo.quaternion.copy(beamQuat);
    this.root.add(laserHalo);

    // 6 Traveling Optical Photon Packets along the Readout Laser Beam (1 InstancedMesh)
    const photonCount = 6;
    const photonGeo = new THREE.SphereGeometry(0.105, 10, 8);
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

    // -------------------------------------------------------------------------
    // 4. ANIMATED MICROWAVE QUBIT CONTROL PULSES (6 Descending Wave Rings + 18 Coax RF Packets)
    // -------------------------------------------------------------------------
    const ringCount = 6;
    const baseRingGeo = new THREE.TorusGeometry(1.0, 0.048, 12, 56);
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

    // 18 Traveling Coaxial RF Pulse Packets descending down the 6 NbTi Coax Looms
    const coaxPacketCount = 18;
    const packetGeo = new THREE.SphereGeometry(0.115, 10, 8);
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

    // -------------------------------------------------------------------------
    // 5. TRANSLUCENT GOLDEN / EMERALD MWPM SYNDROME CORRECTION ARCS + AMBER ANOMALIES
    // -------------------------------------------------------------------------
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
      const arcMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 22, 0.036, 8, false), mat);
      this.root.add(arcMesh);
      this.syndromeArcMats.push(mat);
    }

    // 12 Amber Syndrome Anomaly Rings over Logical Qubit Quadrants
    const anomalyCoords: readonly (readonly [number, number])[] = [
      [-1.08, -0.92],
      [0.95, -0.78],
      [-0.86, 0.96],
      [1.04, 0.84],
      [-1.14, 0.12],
      [0.18, 1.12],
      [0.24, -1.10],
      [1.12, 0.28],
      [-0.64, -0.58],
      [0.72, 0.62],
      [0.68, -0.52],
      [-0.62, 0.66],
    ];
    const anomalyGeo = new THREE.TorusGeometry(0.24, 0.038, 8, 22);
    anomalyGeo.rotateX(Math.PI / 2);
    const anomalyMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.anomalyInstanced = new THREE.InstancedMesh(anomalyGeo, anomalyMat, anomalyCoords.length);
    this.anomalyInstanced.frustumCulled = false;
    for (let i = 0; i < anomalyCoords.length; i++) {
      this.anomalySlots.push({
        x: anomalyCoords[i][0],
        z: anomalyCoords[i][1],
        phase: i * 0.55,
      });
    }
    this.root.add(this.anomalyInstanced);

    // -------------------------------------------------------------------------
    // 6. CRYO-SHIELD THERMAL HALO (Frosty Blue Helium Veil) & EMERALD LOGICAL LOCK CROWN
    // -------------------------------------------------------------------------
    const frostRingGeo = new THREE.TorusGeometry(1.0, 0.036, 10, 52);
    frostRingGeo.rotateX(Math.PI / 2);
    for (const st of CRYO_STAGE_SPECS) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.56,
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
      opacity: 0.08,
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

    // 24 Drifting Frosty Blue Cryo-Helium Motes
    const moteCount = 24;
    const moteGeo = new THREE.OctahedronGeometry(0.056, 0);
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
        radiusBias: (i % 3 - 1) * 0.18,
        phaseOffset: (i * 0.37) % 1.0,
        speed: 0.14 + (i % 4) * 0.03,
      });
    }
    this.root.add(this.cryoMoteInstanced);

    // Emerald Logical Qubit Lock Verification Crown (Chandelier Top + QPU Base Ring)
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

    // 12 Emerald Verification Ticks around the Crown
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
    this.smLaser = dampValue(this.smLaser, choreo.laserReadoutIntensity, blendSpeed, clampedDt);
    this.smArc = dampValue(this.smArc, choreo.syndromeArcIntensity, blendSpeed, clampedDt);
    this.smAnomaly = dampValue(this.smAnomaly, choreo.anomalyFlashIntensity, blendSpeed, clampedDt);
    this.smLock = dampValue(this.smLock, choreo.logicalLockIntensity, blendSpeed, clampedDt);
    this.smWand = dampValue(this.smWand, choreo.wandBeamIntensity, blendSpeed, clampedDt);

    // 1. Update Console Screen Texture only on discrete phase change (0 per-frame work!)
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
      this.wandTipMat.color.set(accentHex);
      this.wandBeamMat.color.set(accentHex);
    }

    // 2. Chief Quantum Physicist Natural Breathing, Blinking, Head Look & Arm Choreography
    const breathe = Math.sin(simTime * 2.15);
    this.torsoGroup.scale.y = 1.0 + breathe * 0.012;
    this.torsoGroup.position.y = 1.84 + breathe * 0.014;

    // Natural eye blink every ~3.9s
    const blinkCycle = simTime % 3.9;
    const blinkScaleY = blinkCycle < 0.14 ? Math.max(0.12, Math.abs(Math.cos((blinkCycle / 0.14) * Math.PI))) : 1.0;
    this.leftEyeGroup.scale.y = blinkScaleY;
    this.rightEyeGroup.scale.y = blinkScaleY;

    // Target head & arm choreography by phase (keeps front face comfortably visible to hero camera!)
    let targetHeadYaw = -0.14;
    let targetHeadPitch = 0.06;
    let targetRArmX = -0.58;
    let targetRArmZ = -0.22;
    let targetRForeX = -0.52;
    let targetLArmX = -0.46;
    let targetLArmZ = 0.14;
    let targetLForeX = -0.82;
    let browLift = 0.0;

    if (choreo.physicistGesture === 'inspect-temp') {
      targetHeadYaw = -0.22 + Math.sin(simTime * 0.9) * 0.12;
      targetHeadPitch = 0.10 + Math.sin(simTime * 1.3) * 0.04;
      targetRArmX = -0.48 + Math.sin(simTime * 2.2) * 0.06;
      targetRArmZ = -0.24;
      targetRForeX = -0.52;
      targetLArmX = -0.58;
      targetLForeX = -0.78;
    } else if (choreo.physicistGesture === 'calibrate-pulse') {
      targetHeadYaw = -0.32 + Math.sin(simTime * 1.1) * 0.08;
      targetHeadPitch = -0.08 + Math.sin(simTime * 1.5) * 0.04;
      targetRArmX = -0.74 + Math.sin(simTime * 2.8) * 0.07;
      targetRArmZ = -0.44;
      targetRForeX = -0.56;
      targetLArmX = -0.62;
      targetLForeX = -0.80;
      browLift = 0.012;
    } else if (choreo.physicistGesture === 'decode-verify') {
      targetHeadYaw = -0.34 + Math.sin(simTime * 1.4) * 0.09;
      targetHeadPitch = 0.14 + Math.sin(simTime * 1.7) * 0.04;
      targetRArmX = -0.64 + Math.sin(simTime * 3.1) * 0.07;
      targetRArmZ = -0.38;
      targetRForeX = -0.54;
      targetLArmX = -0.62;
      targetLForeX = -0.82;
      browLift = 0.008;
    } else {
      // 'celebrate-lock'
      targetHeadYaw = -0.12 + Math.sin(simTime * 1.2) * 0.10;
      targetHeadPitch = -0.06 + Math.sin(simTime * 2.4) * 0.05;
      targetRArmX = -0.86 + Math.sin(simTime * 2.4) * 0.06;
      targetRArmZ = -0.36;
      targetRForeX = -0.48;
      targetLArmX = -0.56;
      targetLForeX = -0.76;
      browLift = 0.018;
    }

    this.headPivot.rotation.y = dampValue(this.headPivot.rotation.y, targetHeadYaw, 5.0, clampedDt);
    this.headPivot.rotation.x = dampValue(this.headPivot.rotation.x, targetHeadPitch, 5.0, clampedDt);
    this.rightArmPivot.rotation.x = dampValue(this.rightArmPivot.rotation.x, targetRArmX, 5.5, clampedDt);
    this.rightArmPivot.rotation.z = dampValue(this.rightArmPivot.rotation.z, targetRArmZ, 5.5, clampedDt);
    this.rightForearmPivot.rotation.x = dampValue(this.rightForearmPivot.rotation.x, targetRForeX, 5.5, clampedDt);
    this.leftArmPivot.rotation.x = dampValue(this.leftArmPivot.rotation.x, targetLArmX, 5.5, clampedDt);
    this.leftArmPivot.rotation.z = dampValue(this.leftArmPivot.rotation.z, targetLArmZ, 5.5, clampedDt);
    this.leftForearmPivot.rotation.x = dampValue(this.leftForearmPivot.rotation.x, targetLForeX, 5.5, clampedDt);
    this.leftBrowMesh.position.y = 0.34 + 0.088 + browLift;
    this.rightBrowMesh.position.y = 0.34 + 0.088 + browLift;

    const wandPulse = 0.72 + 0.28 * Math.sin(simTime * 6.0);
    this.wandBeamMat.opacity = this.smWand * 0.42 * wandPulse;
    this.wandBeamMesh.visible = this.smWand > 0.14;

    // 3. Console LEDs & Console Verification Halo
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

    // 4. Optical Laser Readout Beam & Traveling Photon Stream
    const laserShimmer = 0.84 + 0.16 * Math.sin(simTime * 9.0);
    this.laserCoreMat.opacity = (0.34 + this.smLaser * 0.62) * laserShimmer;
    this.laserHaloMat.opacity = (0.14 + this.smLaser * 0.40) * laserShimmer;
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
      const s = (0.65 + this.smLaser * 0.85) * Math.sin(u * Math.PI);
      this.tmpScale.set(s, s, s);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.laserPhotonInstanced.setMatrixAt(i, this.tmpMat4);
    }
    this.laserPhotonInstanced.instanceMatrix.needsUpdate = true;

    // 5. Animated Microwave Qubit Control Pulse Rings + 18 Coax RF Packets
    const pulseSpeed = 0.22 + this.smPulse * 0.44;
    for (let i = 0; i < this.microwaveRings.length; i++) {
      const ring = this.microwaveRings[i];
      const u = (ring.phase + simTime * pulseSpeed) % 1.0; // 0 = 50K top, 1 = 15 mK QPU
      const y = 5.44 - u * 5.34;
      const r = sampleChandelierRadiusAtY(y) * (1.03 + 0.03 * Math.sin(simTime * 6.0 + i));
      ring.mesh.position.y = y;
      ring.mesh.scale.set(r, 1.0 + this.smPulse * 0.95, r);
      const env = Math.sin(u * Math.PI);
      ring.mat.opacity = (0.06 + this.smPulse * 0.86) * env;
    }

    for (let i = 0; i < this.coaxPackets.length; i++) {
      const pkt = this.coaxPackets[i];
      const u = (pkt.phaseOffset + simTime * (0.34 + this.smPulse * 0.65)) % 1.0;
      const y = 5.42 - u * 5.56;
      const r = sampleChandelierRadiusAtY(y) - 0.36;
      const ang = pkt.bundleAngle + Math.sin(u * Math.PI * 2) * 0.04;
      this.tmpPos.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
      const s = (0.42 + this.smPulse * 1.12) * Math.sin(u * Math.PI);
      this.tmpScale.set(s, s * 1.65, s);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.coaxPacketInstanced.setMatrixAt(i, this.tmpMat4);
    }
    this.coaxPacketInstanced.instanceMatrix.needsUpdate = true;

    // 6. Translucent Golden / Emerald MWPM Syndrome Correction Arcs + Amber Anomaly Rings
    for (let i = 0; i < this.syndromeArcMats.length; i++) {
      const flash = 0.62 + 0.38 * Math.sin(simTime * 5.2 + i * 1.15);
      this.syndromeArcMats[i].opacity = (0.06 + this.smArc * 0.78) * flash;
    }

    for (let i = 0; i < this.anomalySlots.length; i++) {
      const slot = this.anomalySlots[i];
      const beat = 0.5 + 0.5 * Math.sin(simTime * 6.5 + slot.phase);
      const s = this.smAnomaly * (0.65 + 0.55 * beat);
      this.tmpPos.set(slot.x, 0.24 + 0.08 * beat, slot.z);
      this.tmpScale.set(s, s, s);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.anomalyInstanced.setMatrixAt(i, this.tmpMat4);
    }
    this.anomalyInstanced.instanceMatrix.needsUpdate = true;

    // 7. Cryo-Shield Thermal Halo (Frosty Blue Helium Veil & Motes)
    for (let i = 0; i < this.cryoHaloRings.length; i++) {
      const hr = this.cryoHaloRings[i];
      const settle = Math.sin(simTime * 1.8 - i * 0.7);
      hr.mesh.position.y = hr.baseY + settle * 0.09 * this.smCryo;
      const rScale = hr.baseR * (1.0 + 0.025 * settle * this.smCryo);
      hr.mesh.scale.set(rScale, 1.0, rScale);
      hr.mat.opacity = (0.05 + this.smCryo * 0.66) * (0.78 + 0.22 * Math.cos(simTime * 2.0 + i));
    }
    this.cryoVeilMat.opacity = 0.008 + this.smCryo * 0.036;

    for (let i = 0; i < this.cryoMotes.length; i++) {
      const m = this.cryoMotes[i];
      const u = (m.phaseOffset + simTime * m.speed) % 1.0;
      const y = 5.45 - u * 4.45;
      const r = sampleChandelierRadiusAtY(y) + 0.24 + m.radiusBias;
      const ang = m.angle + simTime * 0.28;
      this.tmpPos.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
      const s = (0.28 + this.smCryo * 0.85) * Math.sin(u * Math.PI);
      this.tmpScale.set(s, s, s);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.cryoMoteInstanced.setMatrixAt(i, this.tmpMat4);
    }
    this.cryoMoteInstanced.instanceMatrix.needsUpdate = true;

    // 8. Emerald Logical Qubit Lock Crown & Base Ring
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
