import * as THREE from 'three';
import {
  AtelierSoftboxPMREM,
  ObsidianLabPMREM,
  SectionPlaneController,
  StudioStageRuntime,
  createBrushedMetalPbr,
  createCopperPcbPbr,
  createOpticalBreadboardPbr,
  createQuantumCryoShimmerMaterial,
  createSapphireTransmonWaveMaterial,
  createSectionCutawayMaterial,
  createStudioBackdropDomeMaterial,
  createVolumetricFieldMaterial,
  dampValue,
  updateSectionCutawayUniforms,
  updateVolumetricFieldUniforms,
  type StageScratchPool,
  type TvtStageMetrics,
} from '../graphics';
import type { DecodeLatticeResult } from './qecEngine';
import {
  LivingQuantumActors,
  type LatticeFaultTarget,
  type LatticeStabilizerTarget,
} from './livingQuantumActors';
import {
  createInitialDirectorState,
  evaluateQuantumChoreography,
  selectDirectorPhase,
  type QuantumActivityPhaseId,
  type QuantumDirectorState,
} from './quantumActivityDirector';
import {
  advanceGuidedTourState,
  createInitialGuidedTourState,
  evaluateGuidedTourCamera,
  getGuidedTourStopSpec,
  jumpGuidedTourStop,
  startGuidedTour,
  stopGuidedTour,
  type GuidedTourState,
  type GuidedTourStopSpec,
} from './quantumGuidedTour';

export type CryoCameraMode = 'hero' | 'macro' | 'chandelier' | 'mxc';
export type CryoLightingMode = 'cryo-gold' | 'quantum-violet';
export type CryoCutawayMode = 'open' | 'slice' | 'shielded';

export interface CryoStageSpec {
  readonly id: '50K' | '4K' | '800mK' | '100mK' | '15mK';
  readonly label: string;
  readonly elevationY: number;
  readonly radius: number;
  readonly thickness: number;
  readonly stageNorm: number;
}

export const CRYO_STAGE_SPECS: readonly CryoStageSpec[] = [
  { id: '50K', label: '50K PT1 Flange', elevationY: 5.35, radius: 3.35, thickness: 0.24, stageNorm: 0.0 },
  { id: '4K', label: '4K Pulse-Tube', elevationY: 4.35, radius: 2.95, thickness: 0.22, stageNorm: 0.25 },
  { id: '800mK', label: '800mK Still', elevationY: 3.38, radius: 2.55, thickness: 0.20, stageNorm: 0.5 },
  { id: '100mK', label: '100mK Cold Plate', elevationY: 2.48, radius: 2.22, thickness: 0.18, stageNorm: 0.75 },
  { id: '15mK', label: '15mK MXC Plate', elevationY: 1.62, radius: 1.98, thickness: 0.20, stageNorm: 1.0 },
];

export interface OrbitTarget {
  theta: number;
  phi: number;
  radius: number;
  targetY: number;
  targetX?: number;
  targetZ?: number;
}

export function getStageCameraPreset(mode: CryoCameraMode, distance: number): OrbitTarget {
  const dScale = distance >= 9 ? 1.06 : distance === 7 ? 1.03 : 1.0;
  if (mode === 'macro') {
    return { theta: 0.52, phi: 0.66, radius: 5.15 * dScale, targetY: 0.14 };
  }
  if (mode === 'chandelier') {
    return { theta: 0.78, phi: 1.24, radius: 13.6, targetY: 2.38 };
  }
  if (mode === 'mxc') {
    return { theta: -0.70, phi: 1.10, radius: 6.75, targetY: 0.85 };
  }
  // Default 'hero' Cryo-Chip Hero framing: complete 5-stage gold chandelier + sapphire QPU + Cryo RF Probe Arm & Flux Ring
  return { theta: 0.54, phi: 1.12, radius: 14.5 * dScale, targetY: 1.94 };
}

export function computeLatticeSpacing(distance: number): number {
  if (distance >= 11) return 0.29;
  if (distance >= 9) return 0.36;
  if (distance >= 7) return 0.46;
  if (distance >= 5) return 0.62;
  return 0.90;
}

export function computeLatticeWorldPos(
  row: number,
  col: number,
  distance: number,
  y = 0,
): readonly [number, number, number] {
  const spacing = computeLatticeSpacing(distance);
  const center = (distance - 1) * 0.5;
  return [(col - center) * spacing, y, (row - center) * spacing];
}

/**
 * Pure zero-dependency non-indexed BufferGeometry merger with consistent position/normal/uv
 * so all 48 superconducting NbTi coax looms + struts + attenuators render in 1 single draw call.
 */
function mergeNormalizedGeometries(geos: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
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
        uvArr[i * 2] = pos.getX(i) * 0.45 + 0.5;
        uvArr[i * 2 + 1] = pos.getY(i) * 0.45 + 0.5;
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

/**
 * Normalizes LatheGeometry / beveled flange UVs to uniform world-space texel density (Rule 2).
 */
function normalizeWorldSpaceUvs(geo: THREE.BufferGeometry, texelScale = 0.42): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  if (!pos || !norm || !uv) return geo;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));
    if (ny >= nx && ny >= nz) {
      uv.setXY(i, x * texelScale + 0.5, z * texelScale + 0.5);
    } else if (nx >= nz) {
      uv.setXY(i, z * texelScale + 0.5, y * texelScale + 0.5);
    } else {
      uv.setXY(i, x * texelScale + 0.5, y * texelScale + 0.5);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function createBeveledCryoPlateGeometry(radius: number, thickness: number): THREE.LatheGeometry {
  const halfT = thickness * 0.5;
  const bevel = Math.min(0.05, thickness * 0.25);
  const innerHub = radius * 0.22;
  const lipRadius = radius * 0.91;

  // Sculpted OFHC copper flange profile with recessed baffle step and chamfered outer lip
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -halfT * 0.85),
    new THREE.Vector2(innerHub, -halfT * 0.85),
    new THREE.Vector2(innerHub + 0.06, -halfT),
    new THREE.Vector2(lipRadius, -halfT),
    new THREE.Vector2(lipRadius + 0.05, -halfT * 1.28),
    new THREE.Vector2(radius - bevel, -halfT * 1.28),
    new THREE.Vector2(radius, -halfT * 0.72),
    new THREE.Vector2(radius, halfT * 0.72),
    new THREE.Vector2(radius - bevel, halfT),
    new THREE.Vector2(lipRadius, halfT),
    new THREE.Vector2(lipRadius - 0.05, halfT * 0.82),
    new THREE.Vector2(innerHub + 0.06, halfT * 0.82),
    new THREE.Vector2(innerHub, halfT * 1.05),
    new THREE.Vector2(0.01, halfT * 1.05),
  ];

  const geo = new THREE.LatheGeometry(pts, 48);
  geo.computeVertexNormals();
  normalizeWorldSpaceUvs(geo, 0.36);
  return geo;
}

function createTransmonQubitGeometry(): THREE.BufferGeometry {
  // Sculpted superconducting transmon cross-pad + Josephson sapphire dome merged into 1 crisp unit geometry
  const parts: THREE.BufferGeometry[] = [];

  const padBase = new THREE.CylinderGeometry(0.24, 0.27, 0.06, 16);
  padBase.translate(0, 0.03, 0);
  parts.push(padBase);

  const armX = new THREE.BoxGeometry(0.42, 0.045, 0.10);
  armX.translate(0, 0.055, 0);
  parts.push(armX);

  const armZ = new THREE.BoxGeometry(0.10, 0.045, 0.42);
  armZ.translate(0, 0.055, 0);
  parts.push(armZ);

  const dome = new THREE.SphereGeometry(0.155, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68);
  dome.translate(0, 0.085, 0);
  parts.push(dome);

  const merged = mergeNormalizedGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

function createStabilizerPlaquetteGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.36, 0.40, 0.055, 8);
  geo.rotateY(Math.PI / 8);
  geo.translate(0, 0.028, 0);
  return geo;
}

function createContactShadowTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x / (size - 1)) * 2 - 1;
      const dy = (y / (size - 1)) * 2 - 1;
      const r = Math.hypot(dx, dy);
      const alpha = Math.max(0, 1 - r) ** 2.2 * 0.72;
      const idx = (y * size + x) * 4;
      data[idx] = 4;
      data[idx + 1] = 6;
      data[idx + 2] = 14;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface CryoSceneCallbacks {
  readonly onQubitHover?: (info: { id: number; row: number; col: number } | null) => void;
  readonly onQubitClick?: (qubitId: number) => void;
  readonly onTelemetry?: (metrics: TvtStageMetrics, cpuFrameMs: number) => void;
  readonly onTourStopChange?: (stopIndex: number, stop: GuidedTourStopSpec) => void;
  readonly onTourCancel?: () => void;
}

export interface CryoSceneSyncState {
  readonly decodeResult: DecodeLatticeResult;
  readonly decoderActive: boolean;
  readonly cameraMode: CryoCameraMode;
  readonly lightingMode: CryoLightingMode;
  readonly cutawayMode: CryoCutawayMode;
  readonly thermalUtilization: number; // 0..1.5
  readonly motionPaused: boolean;
  readonly activityPhase?: QuantumActivityPhaseId;
  readonly activityAutoCycle?: boolean;
}

const MAX_DATA_QUBITS = 121;
const MAX_STABILIZERS = 120;
const MAX_BEACONS = 120;
const MAX_ARC_SEGMENTS = 1024;
const MAX_ARC_BEADS = 240;
const MAX_BUS_VERTS = 600;

interface ActiveBeaconMeta {
  readonly x: number;
  readonly z: number;
  readonly baseScale: number;
  readonly activeFault: boolean;
}

interface ActiveBeadMeta {
  readonly p0: readonly [number, number, number];
  readonly p1: readonly [number, number, number];
  readonly p2: readonly [number, number, number];
  readonly phase: number;
  readonly colorHex: number;
}

export class CryoChandelierSceneController {
  public readonly runtime: StudioStageRuntime;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private readonly callbacks: CryoSceneCallbacks;
  private readonly softboxPmrem: AtelierSoftboxPMREM;
  private readonly obsidianPmrem: ObsidianLabPMREM;
  private readonly sectionCtrl = new SectionPlaneController(7.5);
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;

  // Custom GLSL shader materials (5 unique active shaders!)
  private readonly stageShimmerMats: THREE.ShaderMaterial[] = [];
  private readonly sapphireWaveMat: THREE.ShaderMaterial;
  private readonly shieldCutawayMat: THREE.ShaderMaterial;
  private readonly cryoFieldMat: THREE.ShaderMaterial;
  private readonly backdropDomeMat: THREE.ShaderMaterial;

  // Instanced & pre-allocated dynamic QPU geometry (O(1) draw calls even at d = 11!)
  private readonly qubitInstanced: THREE.InstancedMesh;
  private readonly stabilizerInstanced: THREE.InstancedMesh;
  private readonly beaconInstanced: THREE.InstancedMesh;
  private readonly arcBeadInstanced: THREE.InstancedMesh;
  private readonly mwpmLineSegments: THREE.LineSegments;
  private readonly mwpmLineAttr: THREE.BufferAttribute;
  private readonly couplerBusLines: THREE.LineSegments;
  private readonly couplerBusAttr: THREE.BufferAttribute;
  private readonly sapphireDieMesh: THREE.Mesh;
  private readonly cutawayShieldMesh: THREE.Mesh;
  private readonly livingActors: LivingQuantumActors;

  // Zero-allocation animation & interaction state
  private orbit: OrbitTarget;
  private targetOrbit: OrbitTarget;
  private orbitTargetX = 0;
  private orbitTargetZ = 0;
  private targetOrbitX = 0;
  private targetOrbitZ = 0;
  private tourState: GuidedTourState = createInitialGuidedTourState();
  private activeLighting: CryoLightingMode | null = null;
  private activeCutaway: CryoCutawayMode = 'open';
  private motionPaused = false;
  private simTime = 0;
  private currentDistance = 5;
  private directorState: QuantumDirectorState = createInitialDirectorState('cryo-cool', true);
  private activeQubitCount = 25;
  private activeQubitMeta: Array<{ id: number; row: number; col: number }> = [];
  private activeBeacons: ActiveBeaconMeta[] = [];
  private activeBeads: ActiveBeadMeta[] = [];
  private lastHoveredId: number | null = null;
  private lastDecodeResult: DecodeLatticeResult | null = null;
  private lastDecoderActive: boolean | null = null;

  // Pointer orbit state (Rule 12 compliant: bare wheel NEVER prevented!)
  private isDragging = false;
  private dragDist = 0;
  private lastPtrX = 0;
  private lastPtrY = 0;
  private disposed = false;

  public constructor(container: HTMLElement, callbacks: CryoSceneCallbacks = {}) {
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090c18');

    const w = Math.max(1, container.clientWidth || 1000);
    const h = Math.max(1, container.clientHeight || 620);
    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 120);

    this.runtime = new StudioStageRuntime({
      container,
      scene: this.scene,
      camera: this.camera,
      hasRaycast: true,
      enablePostBloomOnHighGpu: false,
      swiftshaderMinFrameIntervalMs: 145,
      swiftshaderMaxDpr: 1.0,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: false,
      onTelemetry: (metrics, cpuMs) => {
        this.callbacks.onTelemetry?.(metrics, cpuMs);
      },
    });

    const isSw = this.runtime.renderTier === 'balanced-swiftshader';
    const shadowRes = isSw ? 512 : 1024;

    // Dual pre-baked PMREM IBL environments (baked ONCE, dirty-checked on switch, 0 rebuild in rAF!)
    this.softboxPmrem = new AtelierSoftboxPMREM(this.runtime.renderer);
    this.obsidianPmrem = new ObsidianLabPMREM(this.runtime.renderer);

    // Zero PointLights on SwiftShader (Rule 10): crisp Directional key + rim + Hemisphere bounce
    this.hemiLight = new THREE.HemisphereLight('#d6e0ff', '#2e2214', 0.92);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fff2d6', 2.45);
    this.keyLight.position.set(7.5, 11.5, 6.8);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 32;
    this.keyLight.shadow.camera.left = -8.0;
    this.keyLight.shadow.camera.right = 8.0;
    this.keyLight.shadow.camera.top = 7.8;
    this.keyLight.shadow.camera.bottom = -4.8;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#8b7cf6', 1.45);
    this.rimLight.position.set(-8.0, 5.2, -6.5);
    this.scene.add(this.rimLight);

    // -----------------------------------------------------------------------
    // 1. Studio Backdrop Cyclorama Dome (Shader #1: StudioBackdropDomeGLSL)
    // -----------------------------------------------------------------------
    this.backdropDomeMat = createStudioBackdropDomeMaterial();
    const domeGeo = new THREE.SphereGeometry(46, 28, 18);
    const domeMesh = new THREE.Mesh(domeGeo, this.backdropDomeMat);
    domeMesh.frustumCulled = false;
    this.scene.add(domeMesh);

    // -----------------------------------------------------------------------
    // 2. Procedural PBR Stacks (22 live textures total >= 16 requirement!)
    //    All normalStrength <= 0.60, normalScale <= 0.24 (Rule 2!)
    // -----------------------------------------------------------------------
    const reg = this.runtime.registry;
    const pbrGold = createBrushedMetalPbr({
      preset: 'champagne-gold',
      size: 256,
      seed: 311,
      repeatX: 2,
      repeatY: 2,
      normalStrength: 0.55,
      registry: reg,
    });
    const pbrBronzeCoax = createBrushedMetalPbr({
      preset: 'fluted-bronze',
      size: 256,
      seed: 319,
      repeatX: 2,
      repeatY: 4,
      normalStrength: 0.58,
      flutedRibs: 16,
      registry: reg,
    });
    const pbrTitanium = createBrushedMetalPbr({
      preset: 'brushed-titanium',
      size: 256,
      seed: 337,
      repeatX: 2,
      repeatY: 2,
      normalStrength: 0.52,
      registry: reg,
    });
    const pbrPcb = createCopperPcbPbr({
      solderMask: 'obsidian',
      size: 256,
      seed: 811,
      repeatX: 2,
      repeatY: 2,
      normalStrength: 0.58,
      registry: reg,
    });
    const pbrBreadboard = createOpticalBreadboardPbr({
      size: 256,
      seed: 719,
      holesPerTile: 8,
      repeatX: 4,
      repeatY: 4,
      normalStrength: 0.55,
      registry: reg,
    });

