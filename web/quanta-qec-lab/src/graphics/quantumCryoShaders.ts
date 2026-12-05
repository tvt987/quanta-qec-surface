import * as THREE from 'three';

// ---------------------------------------------------------------------------
// 1. QuantumCryoShimmerGLSL
// Museum-grade anisotropic brushed 24K gold-plated OFHC copper specular shader
// for the 5-stage dilution refrigerator chandelier (50K -> 4K -> 800mK -> 100mK -> 15mK).
// ---------------------------------------------------------------------------

export const QUANTUM_CRYO_SHIMMER_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const QUANTUM_CRYO_SHIMMER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uLabMode;       // 0.0 = Oxford Cryo-Gold Softbox, 1.0 = Quantum-Violet Obsidian Lab
  uniform float uThermalLoad;   // 0.0..1.5 normalized 15mK thermal utilization
  uniform float uStageNorm;     // 0.0 (50K rich copper-gold) -> 1.0 (15mK 24K mirror gold)
  uniform vec3 uKeyDir;
  uniform vec3 uKeyColor;
  uniform vec3 uRimDir;
  uniform vec3 uRimColor;
  uniform vec3 uBaseGold;
  uniform vec3 uAccentViolet;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float NdotV = max(dot(N, V), 0.001);

    // Cylindrical radial lathe tangent basis for brushed OFHC gold anisotropy
    vec2 radialXZ = vLocalPos.xz;
    float r = length(radialXZ);
    vec2 dirXZ = r > 1e-4 ? (radialXZ / r) : vec2(1.0, 0.0);
    vec3 T_circ = normalize(vec3(-dirXZ.y, 0.0, dirXZ.x));
    vec3 T_rad = normalize(cross(N, T_circ));

    // Machined concentric lathe turnings + fine brushed micro-anisotropy
    float latheGroove = 0.5 + 0.5 * sin(r * 84.0 + vLocalPos.y * 32.0);
    float fineBrush = 0.5 + 0.5 * sin(atan(dirXZ.y, dirXZ.x) * 64.0 + r * 26.0);
    vec3 N_aniso = normalize(
      N + T_rad * (latheGroove - 0.5) * 0.085 + T_circ * (fineBrush - 0.5) * 0.035
    );

    // Rich saturated 24K gold F0 progression: warm rose-copper-gold (50K) -> pure 24K cryo-gold (15mK)
    vec3 copperGold50k = vec3(0.86, 0.52, 0.16);
    vec3 gold24k15mk = uBaseGold;
    vec3 metalF0 = mix(copperGold50k, gold24k15mk, clamp(uStageNorm, 0.0, 1.0));
    metalF0 *= (0.86 + 0.18 * latheGroove);

    // Metallic Schlick Fresnel
    vec3 F = metalF0 + (vec3(1.0) - metalF0) * pow(1.0 - NdotV, 5.0);

    // Crisp dual-lobe anisotropic specular from studio softbox key + quantum-violet rim
    vec3 L1 = normalize(uKeyDir);
    vec3 H1 = normalize(V + L1);
    float NdotL1 = max(dot(N_aniso, L1), 0.0);
    float H1dotT = dot(H1, T_circ);
    float H1dotB = dot(H1, T_rad);
    float H1dotN = max(dot(N_aniso, H1), 0.001);
    float anisoExp1 = -((H1dotT * H1dotT) / 0.024 + (H1dotB * H1dotB) / 0.14) / (H1dotN * H1dotN);
    float spec1 = exp(clamp(anisoExp1, -26.0, 0.0)) * NdotL1 * 2.15;
    float midSpec1 = pow(H1dotN, 26.0) * NdotL1 * 0.55;

    vec3 L2 = normalize(uRimDir);
    vec3 H2 = normalize(V + L2);
    float NdotL2 = max(dot(N_aniso, L2), 0.0);
    float H2dotN = max(dot(N_aniso, H2), 0.001);
    float spec2 = pow(H2dotN, 52.0) * NdotL2 * 1.45;

    // High-contrast darkroom studio reflections (dark amber cavities + sharp specular reflection bars!)
    vec3 R = reflect(-V, N_aniso);
    float az = atan(R.z, R.x);
    float stripA = smoothstep(0.66, 0.94, cos(az * 2.0 - 0.5)) * smoothstep(-0.25, 0.72, R.y);
    float stripB = smoothstep(0.74, 0.96, cos(az * 3.0 + 1.8)) * smoothstep(-0.1, 0.85, R.y);
    float horizonRim = exp(-abs(R.y) * 6.5);

    vec3 envGold = vec3(0.06, 0.04, 0.025)
      + metalF0 * (0.26 * horizonRim + 1.15 * stripA)
      + vec3(0.88, 0.76, 0.54) * (0.55 * stripB);

    vec3 envViolet = vec3(0.035, 0.04, 0.10)
      + uAccentViolet * (0.68 * horizonRim + 0.95 * stripB)
      + vec3(0.55, 0.82, 1.0) * (1.05 * stripA);

    vec3 envRefl = mix(envGold, envViolet, uLabMode);

    // Subtle animated cryogenic microwave pulse reflection sweeping along chamfer rims
    float wave = 0.5 + 0.5 * sin(r * 4.5 - uTime * 1.8 + uStageNorm * 3.14);
    float rimFresnel = pow(1.0 - NdotV, 3.0);
    vec3 cryoShimmer = mix(vec3(1.0, 0.78, 0.28), uAccentViolet, 0.28 + 0.65 * uLabMode)
      * (0.10 + 0.18 * wave) * rimFresnel;

    // Warm thermal-load amber glow near 15mK if utilization > 85%
    float overloadFactor = smoothstep(0.82, 1.25, uThermalLoad) * uStageNorm;
    vec3 overloadTint = vec3(0.96, 0.30, 0.24) * overloadFactor * (0.24 + 0.12 * sin(uTime * 3.8));

    // Low diffuse + high metallic specular -> authentic 24K gleaming OFHC gold!
    float hemiShade = 0.42 + 0.58 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 baseMetal = metalF0 * (0.07 + 0.14 * NdotL1 + 0.08 * NdotL2) * hemiShade;
    vec3 specular = F * (uKeyColor * (spec1 + midSpec1) + uRimColor * spec2);
    vec3 color = baseMetal + specular + envRefl * F * 0.88 + cryoShimmer + overloadTint;

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface QuantumCryoShimmerOptions {
  readonly stageNorm?: number;
  readonly baseGoldHex?: string;
}

