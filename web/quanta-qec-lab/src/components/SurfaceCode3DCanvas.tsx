import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { DecodeLatticeResult } from "../engine/qecEngine";
import { formatFpsTelemetry } from "../engine/wave9Runtime";
import type { Dictionary } from "../i18n/translations";

export type CameraMode = "iso" | "top" | "cryo";

interface Props {
  result: DecodeLatticeResult;
  decoderActive: boolean;
  cameraMode: CameraMode;
  onCameraModeChange: (mode: CameraMode) => void;
  clickErrorType: "X" | "Z";
  onClickErrorTypeChange: (t: "X" | "Z") => void;
  onToggleQubit: (qubitId: number) => void;
  motionPaused: boolean;
  onToggleMotionPaused: () => void;
  cameraResetToken: number;
  dict: Dictionary["tab01"];
}

function createInteractiveSvgFallback(
  result: DecodeLatticeResult,
  decoderActive: boolean,
  onToggleQubit: (qid: number) => void
): React.ReactNode {
  const d = result.distance;
  const pad = 1.25;
  const vbMin = -pad;
  const vbSpan = d - 1 + pad * 2;
  return (
    <svg
      viewBox={`${vbMin} ${vbMin} ${vbSpan} ${vbSpan}`}
      style={{ width: "100%", height: "100%", display: "block" }}
      aria-label="Rotated Surface Code SVG Fallback"
    >
      <defs>
        <filter id="glow-emerald" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="0.06" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {/* Stabilizer plaquettes */}
      {result.stabilizers.map((s) => {
        const fill =
          s.triggered && !decoderActive
            ? "rgba(236, 72, 153, 0.35)"
            : s.stabType === "X"
              ? "rgba(99, 102, 241, 0.24)"
              : "rgba(16, 185, 129, 0.22)";
        const stroke =
          s.triggered && !decoderActive
            ? "#EC4899"
            : s.stabType === "X"
              ? "#6366F1"
              : "#10B981";
        const size = s.isBoundary ? 0.56 : 0.88;
        return (
          <g key={s.id}>
            <rect
              x={s.col - size / 2}
              y={s.row - size / 2}
              width={size}
              height={size}
              rx={0.08}
              fill={fill}
              stroke={stroke}
              strokeWidth={0.035}
            />
            {s.triggered && (
              <circle
                cx={s.col}
                cy={s.row}
                r={0.14}
                fill={decoderActive ? "#10B981" : "#EC4899"}
              />
            )}
          </g>
        );
      })}
      {/* MWPM Matching Chains */}
      {decoderActive &&
        result.matchingChains.map((chain, idx) => {
          const pts = chain.waypoints.map((w) => `${w.col},${w.row}`).join(" ");
          return (
            <polyline
              key={`chain-${idx}`}
              points={pts}
              fill="none"
              stroke="#10B981"
              strokeWidth={0.11}
              strokeLinecap="round"
              strokeLinejoin="round"
              filter="url(#glow-emerald)"
            />
          );
        })}
      {/* Data Qubits */}
      {result.dataQubits.map((q) => {
        const hasErr = q.hasXError || q.hasZError;
        const hasRec = decoderActive && (q.hasXRecovery || q.hasZRecovery);
        const fill = hasRec ? "#10B981" : hasErr ? "#EC4899" : "#06B6D4";
        return (
          <g
            key={q.id}
            style={{ cursor: "pointer" }}
            onClick={() => onToggleQubit(q.id)}
          >
            <circle cx={q.col} cy={q.row} r={0.19} fill={fill} stroke="#040711" strokeWidth={0.04} />
            <text
              x={q.col}
              y={q.row + 0.06}
              textAnchor="middle"
              fontSize={0.16}
              fill="#040711"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {q.id}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const SurfaceCode3DCanvas: React.FC<Props> = ({
  result,
  decoderActive,
  cameraMode,
  onCameraModeChange,
  clickErrorType,
  onClickErrorTypeChange,
  onToggleQubit,
  motionPaused,
  onToggleMotionPaused,
  cameraResetToken,
  dict,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const [webglSupported, setWebglSupported] = useState(true);
  const [hoveredQubit, setHoveredQubit] = useState<{ id: number; row: number; col: number } | null>(
    null
  );

  const toggleCallbackRef = useRef(onToggleQubit);
  toggleCallbackRef.current = onToggleQubit;

  const cameraModeRef = useRef<CameraMode>(cameraMode);
  cameraModeRef.current = cameraMode;

  const motionPausedRef = useRef<boolean>(motionPaused);
  motionPausedRef.current = motionPaused;

  const stateRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    latticeGroup: THREE.Group;
    cryoGroup: THREE.Group;
    qubitMeshes: THREE.Mesh[];
    defectMeshes: THREE.Mesh[];
    chainMeshes: THREE.Mesh[];
    orbit: { theta: number; phi: number; radius: number; targetY: number };
    targetOrbit: { theta: number; phi: number; radius: number; targetY: number };
  } | null>(null);

  // Compute ideal camera spherical coordinates for each preset
  const presetForMode = (mode: CameraMode, d: number) => {
    const scaleRadius = Math.max(8.6, d * 1.72);
    if (mode === "top") {
      return { theta: 0.001, phi: 0.08, radius: scaleRadius * 1.12, targetY: 0.0 };
    }
    if (mode === "cryo") {
      return { theta: 0.68, phi: 1.08, radius: scaleRadius * 1.88, targetY: -1.95 };
    }
    return { theta: 0.64, phi: 0.84, radius: scaleRadius * 1.16, targetY: -0.15 };
  };

  // Initialize Three.js WebGL context once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglSupported(false);
      return;
    }

    const gl = renderer.getContext();
    if (!gl) {
      renderer.dispose();
      setWebglSupported(false);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 720, container.clientHeight || 490);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x040711, 0.022);

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 720) / Math.max(container.clientHeight || 490, 1),
      0.1,
      120
    );

    // Deep Cryogenic lighting rig
    const ambient = new THREE.AmbientLight(0x94a3b8, 0.72);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0x38bdf8, 1.45);
    keyLight.position.set(8, 14, 10);
    scene.add(keyLight);

    const rimIndigo = new THREE.PointLight(0x6366f1, 2.2, 32);
    rimIndigo.position.set(-8, 6, -8);
    scene.add(rimIndigo);

    const rimEmerald = new THREE.PointLight(0x10b981, 1.8, 28);
    rimEmerald.position.set(8, -3, 8);
    scene.add(rimEmerald);

    const latticeGroup = new THREE.Group();
    scene.add(latticeGroup);

    const cryoGroup = new THREE.Group();
    scene.add(cryoGroup);

    // Build 3D Dilution Refrigerator Cryostat Stack beneath the quantum chip
    const buildCryoStack = () => {
      // 15mK Gold-Plated Mixing Chamber Stage right beneath chip
      const mxcPlate = new THREE.Mesh(
        new THREE.CylinderGeometry(4.4, 4.4, 0.16, 48),
        new THREE.MeshStandardMaterial({
          color: 0xd4a017,
          metalness: 0.78,
          roughness: 0.28,
          transparent: true,
          opacity: 0.34,
        })
      );
      mxcPlate.position.y = -0.72;
      cryoGroup.add(mxcPlate);

      const mxcRing = new THREE.Mesh(
        new THREE.TorusGeometry(4.42, 0.045, 16, 64),
        new THREE.MeshBasicMaterial({ color: 0x06b6d4 })
      );
      mxcRing.rotation.x = Math.PI / 2;
      mxcRing.position.y = -0.72;
      cryoGroup.add(mxcRing);

      // 800mK Still Stage
      const stillPlate = new THREE.Mesh(
        new THREE.CylinderGeometry(5.1, 5.1, 0.18, 48),
        new THREE.MeshStandardMaterial({
          color: 0x1e3a5f,
          metalness: 0.72,
          roughness: 0.32,
          transparent: true,
          opacity: 0.32,
        })
      );
      stillPlate.position.y = -2.35;
      cryoGroup.add(stillPlate);

      const stillRing = new THREE.Mesh(
        new THREE.TorusGeometry(5.12, 0.045, 16, 64),
        new THREE.MeshBasicMaterial({ color: 0x6366f1 })
      );
      stillRing.rotation.x = Math.PI / 2;
      stillRing.position.y = -2.35;
      cryoGroup.add(stillRing);

      // 4K Pulse-Tube Stage
      const stage4k = new THREE.Mesh(
        new THREE.CylinderGeometry(5.9, 5.9, 0.22, 48),
        new THREE.MeshStandardMaterial({
          color: 0x92400e,
          metalness: 0.75,
          roughness: 0.35,
          transparent: true,
          opacity: 0.28,
        })
      );
      stage4k.position.y = -4.1;
      cryoGroup.add(stage4k);

      const ring4k = new THREE.Mesh(
        new THREE.TorusGeometry(5.92, 0.05, 16, 64),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b })
      );
      ring4k.rotation.x = Math.PI / 2;
      ring4k.position.y = -4.1;
      cryoGroup.add(ring4k);

      // Vertical cryogenic tie-rods & NbTi superconducting coax bundles
      const rodMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        metalness: 0.85,
        roughness: 0.2,
        transparent: true,
        opacity: 0.55,
      });
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.45, 12), rodMat);
        rod.position.set(Math.cos(angle) * 4.0, -2.4, Math.sin(angle) * 4.0);
        cryoGroup.add(rod);
      }

      // Subtle floor grid
      const grid = new THREE.GridHelper(18, 18, 0x164e63, 0x0b1730);
      grid.position.y = -4.3;
      cryoGroup.add(grid);
    };
    buildCryoStack();

    const initPreset = presetForMode(cameraModeRef.current, 5);
    const orbit = { ...initPreset };
    const targetOrbit = { ...initPreset };

    stateRef.current = {
      scene,
      camera,
      renderer,
      latticeGroup,
      cryoGroup,
      qubitMeshes: [],
      defectMeshes: [],
      chainMeshes: [],
      orbit,
      targetOrbit,
    };

    // Pointer interaction (drag to orbit, click to raycast toggle qubit)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDragging = false;
    let dragDistance = 0;
    let lastX = 0;
    let lastY = 0;

    const canvas = renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragDistance = 0;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (isDragging && stateRef.current) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        dragDistance += Math.hypot(dx, dy);
        lastX = e.clientX;
        lastY = e.clientY;
        stateRef.current.targetOrbit.theta -= dx * 0.008;
        stateRef.current.targetOrbit.phi = Math.max(
          0.08,
          Math.min(1.42, stateRef.current.targetOrbit.phi - dy * 0.007)
        );
      } else if (stateRef.current) {
        raycaster.setFromCamera(pointer, stateRef.current.camera);
        const hits = raycaster.intersectObjects(stateRef.current.qubitMeshes, false);
        if (hits.length > 0) {
          const ud = hits[0].object.userData as { qubitId: number; row: number; col: number };
          canvas.style.cursor = "pointer";
          setHoveredQubit({ id: ud.qubitId, row: ud.row, col: ud.col });
        } else {
          canvas.style.cursor = isDragging ? "grabbing" : "grab";
          setHoveredQubit(null);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      if (dragDistance < 6 && stateRef.current) {
        const rect = canvas.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, stateRef.current.camera);
        const hits = raycaster.intersectObjects(stateRef.current.qubitMeshes, false);
        if (hits.length > 0) {
          const ud = hits[0].object.userData as { qubitId: number };
          toggleCallbackRef.current(ud.qubitId);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (!stateRef.current) return;
      e.preventDefault();
      stateRef.current.targetOrbit.radius = Math.max(
        5.5,
        Math.min(26, stateRef.current.targetOrbit.radius + e.deltaY * 0.009)
      );
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      if (!container || !stateRef.current) return;
      const w = container.clientWidth || 720;
      const h = Math.max(container.clientHeight || 490, 1);
      stateRef.current.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      stateRef.current.camera.aspect = w / h;
      stateRef.current.camera.updateProjectionMatrix();
      stateRef.current.renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const reducedMotionQuery =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let prefersReducedMotion = reducedMotionQuery?.matches ?? false;
    const onReducedMotionChange = (ev: MediaQueryListEvent) => {
      prefersReducedMotion = ev.matches;
    };
    reducedMotionQuery?.addEventListener("change", onReducedMotionChange);

    let isPageHidden = typeof document !== "undefined" ? document.hidden : false;
    let isInViewport = true;
    let rafId = 0;
    let lastFrameTime = performance.now();
    let simElapsed = 0;
    let fpsWindowStart = lastFrameTime;
    let fpsFrames = 0;
    let fpsFrameMsSum = 0;

    const shouldRunLoop = () => !isPageHidden && isInViewport;

    const stopLoop = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const animate = (now: number) => {
      if (!shouldRunLoop()) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(animate);
      const st = stateRef.current;
      if (!st) return;

      const rawMs = Math.max(0, now - lastFrameTime);
      const dt = Math.min(Math.max(0, (now - lastFrameTime) / 1000), 0.05);
      lastFrameTime = now;

      const camLerp = prefersReducedMotion ? 1 : 1 - Math.exp(-6.0 * dt);
      st.orbit.theta += (st.targetOrbit.theta - st.orbit.theta) * camLerp;
      st.orbit.phi += (st.targetOrbit.phi - st.orbit.phi) * camLerp;
      st.orbit.radius += (st.targetOrbit.radius - st.orbit.radius) * camLerp;
      st.orbit.targetY += (st.targetOrbit.targetY - st.orbit.targetY) * camLerp;

      const sinPhi = Math.sin(st.orbit.phi);
      st.camera.position.set(
        st.orbit.radius * sinPhi * Math.sin(st.orbit.theta),
        st.orbit.targetY + st.orbit.radius * Math.cos(st.orbit.phi),
        st.orbit.radius * sinPhi * Math.cos(st.orbit.theta)
      );
      st.camera.lookAt(0, st.orbit.targetY, 0);

      if (!motionPausedRef.current && !prefersReducedMotion) {
        simElapsed += dt;
      }

      // Gentle cryogenic pulse on syndrome defect beacons & matching arcs
      for (let i = 0; i < st.defectMeshes.length; i++) {
        const mesh = st.defectMeshes[i];
        if (prefersReducedMotion) {
          mesh.scale.set(1, 1, 1);
        } else {
          const pulse = 1 + 0.14 * Math.sin(simElapsed * 4.2 + i);
          mesh.scale.set(pulse, 1 + 0.08 * Math.sin(simElapsed * 3.5 + i), pulse);
        }
      }

      for (let i = 0; i < st.chainMeshes.length; i++) {
        const mat = st.chainMeshes[i].material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = prefersReducedMotion
          ? 0.95
          : 0.85 + 0.35 * Math.sin(simElapsed * 3.8 + i * 0.9);
      }

      st.renderer.render(st.scene, st.camera);

      // Throttled 500ms Live FPS / Frame-Time telemetry pill (zero 60Hz React re-renders)
      fpsFrames += 1;
      fpsFrameMsSum += rawMs;
      const elapsedWindow = now - fpsWindowStart;
      if (elapsedWindow >= 500 && fpsPillRef.current) {
        const fps = (fpsFrames * 1000) / Math.max(elapsedWindow, 1);
        const avgMs = fpsFrameMsSum / Math.max(fpsFrames, 1);
        const mode = prefersReducedMotion ? "reduced" : motionPausedRef.current ? "paused" : "live";
        fpsPillRef.current.textContent = formatFpsTelemetry(fps, avgMs, mode);
        fpsWindowStart = now;
        fpsFrames = 0;
        fpsFrameMsSum = 0;
      }
    };

    const startLoop = () => {
      if (rafId !== 0 || !shouldRunLoop()) return;
      lastFrameTime = performance.now();
      fpsWindowStart = lastFrameTime;
      fpsFrames = 0;
      fpsFrameMsSum = 0;
      rafId = requestAnimationFrame(animate);
    };

    const handleVisibilityChange = () => {
      isPageHidden = document.hidden;
      if (isPageHidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const intersectionObserver =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              isInViewport = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.05);
              if (isInViewport) {
                startLoop();
              } else {
                stopLoop();
              }
            },
            { threshold: 0.05 }
          )
        : null;
    intersectionObserver?.observe(container);

    startLoop();

    return () => {
      stopLoop();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      intersectionObserver?.disconnect();
      reducedMotionQuery?.removeEventListener("change", onReducedMotionChange);
      resizeObserver.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      scene.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.Line ||
          obj instanceof THREE.Points
        ) {
          if (obj.geometry && !disposedGeos.has(obj.geometry)) {
            disposedGeos.add(obj.geometry);
            obj.geometry.dispose();
          }
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (!mat || disposedMats.has(mat)) continue;
            disposedMats.add(mat);
            for (const val of Object.values(mat)) {
              if (val instanceof THREE.Texture) {
                val.dispose();
              }
            }
            mat.dispose();
          }
        }
      });
      renderer.renderLists?.dispose();
      renderer.dispose();
      container.replaceChildren();
      stateRef.current = null;
    };
  }, []);

  // Update camera preset when cameraMode, distance, or reset token changes
  useEffect(() => {
    const st = stateRef.current;
    if (!st) return;
    const preset = presetForMode(cameraMode, result.distance);
    st.targetOrbit.theta = preset.theta;
    st.targetOrbit.phi = preset.phi;
    st.targetOrbit.radius = preset.radius;
    st.targetOrbit.targetY = preset.targetY;
  }, [cameraMode, result.distance, cameraResetToken]);

  // Rebuild 3D Surface Code Lattice geometry on state change
  useEffect(() => {
    const st = stateRef.current;
    if (!st) return;

    // Dispose old lattice objects safely
    while (st.latticeGroup.children.length > 0) {
      const child = st.latticeGroup.children.pop()!;
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          obj.geometry.dispose();
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
          else m.dispose();
        }
      });
    }
    st.qubitMeshes = [];
    st.defectMeshes = [];
    st.chainMeshes = [];

    const d = result.distance;
    const spacing = d >= 9 ? 0.72 : d === 7 ? 0.92 : 1.15;
    const center = (d - 1) / 2.0;
    const toWorld = (row: number, col: number, y = 0) =>
      new THREE.Vector3((col - center) * spacing, y, (row - center) * spacing);

    // Chip silicon substrate plate
    const chipSize = (d + 0.9) * spacing;
    const substrate = new THREE.Mesh(
      new THREE.BoxGeometry(chipSize, 0.12, chipSize),
      new THREE.MeshStandardMaterial({
        color: 0x091326,
        metalness: 0.55,
        roughness: 0.4,
      })
    );
    substrate.position.y = -0.18;
    st.latticeGroup.add(substrate);

    // Cyan substrate perimeter wireframe
    const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(chipSize, 0.14, chipSize));
    const borderLine = new THREE.LineSegments(
      borderGeo,
      new THREE.LineBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.55 })
    );
    borderLine.position.y = -0.18;
    st.latticeGroup.add(borderLine);

    // Superconducting coupler bus lines connecting adjacent data qubits
    const busPts: THREE.Vector3[] = [];
    for (let r = 0; r < d; r++) {
      for (let c = 0; c < d; c++) {
        if (c + 1 < d) {
          busPts.push(toWorld(r, c, 0.02), toWorld(r, c + 1, 0.02));
        }
        if (r + 1 < d) {
          busPts.push(toWorld(r, c, 0.02), toWorld(r + 1, c, 0.02));
        }
      }
    }
    const busGeo = new THREE.BufferGeometry().setFromPoints(busPts);
    const busLines = new THREE.LineSegments(
      busGeo,
      new THREE.LineBasicMaterial({ color: 0x1e3a5f, transparent: true, opacity: 0.72 })
    );
    st.latticeGroup.add(busLines);

    // Stabilizer plaquettes (X-Stabilizer Indigo #6366F1, Z-Stabilizer Emerald #10B981)
    for (const stab of result.stabilizers) {
      const pos = toWorld(stab.row, stab.col, -0.06);
      const isFaultActive = stab.triggered && !decoderActive;
      const isFaultCancelled = stab.triggered && decoderActive;

      const baseColor = stab.stabType === "X" ? 0x6366f1 : 0x10b981;
      const tileColor = isFaultActive ? 0xec4899 : baseColor;
      const tileW = (stab.isBoundary ? 0.54 : 0.86) * spacing;
      const tileD = (stab.isBoundary ? 0.54 : 0.86) * spacing;

      const tile = new THREE.Mesh(
        new THREE.BoxGeometry(tileW, 0.06, tileD),
        new THREE.MeshStandardMaterial({
          color: tileColor,
          emissive: isFaultActive ? 0xec4899 : baseColor,
          emissiveIntensity: isFaultActive ? 0.72 : 0.16,
          metalness: 0.3,
          roughness: 0.45,
          transparent: true,
          opacity: isFaultActive ? 0.82 : 0.36,
        })
      );
      tile.position.copy(pos);
      st.latticeGroup.add(tile);

      // Ancilla qubit resonator node at center of plaquette
      const ancillaNode = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11 * spacing, 0),
        new THREE.MeshStandardMaterial({
          color: isFaultActive ? 0xec4899 : isFaultCancelled ? 0x10b981 : baseColor,
          emissive: isFaultActive ? 0xec4899 : isFaultCancelled ? 0x10b981 : baseColor,
          emissiveIntensity: stab.triggered ? 0.95 : 0.35,
          metalness: 0.25,
          roughness: 0.25,
        })
      );
      ancillaNode.position.copy(toWorld(stab.row, stab.col, 0.08));
      st.latticeGroup.add(ancillaNode);

      // Syndrome Fault Magenta vertical beacon pillar when triggered
      if (stab.triggered) {
        const beaconHeight = isFaultActive ? 0.95 : 0.42;
        const beaconColor = isFaultActive ? 0xec4899 : 0x10b981;
        const beacon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06 * spacing, 0.14 * spacing, beaconHeight, 16),
          new THREE.MeshStandardMaterial({
            color: beaconColor,
            emissive: beaconColor,
            emissiveIntensity: isFaultActive ? 1.15 : 0.75,
            transparent: true,
            opacity: isFaultActive ? 0.88 : 0.55,
          })
        );
        beacon.position.copy(toWorld(stab.row, stab.col, beaconHeight / 2 + 0.04));
        st.latticeGroup.add(beacon);
        if (isFaultActive) st.defectMeshes.push(beacon);

        // Glowing halo ring around active/cancelled defect
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.24 * spacing, 0.03 * spacing, 12, 32),
          new THREE.MeshBasicMaterial({ color: beaconColor })
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.copy(toWorld(stab.row, stab.col, 0.16));
        st.latticeGroup.add(halo);
      }
    }

    // Data Qubit Spheres (clickable!)
    const sphereRadius = 0.2 * spacing;
    const sphereGeo = new THREE.SphereGeometry(sphereRadius, 24, 24);
    for (const q of result.dataQubits) {
      const hasError = q.hasXError || q.hasZError;
      const hasRecovery = decoderActive && (q.hasXRecovery || q.hasZRecovery);

      let color = 0x06b6d4;
      let emissive = 0x0891b2;
      let emissiveIntensity = 0.32;

      if (hasRecovery) {
        color = 0x10b981;
        emissive = 0x10b981;
        emissiveIntensity = 0.92;
      } else if (hasError) {
        color = 0xec4899;
        emissive = 0xec4899;
        emissiveIntensity = 0.95;
      }

      const mesh = new THREE.Mesh(
        sphereGeo.clone(),
        new THREE.MeshStandardMaterial({
          color,
          emissive,
          emissiveIntensity,
          metalness: 0.45,
          roughness: 0.2,
        })
      );
      mesh.position.copy(toWorld(q.row, q.col, 0.12));
      mesh.userData = { qubitId: q.id, row: q.row, col: q.col };
      st.latticeGroup.add(mesh);
      st.qubitMeshes.push(mesh);

      // Ring indicator for X or Z physical error on the data qubit
      if (hasError) {
        const ringColor = q.hasXError && q.hasZError ? 0xf59e0b : q.hasXError ? 0xec4899 : 0x818cf8;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(sphereRadius * 1.48, 0.025 * spacing, 10, 28),
          new THREE.MeshBasicMaterial({ color: ringColor })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.copy(toWorld(q.row, q.col, 0.12));
        st.latticeGroup.add(ring);
      }
    }
    sphereGeo.dispose();

    // Glowing Emerald MWPM Correction Chains when decoder is active
    if (decoderActive) {
      for (const chain of result.matchingChains) {
        if (chain.waypoints.length < 2) continue;
        const pts3D = chain.waypoints.map((w, idx) => {
          const isEndpoint = idx === 0 || idx === chain.waypoints.length - 1;
          const arcLift = isEndpoint ? 0.46 : 0.78 + 0.12 * Math.sin((idx / chain.waypoints.length) * Math.PI);
          return toWorld(w.row, w.col, arcLift);
        });
        const curve = new THREE.CatmullRomCurve3(pts3D);
        const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.052 * spacing, 12, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: 0x34d399,
          emissive: 0x10b981,
          emissiveIntensity: 1.05,
          metalness: 0.15,
          roughness: 0.2,
        });
        const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
        st.latticeGroup.add(tubeMesh);
        st.chainMeshes.push(tubeMesh);
      }
    }
  }, [result, decoderActive]);

  return (
    <div className="canvas-shell">
      {/* Top HUD */}
      <div className="canvas-hud-top">
        <div className="canvas-hud-group">
          <button
            type="button"
            className={`cam-btn ${cameraMode === "iso" ? "active" : ""}`}
            onClick={() => onCameraModeChange("iso")}
          >
            {dict.camIso}
          </button>
          <button
            type="button"
            className={`cam-btn ${cameraMode === "top" ? "active" : ""}`}
            onClick={() => onCameraModeChange("top")}
          >
            {dict.camTop}
          </button>
          <button
            type="button"
            className={`cam-btn ${cameraMode === "cryo" ? "active" : ""}`}
            onClick={() => onCameraModeChange("cryo")}
          >
            {dict.camCryo}
          </button>
        </div>

        <div className="canvas-hud-group">
          <button
            type="button"
            className={`cam-btn ${clickErrorType === "X" ? "active" : ""}`}
            onClick={() => onClickErrorTypeChange("X")}
          >
            {dict.clickModeX}
          </button>
          <button
            type="button"
            className={`cam-btn ${clickErrorType === "Z" ? "active" : ""}`}
            onClick={() => onClickErrorTypeChange("Z")}
          >
            {dict.clickModeZ}
          </button>
          <button
            type="button"
            className={`cam-btn ${motionPaused ? "active" : ""}`}
            onClick={onToggleMotionPaused}
            title="Space"
          >
            {motionPaused ? dict.motionResume : dict.motionPause}
          </button>
          <span className="pill pill-cyan">
            {webglSupported ? dict.rendererWebgl : dict.rendererSvg}
          </span>
          {webglSupported && (
            <span ref={fpsPillRef} className="pill pill-fps" aria-label="Live Frame Rate">
              60 FPS | 16.7ms
            </span>
          )}
        </div>
      </div>

      {/* Three.js WebGL Mount or Interactive SVG Fallback */}
      {webglSupported ? (
        <div ref={mountRef} className="canvas-mount" aria-label="3D Surface Code Lattice" />
      ) : (
        <div className="canvas-mount">
          {createInteractiveSvgFallback(result, decoderActive, onToggleQubit)}
        </div>
      )}

      {/* Bottom HUD Legend + Hover Readout */}
      <div className="canvas-hud-bottom">
        <div className="legend-strip">
          <span className="legend-item">
            <span className="dot" style={{ background: "#06B6D4" }} />
            {dict.legendData}
          </span>
          <span className="legend-item">
            <span className="dot" style={{ background: "#6366F1" }} />
            {dict.legendXStab}
          </span>
          <span className="legend-item">
            <span className="dot" style={{ background: "#10B981" }} />
            {dict.legendZStab}
          </span>
          <span className="legend-item">
            <span className="dot" style={{ background: "#EC4899" }} />
            {dict.legendDefect}
          </span>
          <span className="legend-item">
            <span className="dot" style={{ background: "#34D399" }} />
            {dict.legendChain}
          </span>
        </div>

        {hoveredQubit && (
          <div className="hover-pill">
            Q#{hoveredQubit.id} ({hoveredQubit.row}, {hoveredQubit.col}) [{clickErrorType}]
          </div>
        )}
      </div>
    </div>
  );
};

export default SurfaceCode3DCanvas;