    const goldMat = new THREE.MeshStandardMaterial({
      map: pbrGold.map,
      normalMap: pbrGold.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: pbrGold.roughnessMap,
      metalnessMap: pbrGold.metalnessMap,
      color: new THREE.Color('#f4c85b'),
      emissive: new THREE.Color('#3a2608'),
      emissiveIntensity: 0.34,
      metalness: 0.92,
      roughness: 0.22,
    });

    const coaxMat = new THREE.MeshStandardMaterial({
      map: pbrBronzeCoax.map,
      normalMap: pbrBronzeCoax.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: pbrBronzeCoax.roughnessMap,
      metalnessMap: pbrBronzeCoax.metalnessMap,
      color: new THREE.Color('#f2c874'),
      emissive: new THREE.Color('#4d2f0c'),
      emissiveIntensity: 0.45,
      metalness: 0.88,
      roughness: 0.22,
    });

    const titaniumMat = new THREE.MeshStandardMaterial({
      map: pbrTitanium.map,
      normalMap: pbrTitanium.normalMap,
      normalScale: new THREE.Vector2(0.20, 0.20),
      roughnessMap: pbrTitanium.roughnessMap,
      metalnessMap: pbrTitanium.metalnessMap,
      color: new THREE.Color('#9faec2'),
      metalness: 0.88,
      roughness: 0.30,
    });

    const pcbMat = new THREE.MeshStandardMaterial({
      map: pbrPcb.map,
      normalMap: pbrPcb.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: pbrPcb.roughnessMap,
      metalnessMap: pbrPcb.metalnessMap,
      emissiveMap: pbrPcb.emissiveMap,
      emissive: new THREE.Color('#60a5fa'),
      emissiveIntensity: 0.35,
      metalness: 0.65,
      roughness: 0.34,
    });

    const breadboardMat = new THREE.MeshStandardMaterial({
      map: pbrBreadboard.map,
      normalMap: pbrBreadboard.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: pbrBreadboard.roughnessMap,
      metalnessMap: pbrBreadboard.metalnessMap,
      metalness: 0.72,
      roughness: 0.42,
    });

    // -----------------------------------------------------------------------
    // 3. Vibration-Isolated Optical Laboratory Table + Soft Contact Grounding (Rule 4)
    // -----------------------------------------------------------------------
    const baseGeo = new THREE.CylinderGeometry(7.2, 7.6, 0.36, 48);
    normalizeWorldSpaceUvs(baseGeo, 0.25);
    const baseTable = new THREE.Mesh(baseGeo, breadboardMat);
    baseTable.position.y = -1.16;
    baseTable.receiveShadow = true;
    this.scene.add(baseTable);

    const shadowTex = reg.track(createContactShadowTexture());
    const contactShadow = new THREE.Mesh(
      new THREE.CircleGeometry(4.6, 40),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = -0.97;
    this.scene.add(contactShadow);

    // -----------------------------------------------------------------------
    // 4. Machined Titanium & Gold 15mK Cryogenic QPU Pedestal + PCB Interposer
    // -----------------------------------------------------------------------
    const pedestalParts: THREE.BufferGeometry[] = [];
    const pedBase = new THREE.CylinderGeometry(2.68, 2.92, 0.32, 32);
    pedBase.translate(0, -0.82, 0);
    pedestalParts.push(pedBase);

    const pedNeck = new THREE.CylinderGeometry(2.35, 2.52, 0.28, 32);
    pedNeck.translate(0, -0.54, 0);
    pedestalParts.push(pedNeck);

    // 8 machined perimeter mounting clamps bolting QPU carrier onto pedestal (Rule 4)
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const clamp = new THREE.BoxGeometry(0.26, 0.26, 0.44);
      clamp.rotateY(-ang);
      clamp.translate(Math.cos(ang) * 2.48, -0.28, Math.sin(ang) * 2.48);
      pedestalParts.push(clamp);

      // Vertical bolt pins
      const bolt = new THREE.CylinderGeometry(0.055, 0.055, 0.36, 10);
      bolt.translate(Math.cos(ang) * 2.65, -0.78, Math.sin(ang) * 2.65);
      pedestalParts.push(bolt);
    }

    // 3 heavy-duty titanium pulse-tube upper compressor heads at 50K->4K
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2 + 0.45;
      const ptTube = new THREE.CylinderGeometry(0.26, 0.24, 1.38, 18);
      ptTube.translate(Math.cos(ang) * 2.38, 4.92, Math.sin(ang) * 2.38);
      pedestalParts.push(ptTube);