export function createQuantumCryoShimmerMaterial(
  options: QuantumCryoShimmerOptions = {},
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: QUANTUM_CRYO_SHIMMER_VERTEX_SHADER,
    fragmentShader: QUANTUM_CRYO_SHIMMER_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uLabMode: { value: 0 },
      uThermalLoad: { value: 0.45 },
      uStageNorm: { value: options.stageNorm ?? 0.75 },
      uKeyDir: { value: new THREE.Vector3(0.65, 0.68, 0.54).normalize() },
      uKeyColor: { value: new THREE.Color('#ffebc2') },
      uRimDir: { value: new THREE.Vector3(-0.76, 0.44, -0.56).normalize() },
      uRimColor: { value: new THREE.Color('#8b7cf6') },
      uBaseGold: { value: new THREE.Color(options.baseGoldHex ?? '#e8b33c') },
      uAccentViolet: { value: new THREE.Color('#9a7dff') },
    },
  });
  mat.userData.tvtCustomShader = 'QuantumCryoShimmerGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 2. SapphireTransmonWaveGLSL
// Deep crystalline royal-sapphire 15mK quantum processor wafer substrate
// with superconducting niobium CPW micro-traces & live microwave readout pulses.
// ---------------------------------------------------------------------------

export const SAPPHIRE_TRANSMON_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SAPPHIRE_TRANSMON_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uGridDensity;
  uniform float uDefectEnergy;
  uniform float uDecoderActive;
  uniform float uLabMode;
  uniform vec3 uSapphireDeep;
  uniform vec3 uSapphireRim;
  uniform vec3 uFaultPulseColor;
  uniform vec3 uRecoveryPulseColor;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float NdotV = max(dot(N, V), 0.001);

    vec2 centered = (vUv - vec2(0.5)) * 2.0;
    float distCenter = length(centered);
    float fresnel = 0.04 + 0.96 * pow(1.0 - NdotV, 3.8);

    // Superconducting niobium coplanar waveguide (CPW) grid
    vec2 gridUv = fract(vUv * uGridDensity);
    float lineX = smoothstep(0.048, 0.0, min(gridUv.x, 1.0 - gridUv.x));
    float lineY = smoothstep(0.048, 0.0, min(gridUv.y, 1.0 - gridUv.y));
    float cpwGrid = max(lineX, lineY);

    vec2 subUv = fract(vUv * uGridDensity * 4.0);
    float subLine = max(
      smoothstep(0.05, 0.0, min(subUv.x, 1.0 - subUv.x)),
      smoothstep(0.05, 0.0, min(subUv.y, 1.0 - subUv.y))
    ) * 0.18;

    // Fine gold wirebond launch pads right at the wafer edge
    float borderDist = max(abs(centered.x), abs(centered.y));
    float goldBevel = smoothstep(0.935, 0.975, borderDist);
    float bondPadTick = step(0.45, fract((centered.x + centered.y) * 16.0))
      * smoothstep(0.885, 0.935, borderDist) * (1.0 - goldBevel);

    // Live traveling superconducting microwave readout standing wave
    float wavePhase = distCenter * 10.5 - uTime * 2.8;
    float mwWave = pow(0.5 + 0.5 * sin(wavePhase), 4.0) * (1.0 - smoothstep(0.55, 1.08, distCenter));
    vec3 activePulseColor = mix(uFaultPulseColor, uRecoveryPulseColor, uDecoderActive);
    float pulseAmp = 0.25 + 0.72 * clamp(uDefectEnergy, 0.0, 1.0);

    vec3 deepCol = mix(uSapphireDeep, vec3(0.025, 0.05, 0.16), 0.4 * uLabMode);
    vec3 baseCol = mix(deepCol, uSapphireRim, clamp(fresnel * 0.65 + (1.0 - distCenter) * 0.14, 0.0, 0.80));

    vec3 nbTraceColor = mix(vec3(0.36, 0.64, 1.0), vec3(0.72, 0.54, 1.0), uLabMode);
    vec3 col = baseCol + nbTraceColor * (cpwGrid * 0.32 + subLine * 0.16);
    col += activePulseColor * mwWave * pulseAmp * (0.48 + 0.52 * cpwGrid);

    vec3 goldCol = vec3(0.88, 0.65, 0.22) * (0.72 + 0.35 * fresnel);
    col = mix(col, goldCol, clamp(goldBevel + bondPadTick * 0.75, 0.0, 1.0));

    vec3 L = normalize(vec3(0.6, 0.8, 0.5));
    vec3 H = normalize(V + L);
    float spec = pow(max(dot(N, H), 0.0), 96.0) * 0.62;
    col += vec3(0.78, 0.88, 1.0) * spec;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSapphireTransmonWaveMaterial(gridDensity = 5): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: SAPPHIRE_TRANSMON_VERTEX_SHADER,
    fragmentShader: SAPPHIRE_TRANSMON_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uGridDensity: { value: gridDensity },
      uDefectEnergy: { value: 0.45 },
      uDecoderActive: { value: 1.0 },
      uLabMode: { value: 0.0 },
      uSapphireDeep: { value: new THREE.Color('#06102b') },
      uSapphireRim: { value: new THREE.Color('#1d448f') },
      uFaultPulseColor: { value: new THREE.Color('#f43f5e') },
      uRecoveryPulseColor: { value: new THREE.Color('#10b981') },
    },
  });
  mat.userData.tvtCustomShader = 'SapphireTransmonWaveGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 3. StudioBackdropDomeGLSL
// Oxford Cryo-Gold & Quantum-Violet Obsidian cryogenic cleanroom cyclorama dome.
// ---------------------------------------------------------------------------

export const STUDIO_BACKDROP_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const STUDIO_BACKDROP_FRAGMENT_SHADER = /* glsl */ `
  uniform float uLabMode;
  uniform float uTime;
  varying vec3 vWorldDir;

  void main() {
    vec3 d = normalize(vWorldDir);
    float y = d.y;

    // Mode 0: Oxford Cryo-Gold warm-charcoal obsidian studio
    vec3 zenithGold = vec3(0.055, 0.06, 0.105);
    vec3 horizonGold = vec3(0.115, 0.098, 0.14);
    vec3 floorGold = vec3(0.04, 0.045, 0.075);

    // Mode 1: Deep Quantum-Violet & Sapphire cleanroom night inspection mode
    vec3 zenithLab = vec3(0.03, 0.04, 0.13);
    vec3 horizonLab = vec3(0.11, 0.075, 0.25);
    vec3 floorLab = vec3(0.025, 0.035, 0.10);

    vec3 zCol = mix(zenithGold, zenithLab, uLabMode);
    vec3 hCol = mix(horizonGold, horizonLab, uLabMode);
    vec3 fCol = mix(floorGold, floorLab, uLabMode);

    vec3 col = y >= 0.0
      ? mix(hCol, zCol, pow(clamp(y, 0.0, 1.0), 0.55))
      : mix(hCol * 0.85, fCol, pow(clamp(-y, 0.0, 1.0), 0.45));

    float backHalo = exp(-pow(y - 0.08, 2.0) * 12.0) * (0.65 + 0.35 * cos(atan(d.x, d.z)));
    vec3 haloTint = mix(vec3(0.28, 0.20, 0.10), vec3(0.22, 0.16, 0.48), uLabMode);
    col += haloTint * backHalo * 0.54;

    float ceilingStrip = smoothstep(0.76, 0.94, y) * (0.5 + 0.5 * cos(d.x * 8.0));
    vec3 stripTint = mix(vec3(0.32, 0.26, 0.16), vec3(0.18, 0.34, 0.62), uLabMode);
    col += stripTint * ceilingStrip * 0.26;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createStudioBackdropDomeMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: STUDIO_BACKDROP_VERTEX_SHADER,
    fragmentShader: STUDIO_BACKDROP_FRAGMENT_SHADER,
    uniforms: {
      uLabMode: { value: 0.0 },
      uTime: { value: 0.0 },
    },
  });
  mat.userData.tvtCustomShader = 'StudioBackdropDomeGLSL';
  return mat;
}