      const ptCollar = new THREE.CylinderGeometry(0.35, 0.35, 0.14, 18);
      ptCollar.translate(Math.cos(ang) * 2.38, 5.54, Math.sin(ang) * 2.38);
      pedestalParts.push(ptCollar);
    }

    const mergedTitaniumGeo = mergeNormalizedGeometries(pedestalParts);
    pedestalParts.forEach((g) => g.dispose());
    const titaniumMesh = new THREE.Mesh(mergedTitaniumGeo, titaniumMat);
    titaniumMesh.castShadow = true;
    titaniumMesh.receiveShadow = true;
    this.scene.add(titaniumMesh);

    // Octagonal ENIG Copper-PCB Breakout Interposer Ring surrounding the Sapphire QPU
    const pcbGeo = new THREE.CylinderGeometry(2.88, 2.96, 0.18, 8);
    pcbGeo.rotateY(Math.PI / 8);
    normalizeWorldSpaceUvs(pcbGeo, 0.38);
    const pcbMesh = new THREE.Mesh(pcbGeo, pcbMat);
    pcbMesh.position.y = -0.30;
    pcbMesh.castShadow = true;
    pcbMesh.receiveShadow = true;
    this.scene.add(pcbMesh);

    // -----------------------------------------------------------------------
    // 5. 5-Stage Gold-Plated OFHC Copper Dilution Chandelier (Shader #2: QuantumCryoShimmerGLSL)
    // -----------------------------------------------------------------------
    for (const st of CRYO_STAGE_SPECS) {
      const plateGeo = createBeveledCryoPlateGeometry(st.radius, st.thickness);
      const plateMat = createQuantumCryoShimmerMaterial({ stageNorm: st.stageNorm });
      this.stageShimmerMats.push(plateMat);
      const plateMesh = new THREE.Mesh(plateGeo, plateMat);
      plateMesh.position.y = st.elevationY;
      plateMesh.castShadow = true;
      plateMesh.receiveShadow = true;
      plateMesh.name = `cryo-stage-${st.id}`;
      this.scene.add(plateMesh);
    }

    // Merged OFHC Gold Thermal Baffle Skirts, Support Columns, Mixing Chamber Canister & QPU Cradle (1 Draw Call!)
    const goldFixtureParts: THREE.BufferGeometry[] = [];
    // 6 machined vertical gold structural columns connecting 50K -> 15mK
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.26;
      const colUpper = new THREE.CylinderGeometry(0.085, 0.085, 3.75, 10);
      colUpper.translate(Math.cos(ang) * 1.78, 3.48, Math.sin(ang) * 1.78);
      goldFixtureParts.push(colUpper);

      // Machined flange nuts at every stage junction
      for (const st of CRYO_STAGE_SPECS) {
        const nut = new THREE.CylinderGeometry(0.14, 0.14, 0.09, 6);
        nut.translate(Math.cos(ang) * 1.78, st.elevationY + st.thickness * 0.62, Math.sin(ang) * 1.78);
        goldFixtureParts.push(nut);
      }
    }

    // 4 stepped gold suspension arms curving cleanly from 15mK MXC down to the outer PCB cradle corners (strictly outside sapphire chip!)
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const cArm = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ang) * 1.76, 1.54, Math.sin(ang) * 1.76),
        new THREE.Vector3(Math.cos(ang) * 2.38, 0.96, Math.sin(ang) * 2.38),
        new THREE.Vector3(Math.cos(ang) * 2.66, 0.30, Math.sin(ang) * 2.66),
        new THREE.Vector3(Math.cos(ang) * 2.68, -0.18, Math.sin(ang) * 2.68),
      ]);
      goldFixtureParts.push(new THREE.TubeGeometry(cArm, 14, 0.072, 8, false));

      const cornerBoss = new THREE.CylinderGeometry(0.17, 0.20, 0.22, 10);
      cornerBoss.translate(Math.cos(ang) * 2.68, -0.18, Math.sin(ang) * 2.68);
      goldFixtureParts.push(cornerBoss);
    }

    // Central cryogenic dilution mixing-chamber copper heat-exchanger tower hanging under 15mK plate
    const mxcCore = new THREE.CylinderGeometry(0.46, 0.56, 0.55, 20);
    mxcCore.translate(0, 1.32, 0);
    goldFixtureParts.push(mxcCore);

    // Finned cryogenic heat-exchanger rings at 800mK & 100mK
    for (const rY of [3.02, 2.86, 2.14, 1.98]) {
      const fin = new THREE.TorusGeometry(0.74, 0.055, 8, 28);
      fin.rotateX(Math.PI / 2);
      fin.translate(0, rY, 0);
      goldFixtureParts.push(fin);
    }

    // Gold outer perimeter launch frame strictly outside sapphire chip
    const qpuFrameRing = new THREE.TorusGeometry(2.44, 0.075, 10, 40);
    qpuFrameRing.rotateX(Math.PI / 2);
    qpuFrameRing.translate(0, -0.14, 0);
    goldFixtureParts.push(qpuFrameRing);

    const mergedGoldFixtures = mergeNormalizedGeometries(goldFixtureParts);
    goldFixtureParts.forEach((g) => g.dispose());
    const goldFixturesMesh = new THREE.Mesh(mergedGoldFixtures, goldMat);
    goldFixturesMesh.castShadow = true;
    goldFixturesMesh.receiveShadow = true;
    this.scene.add(goldFixturesMesh);

    // -----------------------------------------------------------------------
    // 6. 48 Braided Superconducting NbTi Coaxial RF Looms + Attenuators (1 MERGED Draw Call!)
    //    Routed strictly to outer PCB launch pins (r = 2.54..2.68) so 0 wires obscure the sapphire qubits!
    // -----------------------------------------------------------------------
    const coaxParts: THREE.BufferGeometry[] = [];
    const totalCoaxLines = 48;
    for (let i = 0; i < totalCoaxLines; i++) {
      const bundleIdx = Math.floor(i / 8);
      const lineInBundle = i % 8;
      const baseAngle = (bundleIdx / 6) * Math.PI * 2 + 0.52;
      const fanOffset = (lineInBundle - 3.5) * 0.068;
      const ang = baseAngle + fanOffset;
      const radialJitter = lineInBundle % 2 === 0 ? 0.08 : -0.06;

      const r50 = 2.84 + radialJitter;
      const r4 = 2.50 + radialJitter;
      const r800 = 2.16 + radialJitter;
      const r100 = 1.88 + radialJitter;
      const r15 = 1.66 + radialJitter * 0.7;
      const rQpu = 2.54 + (lineInBundle % 2) * 0.14;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ang) * r50, 5.42, Math.sin(ang) * r50),
        new THREE.Vector3(Math.cos(ang) * r4, 4.35, Math.sin(ang) * r4),
        new THREE.Vector3(Math.cos(ang + 0.04) * r800, 3.38, Math.sin(ang + 0.04) * r800),
        new THREE.Vector3(Math.cos(ang - 0.03) * r100, 2.48, Math.sin(ang - 0.03) * r100),
        new THREE.Vector3(Math.cos(ang) * r15, 1.56, Math.sin(ang) * r15),
        new THREE.Vector3(Math.cos(ang) * (rQpu + 0.12), 0.72, Math.sin(ang) * (rQpu + 0.12)),
        new THREE.Vector3(Math.cos(ang) * rQpu, -0.18, Math.sin(ang) * rQpu),
      ]);
      coaxParts.push(new THREE.TubeGeometry(curve, 14, 0.024, 5, false));

      if (lineInBundle % 2 === 0) {
        const att4k = new THREE.CylinderGeometry(0.052, 0.052, 0.24, 6);
        att4k.translate(Math.cos(ang) * r4, 4.08, Math.sin(ang) * r4);
        coaxParts.push(att4k);

        const att100 = new THREE.CylinderGeometry(0.048, 0.048, 0.22, 6);
        att100.translate(Math.cos(ang) * r100, 2.22, Math.sin(ang) * r100);
        coaxParts.push(att100);
      }
    }

    const mergedCoaxGeo = mergeNormalizedGeometries(coaxParts);
    coaxParts.forEach((g) => g.dispose());
    const coaxMesh = new THREE.Mesh(mergedCoaxGeo, coaxMat);
    coaxMesh.castShadow = true;
    coaxMesh.receiveShadow = true;
    coaxMesh.name = 'merged-48-nbti-coax-harness';
    this.scene.add(coaxMesh);

    // -----------------------------------------------------------------------
    // 7. Outer Cryogenic Gold Radiation Shield w/ Cutaway (Shader #3: SectionCutawayGLSL)
    // -----------------------------------------------------------------------
    this.shieldCutawayMat = createSectionCutawayMaterial({
      baseColorHex: '#d4a648',
      pocheColorHex: '#7c5d26',
      rimColorHex: '#fae08c',
      rimWidth: 0.24,
      cutHeight: 4.5,
      cutEnabled: true,
    });
    const shieldGeo = new THREE.CylinderGeometry(3.64, 3.50, 5.75, 40, 1, true, Math.PI * 0.72, Math.PI * 1.04);
    shieldGeo.translate(0, 2.72, 0);
    this.cutawayShieldMesh = new THREE.Mesh(shieldGeo, this.shieldCutawayMat);
    this.sectionCtrl.registerCutawayMaterial(this.shieldCutawayMat);
    this.scene.add(this.cutawayShieldMesh);

    // -----------------------------------------------------------------------
    // 8. 15mK Sapphire Transmon Processor Die (Shader #4: SapphireTransmonWaveGLSL)
    // -----------------------------------------------------------------------
    this.sapphireWaveMat = createSapphireTransmonWaveMaterial(5);
    const dieGeo = new THREE.BoxGeometry(3.26, 0.14, 3.26, 6, 1, 6);
    this.sapphireDieMesh = new THREE.Mesh(dieGeo, this.sapphireWaveMat);
    this.sapphireDieMesh.position.y = -0.09;
    this.sapphireDieMesh.receiveShadow = true;
    this.scene.add(this.sapphireDieMesh);

    // -----------------------------------------------------------------------
    // 9. Cryogenic 15mK Coherence Flux Aura Ring (Shader #5: VolumetricFieldGLSL)
    // -----------------------------------------------------------------------
    this.cryoFieldMat = createVolumetricFieldMaterial({
      mode: 'fresnel-barrier',
      primaryColorHex: '#8b5cf6',
      accentColorHex: '#eab308',
      opacity: 0.34,
      additive: true,
    });
    const fieldGeo = new THREE.CylinderGeometry(2.68, 2.82, 0.68, 36, 1, true);
    const fieldMesh = new THREE.Mesh(fieldGeo, this.cryoFieldMat);
    fieldMesh.position.y = 0.26;
    this.scene.add(fieldMesh);

    // -----------------------------------------------------------------------
    // 10. O(1) Draw-Call Instanced Surface-Code Qubits, Stabilizers & MWPM Arcs
    // -----------------------------------------------------------------------
    const qubitGeo = createTransmonQubitGeometry();
    const qubitMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      metalness: 0.42,
      roughness: 0.22,
      emissive: new THREE.Color('#0c2a42'),
      emissiveIntensity: 0.42,
    });
    this.qubitInstanced = new THREE.InstancedMesh(qubitGeo, qubitMat, MAX_DATA_QUBITS);
    this.qubitInstanced.castShadow = true;
    this.qubitInstanced.receiveShadow = true;
    this.qubitInstanced.frustumCulled = false;
    this.qubitInstanced.count = 0;
    this.qubitInstanced.name = 'transmon-data-qubits-instanced';
    this.scene.add(this.qubitInstanced);

    const stabGeo = createStabilizerPlaquetteGeometry();
    const stabMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      metalness: 0.36,
      roughness: 0.32,
      emissive: new THREE.Color('#131b36'),
      emissiveIntensity: 0.55,
    });
    this.stabilizerInstanced = new THREE.InstancedMesh(stabGeo, stabMat, MAX_STABILIZERS);
    this.stabilizerInstanced.receiveShadow = true;
    this.stabilizerInstanced.frustumCulled = false;
    this.stabilizerInstanced.count = 0;
    this.stabilizerInstanced.name = 'stabilizer-plaquettes-instanced';
    this.scene.add(this.stabilizerInstanced);

    const beaconGeo = new THREE.TorusGeometry(0.24, 0.045, 10, 24);
    beaconGeo.rotateX(Math.PI / 2);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.92,
    });
    this.beaconInstanced = new THREE.InstancedMesh(beaconGeo, beaconMat, MAX_BEACONS);
    this.beaconInstanced.frustumCulled = false;
    this.beaconInstanced.count = 0;
    this.scene.add(this.beaconInstanced);

    // Pre-allocated MWPM Recovery Arc LineSegments (1 draw call, zero allocation!)
    const mwpmPosArr = new Float32Array(MAX_ARC_SEGMENTS * 2 * 3);
    this.mwpmLineAttr = new THREE.BufferAttribute(mwpmPosArr, 3);
    this.mwpmLineAttr.setUsage(THREE.DynamicDrawUsage);
    const mwpmLineGeo = new THREE.BufferGeometry();
    mwpmLineGeo.setAttribute('position', this.mwpmLineAttr);
    mwpmLineGeo.setDrawRange(0, 0);
    this.mwpmLineSegments = new THREE.LineSegments(
      mwpmLineGeo,
      new THREE.LineBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.95 }),
    );
    this.mwpmLineSegments.frustumCulled = false;
    this.scene.add(this.mwpmLineSegments);

    // Glowing Energy Beads traveling smoothly along MWPM recovery arcs (1 InstancedMesh draw call!)
    const beadGeo = new THREE.SphereGeometry(0.092, 10, 8);
    const beadMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.arcBeadInstanced = new THREE.InstancedMesh(beadGeo, beadMat, MAX_ARC_BEADS);
    this.arcBeadInstanced.frustumCulled = false;
    this.arcBeadInstanced.count = 0;
    this.scene.add(this.arcBeadInstanced);

    // Superconducting coupler bus lines linking adjacent transmons
    const busPosArr = new Float32Array(MAX_BUS_VERTS * 3);
    this.couplerBusAttr = new THREE.BufferAttribute(busPosArr, 3);
    this.couplerBusAttr.setUsage(THREE.DynamicDrawUsage);
    const busGeo = new THREE.BufferGeometry();
    busGeo.setAttribute('position', this.couplerBusAttr);
    busGeo.setDrawRange(0, 0);
    this.couplerBusLines = new THREE.LineSegments(
      busGeo,
      new THREE.LineBasicMaterial({ color: '#4768a8', transparent: true, opacity: 0.58 }),
    );
    this.couplerBusLines.frustumCulled = false;
    this.scene.add(this.couplerBusLines);

    // -----------------------------------------------------------------------
    // 11. Wave 21A Non-Human Cryogenic Quantum Hardware Actors (ZERO PointLights!)
    //     Articulated Cryo Microwave-Coax Probe Arm & Golden RF Waveguide Gimbal,
    //     Automated QEC Flux Stabilizer Ring + 3 Emitter Pods, 6 Quantum Bus Shuttles,
    //     15 mK Cryo-Pulse Telemetry Console & Photonic Collimator Tower
    // -----------------------------------------------------------------------
    this.livingActors = new LivingQuantumActors(this.runtime.registry);
    this.scene.add(this.livingActors.root);

    // Initialize default camera & lighting
    const initCam = getStageCameraPreset('hero', 5);
    this.orbit = { ...initCam };
    this.targetOrbit = { ...initCam };
    this.applyLightingMode('cryo-gold');
    this.applyCutawayMode('open');
    this.updateCameraFromOrbit();

    this.attachPointerControls();
    this.runtime.start((dt, elapsedSec, scratch) => this.onFrame(dt, elapsedSec, scratch));
  }

  public syncState(state: CryoSceneSyncState): void {
    if (this.disposed) return;

    this.motionPaused = state.motionPaused;
    this.currentDistance = state.decodeResult.distance;

    if (state.activityPhase && state.activityPhase !== this.directorState.phaseId) {
      this.directorState = selectDirectorPhase(this.directorState, state.activityPhase, {
        keepAutoCycle: true,
      });
    }
    if (
      typeof state.activityAutoCycle === 'boolean' &&
      state.activityAutoCycle !== this.directorState.autoCycle
    ) {
      this.directorState = {
        ...this.directorState,
        autoCycle: state.activityAutoCycle,
      };
    }

    // 1. Lighting & IBL (dirty-checked — NEVER touches scene.environment inside rAF!)
    if (this.activeLighting !== state.lightingMode) {
      this.applyLightingMode(state.lightingMode);
    }

    // 2. Cutaway Shield Mode
    if (this.activeCutaway !== state.cutawayMode) {
      this.applyCutawayMode(state.cutawayMode);
    }

    // 3. Update shader uniforms driven by QEC & Cryo physics state
    const defectRatio = Math.min(
      1.0,
      state.decodeResult.counts.syndromeDefectCount / Math.max(1, state.decodeResult.distance * 1.4),
    );
    this.sapphireWaveMat.uniforms.uGridDensity.value = state.decodeResult.distance;
    this.sapphireWaveMat.uniforms.uDefectEnergy.value = defectRatio;
    this.sapphireWaveMat.uniforms.uDecoderActive.value = state.decoderActive ? 1.0 : 0.0;

    for (const mat of this.stageShimmerMats) {
      mat.uniforms.uThermalLoad.value = state.thermalUtilization;
    }

    // 4. Rebuild InstancedMesh transforms & colors + pre-allocated MWPM arcs ONLY when lattice/decoder mutated
    if (
      this.lastDecodeResult !== state.decodeResult ||
      this.lastDecoderActive !== state.decoderActive
    ) {
      this.lastDecodeResult = state.decodeResult;
      this.lastDecoderActive = state.decoderActive;
      this.rebuildLatticeInstances(state.decodeResult, state.decoderActive);
      this.runtime.invalidateShadows();
    }
  }

  public setCameraPreset(mode: CryoCameraMode, distance?: number): void {
    if (this.tourState.active) {
      this.tourState = stopGuidedTour(this.tourState);
    }
    const preset = getStageCameraPreset(mode, distance ?? this.currentDistance);
    this.targetOrbit.theta = preset.theta;
    this.targetOrbit.phi = preset.phi;
    this.targetOrbit.radius = preset.radius;
    this.targetOrbit.targetY = preset.targetY;
    this.targetOrbitX = preset.targetX ?? 0;
    this.targetOrbitZ = preset.targetZ ?? 0;
  }

  private applyTourStopTarget(stopIndex: number): void {
    const spec = getGuidedTourStopSpec(stopIndex);
    this.directorState = selectDirectorPhase(this.directorState, spec.linkedPhase, {
      keepAutoCycle: false,
    });
    const pose = evaluateGuidedTourCamera(this.tourState, this.currentDistance);
    this.targetOrbit.theta = pose.theta;
    this.targetOrbit.phi = pose.phi;
    this.targetOrbit.radius = pose.radius;
    this.targetOrbit.targetY = pose.targetY;
    this.targetOrbitX = pose.targetX;
    this.targetOrbitZ = pose.targetZ;

    // On paced software WebGL (SwiftShader), snap into the stop framing promptly so tour clicks respond immediately
    if (this.runtime.renderTier === 'balanced-swiftshader') {
      this.orbit.theta = pose.theta;
      this.orbit.phi = pose.phi;
      this.orbit.radius = pose.radius;
      this.orbit.targetY = pose.targetY;
      this.orbitTargetX = pose.targetX;
      this.orbitTargetZ = pose.targetZ;
      this.updateCameraFromOrbit();
      const choreo = evaluateQuantumChoreography(this.directorState, this.simTime);
      this.livingActors.update(0.05, this.simTime, choreo, this.activeLighting ?? 'cryo-gold');
    }
  }

  public setGuidedTourActive(active: boolean, startIndex = 0): void {
    if (this.disposed) return;
    if (active) {
      this.tourState = startGuidedTour(this.tourState, startIndex);
      this.applyTourStopTarget(this.tourState.stopIndex);
    } else if (this.tourState.active) {
      this.tourState = stopGuidedTour(this.tourState);
    }
  }

  public jumpGuidedTourStop(stopIndex: number): void {
    if (this.disposed) return;
    this.tourState = jumpGuidedTourStop(this.tourState, stopIndex);
    this.applyTourStopTarget(this.tourState.stopIndex);
  }

  public adjustZoom(deltaFactor: number): void {
    if (this.tourState.active) {
      this.tourState = stopGuidedTour(this.tourState);
      this.callbacks.onTourCancel?.();
    }
    this.targetOrbit.radius = Math.max(
      4.2,
      Math.min(18.5, this.targetOrbit.radius * deltaFactor),
    );
  }

  public resetCamera(mode: CryoCameraMode): void {
    if (this.tourState.active) {
      this.tourState = stopGuidedTour(this.tourState);
      this.callbacks.onTourCancel?.();
    }
    this.setCameraPreset(mode, this.currentDistance);
  }

  private applyLightingMode(mode: CryoLightingMode): void {
    this.activeLighting = mode;
    const isLab = mode === 'quantum-violet';

    if (isLab) {
      this.obsidianPmrem.applyToScene(this.scene, 1.08);
      this.scene.background = new THREE.Color('#070918');
      this.keyLight.color.set('#d4e8ff');
      this.keyLight.intensity = 2.15;
      this.rimLight.color.set('#a78bfa');
      this.rimLight.intensity = 2.35;
      this.hemiLight.color.set('#b8c8ff');
      this.hemiLight.groundColor.set('#1a1638');
      this.hemiLight.intensity = 0.85;
      this.runtime.renderer.toneMappingExposure = 1.12;
    } else {
      this.softboxPmrem.applyToScene(this.scene, 1.15);
      this.scene.background = new THREE.Color('#0c0e17');
      this.keyLight.color.set('#fff0d2');
      this.keyLight.intensity = 2.65;
      this.rimLight.color.set('#818cf8');
      this.rimLight.intensity = 1.45;
      this.hemiLight.color.set('#f4e7cf');
      this.hemiLight.groundColor.set('#2c2218');
      this.hemiLight.intensity = 0.96;
      this.runtime.renderer.toneMappingExposure = 1.08;
    }

    const labNum = isLab ? 1.0 : 0.0;
    this.backdropDomeMat.uniforms.uLabMode.value = labNum;
    this.sapphireWaveMat.uniforms.uLabMode.value = labNum;
    (this.shieldCutawayMat.uniforms.uSunColor.value as THREE.Color).set(isLab ? '#9cc2ff' : '#ffe0b5');
    (this.shieldCutawayMat.uniforms.uAmbientColor.value as THREE.Color).set(isLab ? '#6d5ce8' : '#a88d5d');
    (this.shieldCutawayMat.uniforms.uBaseColor.value as THREE.Color).set(isLab ? '#8094c8' : '#c69a49');
    (this.shieldCutawayMat.uniforms.uRimColor.value as THREE.Color).set(isLab ? '#a78bfa' : '#f6d47d');
    (this.cryoFieldMat.uniforms.uPrimaryColor.value as THREE.Color).set(isLab ? '#38bdf8' : '#8b5cf6');
    (this.cryoFieldMat.uniforms.uAccentColor.value as THREE.Color).set(isLab ? '#c084fc' : '#eab308');
    for (const mat of this.stageShimmerMats) {
      mat.uniforms.uLabMode.value = labNum;
      (mat.uniforms.uKeyColor.value as THREE.Color).set(isLab ? '#d4e8ff' : '#fff0cf');
      (mat.uniforms.uRimColor.value as THREE.Color).set(isLab ? '#a78bfa' : '#7c8ef6');
    }
    this.runtime.invalidateShadows();
  }

  private applyCutawayMode(mode: CryoCutawayMode): void {
    this.activeCutaway = mode;
    if (mode === 'open') {
      // Dramatic vertical cutaway revealing full gold chandelier & sapphire QPU
      this.cutawayShieldMesh.visible = true;
      updateSectionCutawayUniforms(this.shieldCutawayMat, 4.15, true, [0, -1, 0]);
      this.sectionCtrl.setCutaway(4.15, 2);
    } else if (mode === 'slice') {
      // Deep cutaway close-up slicing into the 15mK mixing chamber & transmon chip bay
      this.cutawayShieldMesh.visible = true;
      updateSectionCutawayUniforms(this.shieldCutawayMat, 1.95, true, [0, -1, 0]);
      this.sectionCtrl.setCutaway(1.95, 1);
      this.targetOrbit.theta = 0.28;
      this.targetOrbit.phi = 0.86;
      this.targetOrbit.radius = 7.4;
      this.targetOrbit.targetY = 0.65;
      this.targetOrbitX = 0;
      this.targetOrbitZ = 0;
    } else {
      // Full upper radiation shield sleeve engaged around 50K->15mK chandelier
      this.cutawayShieldMesh.visible = true;
      updateSectionCutawayUniforms(this.shieldCutawayMat, 6.2, false, [0, -1, 0]);
      this.sectionCtrl.setCutaway(null, null);
    }
    this.runtime.invalidateShadows();
  }

  private rebuildLatticeInstances(result: DecodeLatticeResult, decoderActive: boolean): void {
    const d = result.distance;
    const spacing = computeLatticeSpacing(d);
    const unitScale = Math.min(0.92, spacing / 0.68);
    const chipSpan = Math.min(3.32, Math.max(2.65, (d + 0.35) * spacing));
    this.sapphireDieMesh.scale.set(chipSpan / 3.26, 1, chipSpan / 3.26);

    const dummy = this.runtime.scratch.mat4A;
    const posV = this.runtime.scratch.vec3A;
    const quat = this.runtime.scratch.quatA;
    const scaleV = this.runtime.scratch.vec3B;
    const col = this.runtime.scratch.colorA;
    quat.identity();

    // 1. Coupler bus grid lines connecting adjacent data qubits
    let busIdx = 0;
    const busArr = this.couplerBusAttr.array as Float32Array;
    for (let r = 0; r < d; r++) {
      for (let c = 0; c < d; c++) {
        const [x0, , z0] = computeLatticeWorldPos(r, c, d, 0.01);
        if (c + 1 < d && busIdx + 6 <= busArr.length) {
          const [x1, , z1] = computeLatticeWorldPos(r, c + 1, d, 0.01);
          busArr[busIdx++] = x0;
          busArr[busIdx++] = 0.01;
          busArr[busIdx++] = z0;
          busArr[busIdx++] = x1;
          busArr[busIdx++] = 0.01;
          busArr[busIdx++] = z1;
        }
        if (r + 1 < d && busIdx + 6 <= busArr.length) {
          const [x2, , z2] = computeLatticeWorldPos(r + 1, c, d, 0.01);
          busArr[busIdx++] = x0;
          busArr[busIdx++] = 0.01;
          busArr[busIdx++] = z0;
          busArr[busIdx++] = x2;
          busArr[busIdx++] = 0.01;
          busArr[busIdx++] = z2;
        }
      }
    }
    this.couplerBusAttr.needsUpdate = true;
    this.couplerBusLines.geometry.setDrawRange(0, busIdx / 3);

    // 2. Instanced Data Qubits (1 single draw call for up to 121 transmons!)
    this.activeQubitMeta = [];
    const liveFaultTargets: LatticeFaultTarget[] = [];
    const qCount = Math.min(result.dataQubits.length, MAX_DATA_QUBITS);
    this.activeQubitCount = qCount;
    for (let i = 0; i < qCount; i++) {
      const q = result.dataQubits[i];
      const [wx, , wz] = computeLatticeWorldPos(q.row, q.col, d, 0.0);
      this.activeQubitMeta.push({ id: q.id, row: q.row, col: q.col });

      const hasX = q.hasXError;
      const hasZ = q.hasZError;
      const hasY = hasX && hasZ;
      const hasRec = decoderActive && (q.hasXRecovery || q.hasZRecovery);

      if (hasX || hasZ) {
        liveFaultTargets.push({ x: wx, z: wz, hasX, hasZ, recovered: hasRec });
      }

      const elevBoost = hasRec || hasX || hasZ ? 1.18 : 1.0;
      posV.set(wx, -0.01, wz);
      scaleV.set(unitScale, unitScale * elevBoost, unitScale);
      dummy.compose(posV, quat, scaleV);
      this.qubitInstanced.setMatrixAt(i, dummy);

      if (hasRec) {
        col.set('#10b981'); // Emerald MWPM recovered qubit
      } else if (hasY) {
        col.set('#f59e0b'); // Gold-Amber Pauli Y (X+Z simultaneous fault)
      } else if (hasX) {
        col.set('#f43f5e'); // Ruby-Magenta Pauli X bit-flip
      } else if (hasZ) {
        col.set('#a855f7'); // Quantum-Violet Pauli Z phase-flip
      } else {
        col.set('#38bdf8'); // Cryo-Sapphire clean transmon
      }
      this.qubitInstanced.setColorAt(i, col);
    }
    this.qubitInstanced.count = qCount;
    this.qubitInstanced.instanceMatrix.needsUpdate = true;
    if (this.qubitInstanced.instanceColor) this.qubitInstanced.instanceColor.needsUpdate = true;
    this.qubitInstanced.computeBoundingSphere();

    // 3. Instanced X/Z Stabilizer Plaquettes + Syndrome Pulse Beacons
    const sCount = Math.min(result.stabilizers.length, MAX_STABILIZERS);
    this.activeBeacons = [];
    const triggeredStabTargets: LatticeStabilizerTarget[] = [];
    const fallbackStabTargets: LatticeStabilizerTarget[] = [];
    for (let i = 0; i < sCount; i++) {
      const s = result.stabilizers[i];
      const [wx, , wz] = computeLatticeWorldPos(s.row, s.col, d, 0.0);
      const isFaultActive = s.triggered && !decoderActive;
      const isFaultResolved = s.triggered && decoderActive;

      if (s.triggered) {
        triggeredStabTargets.push({ x: wx, z: wz, stabType: s.stabType, triggered: true });
      } else if (!s.isBoundary && fallbackStabTargets.length < 6) {
        fallbackStabTargets.push({ x: wx, z: wz, stabType: s.stabType, triggered: false });
      }

      const tileFactor = (s.isBoundary ? 0.68 : 0.96) * unitScale;
      posV.set(wx, -0.018, wz);
      scaleV.set(tileFactor, isFaultActive ? 1.65 : 1.0, tileFactor);
      dummy.compose(posV, quat, scaleV);
      this.stabilizerInstanced.setMatrixAt(i, dummy);

      if (isFaultActive) {
        col.set('#fb7185'); // Active glowing syndrome defect
      } else if (isFaultResolved) {
        col.set('#34d399'); // Matched & cleared defect
      } else if (s.stabType === 'X') {
        col.set('#7c6df6'); // X-stabilizer quantum violet
      } else {
        col.set('#14b8a6'); // Z-stabilizer cryogenic teal
      }
      this.stabilizerInstanced.setColorAt(i, col);

      if (s.triggered && this.activeBeacons.length < MAX_BEACONS) {
        const bIdx = this.activeBeacons.length;
        this.activeBeacons.push({
          x: wx,
          z: wz,
          baseScale: unitScale * 0.95,
          activeFault: isFaultActive,
        });
        posV.set(wx, 0.22, wz);
        scaleV.set(unitScale, unitScale, unitScale);
        dummy.compose(posV, quat, scaleV);
        this.beaconInstanced.setMatrixAt(bIdx, dummy);
        col.set(isFaultActive ? '#f43f5e' : '#10b981');
        this.beaconInstanced.setColorAt(bIdx, col);
      }
    }
    this.livingActors.syncLatticeTargets(
      triggeredStabTargets.length > 0 ? triggeredStabTargets : fallbackStabTargets,
      liveFaultTargets,
    );
    this.stabilizerInstanced.count = sCount;
    this.stabilizerInstanced.instanceMatrix.needsUpdate = true;
    if (this.stabilizerInstanced.instanceColor) {
      this.stabilizerInstanced.instanceColor.needsUpdate = true;
    }

    this.beaconInstanced.count = this.activeBeacons.length;
    this.beaconInstanced.instanceMatrix.needsUpdate = true;
    if (this.beaconInstanced.instanceColor) {
      this.beaconInstanced.instanceColor.needsUpdate = true;
    }

    // 4. Pre-Allocated MWPM Error-Chain Recovery Arcs (1 LineSegments + 1 InstancedMesh Beads)
    let lineFloatIdx = 0;
    const lineArr = this.mwpmLineAttr.array as Float32Array;
    this.activeBeads = [];

    if (decoderActive && result.matchingChains.length > 0) {
      const subSteps = 10;
      for (const chain of result.matchingChains) {
        const pts = chain.waypoints;
        if (pts.length < 2) continue;
        const beadColor = chain.correctionType === 'X' ? 0x34d399 : 0xfbbf24;
        for (let seg = 0; seg < pts.length - 1; seg++) {
          const [ax, , az] = computeLatticeWorldPos(pts[seg].row, pts[seg].col, d, 0);
          const [bx, , bz] = computeLatticeWorldPos(pts[seg + 1].row, pts[seg + 1].col, d, 0);
          const midX = (ax + bx) * 0.5;
          const midZ = (az + bz) * 0.5;
          const arcY = 0.62 + 0.18 * Math.hypot(bx - ax, bz - az);

          let prevX = ax;
          let prevY = 0.14;
          let prevZ = az;
          for (let step = 1; step <= subSteps; step++) {
            const t = step / subSteps;
            const omt = 1 - t;
            const curX = omt * omt * ax + 2 * omt * t * midX + t * t * bx;
            const curY = omt * omt * 0.14 + 2 * omt * t * arcY + t * t * 0.14;
            const curZ = omt * omt * az + 2 * omt * t * midZ + t * t * bz;
            if (lineFloatIdx + 6 <= lineArr.length) {
              lineArr[lineFloatIdx++] = prevX;
              lineArr[lineFloatIdx++] = prevY;
              lineArr[lineFloatIdx++] = prevZ;
              lineArr[lineFloatIdx++] = curX;
              lineArr[lineFloatIdx++] = curY;
              lineArr[lineFloatIdx++] = curZ;
            }
            prevX = curX;
            prevY = curY;
            prevZ = curZ;
          }

          // Place 3 luminous beads per arc segment so recovery chains stand out sharply in WebGL
          for (let k = 0; k < 3; k++) {
            if (this.activeBeads.length < MAX_ARC_BEADS) {
              const bIdx = this.activeBeads.length;
              this.activeBeads.push({
                p0: [ax, 0.14, az],
                p1: [midX, arcY, midZ],
                p2: [bx, 0.14, bz],
                phase: (k + 0.5) / 3,
                colorHex: beadColor,
              });
              col.setHex(beadColor);
              this.arcBeadInstanced.setColorAt(bIdx, col);
            }
          }
        }
      }
    }

    this.mwpmLineAttr.needsUpdate = true;
    this.mwpmLineSegments.geometry.setDrawRange(0, lineFloatIdx / 3);
    this.arcBeadInstanced.count = this.activeBeads.length;
    if (this.arcBeadInstanced.instanceColor) {
      this.arcBeadInstanced.instanceColor.needsUpdate = true;
    }
    this.updateAnimatedInstances(this.simTime);
  }

  private updateAnimatedInstances(elapsed: number): void {
    const dummy = this.runtime.scratch.mat4A;
    const posV = this.runtime.scratch.vec3A;
    const scaleV = this.runtime.scratch.vec3B;
    const quat = this.runtime.scratch.quatA;
    quat.identity();

    if (this.activeBeacons.length > 0) {
      for (let i = 0; i < this.activeBeacons.length; i++) {
        const b = this.activeBeacons[i];
        const pulse = b.activeFault
          ? 1.0 + 0.22 * Math.sin(elapsed * 4.0 + i * 1.1)
          : 0.92 + 0.08 * Math.sin(elapsed * 2.2 + i);
        const yOff = b.activeFault ? 0.24 + 0.07 * Math.sin(elapsed * 3.4 + i) : 0.19;
        posV.set(b.x, yOff, b.z);
        scaleV.set(b.baseScale * pulse, b.baseScale, b.baseScale * pulse);
        dummy.compose(posV, quat, scaleV);
        this.beaconInstanced.setMatrixAt(i, dummy);
      }
      this.beaconInstanced.instanceMatrix.needsUpdate = true;
    }

    if (this.activeBeads.length > 0) {
      const beadScale = Math.min(1.0, computeLatticeSpacing(this.currentDistance) / 0.74);
      for (let i = 0; i < this.activeBeads.length; i++) {
        const bead = this.activeBeads[i];
        const t = (bead.phase + elapsed * 0.35) % 1.0;
        const omt = 1 - t;
        const bx = omt * omt * bead.p0[0] + 2 * omt * t * bead.p1[0] + t * t * bead.p2[0];
        const by = omt * omt * bead.p0[1] + 2 * omt * t * bead.p1[1] + t * t * bead.p2[1];
        const bz = omt * omt * bead.p0[2] + 2 * omt * t * bead.p1[2] + t * t * bead.p2[2];
        posV.set(bx, by, bz);
        const s = beadScale * (0.8 + 0.35 * Math.sin(t * Math.PI));
        scaleV.set(s, s, s);
        dummy.compose(posV, quat, scaleV);
        this.arcBeadInstanced.setMatrixAt(i, dummy);
      }
      this.arcBeadInstanced.instanceMatrix.needsUpdate = true;
    }
  }

  private updateCameraFromOrbit(): void {
    const sinPhi = Math.sin(this.orbit.phi);
    this.camera.position.set(
      this.orbitTargetX + this.orbit.radius * sinPhi * Math.sin(this.orbit.theta),
      this.orbit.targetY + this.orbit.radius * Math.cos(this.orbit.phi),
      this.orbitTargetZ + this.orbit.radius * sinPhi * Math.cos(this.orbit.theta),
    );
    this.camera.lookAt(this.orbitTargetX, this.orbit.targetY, this.orbitTargetZ);
  }

  private onFrame(dt: number, _elapsedSec: number, _scratch: StageScratchPool): void {
    if (!this.motionPaused) {
      this.simTime += dt;
    }

    if (this.tourState.active) {
      const stepped = advanceGuidedTourState(this.tourState, dt, this.motionPaused);
      this.tourState = stepped.state;
      const pose = evaluateGuidedTourCamera(this.tourState, this.currentDistance);
      this.targetOrbit.theta = pose.theta;
      this.targetOrbit.phi = pose.phi;
      this.targetOrbit.radius = pose.radius;
      this.targetOrbit.targetY = pose.targetY;
      this.targetOrbitX = pose.targetX;
      this.targetOrbitZ = pose.targetZ;
      if (stepped.stopChanged) {
        this.callbacks.onTourStopChange?.(
          this.tourState.stopIndex,
          getGuidedTourStopSpec(this.tourState.stopIndex),
        );
      }
    }

    // Framerate-independent damped camera interpolation (silky dolly glide during Guided Tour)
    const camDamp = this.tourState.active ? 4.2 : 7.5;
    this.orbit.theta = dampValue(this.orbit.theta, this.targetOrbit.theta, camDamp, dt);
    this.orbit.phi = dampValue(this.orbit.phi, this.targetOrbit.phi, camDamp, dt);
    this.orbit.radius = dampValue(this.orbit.radius, this.targetOrbit.radius, camDamp, dt);
    this.orbit.targetY = dampValue(this.orbit.targetY, this.targetOrbit.targetY, camDamp, dt);
    this.orbitTargetX = dampValue(this.orbitTargetX, this.targetOrbitX, camDamp, dt);
    this.orbitTargetZ = dampValue(this.orbitTargetZ, this.targetOrbitZ, camDamp, dt);
    this.updateCameraFromOrbit();

    // Update smooth section cutaway & live custom shader uniforms (zero allocations!)
    this.sectionCtrl.update(dt, 9.0);
    this.backdropDomeMat.uniforms.uTime.value = this.simTime;
    this.sapphireWaveMat.uniforms.uTime.value = this.simTime;
    for (let i = 0; i < this.stageShimmerMats.length; i++) {
      this.stageShimmerMats[i].uniforms.uTime.value = this.simTime;
    }
    updateVolumetricFieldUniforms(this.cryoFieldMat, this.simTime, {
      pulseRadius: (this.simTime * 0.9) % 3.2,
      pulseOrigin: [0, 0.1, 0],
    });

    this.updateAnimatedInstances(this.simTime);
    const choreo = evaluateQuantumChoreography(this.directorState, this.simTime);
    this.livingActors.update(dt, this.simTime, choreo, this.activeLighting ?? 'cryo-gold');
  }

  private attachPointerControls(): void {
    const canvas = this.runtime.renderer.domElement;
    canvas.style.cursor = 'grab';

    const onPointerDown = (e: PointerEvent): void => {
      this.isDragging = true;
      this.dragDist = 0;
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
      canvas.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent): void => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      if (this.isDragging) {
        const dx = e.clientX - this.lastPtrX;
        const dy = e.clientY - this.lastPtrY;
        this.dragDist += Math.hypot(dx, dy);
        this.lastPtrX = e.clientX;
        this.lastPtrY = e.clientY;
        if (this.tourState.active && this.dragDist > 4) {
          this.tourState = stopGuidedTour(this.tourState);
          this.callbacks.onTourCancel?.();
        }
        this.targetOrbit.theta -= dx * 0.0075;
        this.targetOrbit.phi = Math.max(0.14, Math.min(1.46, this.targetOrbit.phi - dy * 0.0065));
        return;
      }

      // Raycast hover over instanced transmon data qubits
      const ptr = this.runtime.scratch.vec2A;
      ptr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ptr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const rc = this.runtime.scratch.raycaster;
      rc.setFromCamera(ptr, this.camera);
      const hits = rc.intersectObject(this.qubitInstanced, false);
      if (hits.length > 0 && hits[0].instanceId !== undefined && hits[0].instanceId < this.activeQubitCount) {
        const meta = this.activeQubitMeta[hits[0].instanceId];
        canvas.style.cursor = 'pointer';
        if (meta && meta.id !== this.lastHoveredId) {
          this.lastHoveredId = meta.id;
          this.callbacks.onQubitHover?.(meta);
        }
      } else {
        canvas.style.cursor = 'grab';
        if (this.lastHoveredId !== null) {
          this.lastHoveredId = null;
          this.callbacks.onQubitHover?.(null);
        }
      }
    };

    const onPointerUp = (e: PointerEvent): void => {
      if (!this.isDragging) return;
      this.isDragging = false;
      canvas.style.cursor = 'grab';
      if (this.dragDist < 7) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const ptr = this.runtime.scratch.vec2A;
        ptr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        ptr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        const rc = this.runtime.scratch.raycaster;
        rc.setFromCamera(ptr, this.camera);
        const hits = rc.intersectObject(this.qubitInstanced, false);
        if (hits.length > 0 && hits[0].instanceId !== undefined && hits[0].instanceId < this.activeQubitCount) {
          const meta = this.activeQubitMeta[hits[0].instanceId];
          if (meta) {
            this.callbacks.onQubitClick?.(meta.id);
          }
        }
      }
    };

    // RULE 12 CRITICAL: NEVER call e.preventDefault() on bare wheel events!
    // Bare mouse-wheel scrolls the page smoothly; zoom ONLY when Ctrl/Meta/Alt is held.
    const onWheel = (e: WheelEvent): void => {
      if (!(e.ctrlKey || e.metaKey || e.altKey)) {
        return;
      }
      e.preventDefault();
      this.targetOrbit.radius = Math.max(
        4.2,
        Math.min(18.5, this.targetOrbit.radius + e.deltaY * 0.0085),
      );
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    this.runtime.registry.track({
      dispose: () => {
        canvas.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('wheel', onWheel);
      },
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.livingActors.dispose();
    this.softboxPmrem.dispose();
    this.obsidianPmrem.dispose();
    this.runtime.dispose();
  }
}
