import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import React, { useEffect, useRef } from 'react';

interface PhysicsLab3DStageProps {
  mode: 'quantum' | 'orbital';
  darkMode: boolean;
  // Quantum params
  qN1: number;
  qN2: number;
  mixWeight: number;
  qPhase: number;
  boxWidthNm: number;
  // Orbital params
  semiMajorAu: number;
  eccentricity: number;
  inclinationDeg: number;
  orbitalXNorm: number;
  orbitalYNorm: number;
  bFactor: number;
}

export const PhysicsLab3DStage: React.FC<PhysicsLab3DStageProps> = ({
  mode,
  darkMode,
  qN1,
  qN2,
  mixWeight,
  qPhase,
  boxWidthNm,
  semiMajorAu,
  eccentricity,
  inclinationDeg,
  orbitalXNorm,
  orbitalYNorm,
  bFactor,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    mode,
    darkMode,
    qN1,
    qN2,
    mixWeight,
    qPhase,
    boxWidthNm,
    semiMajorAu,
    eccentricity,
    inclinationDeg,
    orbitalXNorm,
    orbitalYNorm,
    bFactor,
  });
  stateRef.current = {
    mode,
    darkMode,
    qN1,
    qN2,
    mixWeight,
    qPhase,
    boxWidthNm,
    semiMajorAu,
    eccentricity,
    inclinationDeg,
    orbitalXNorm,
    orbitalYNorm,
    bFactor,
  };

  const renderTriggerRef = useRef<() => void>(() => {});

  useEffect(() => {
    renderTriggerRef.current();
  }, [mode, darkMode, qN1, qN2, mixWeight, qPhase, boxWidthNm, semiMajorAu, eccentricity, inclinationDeg, orbitalXNorm, orbitalYNorm, bFactor]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareWebGL = /SwiftShader|llvmpipe|Software/i.test(rendererName);

    renderer.setPixelRatio(isSoftwareWebGL ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 720, 380);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(stateRef.current.darkMode ? 0x07090e : 0xf1f5f9);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(45, (container.clientWidth || 720) / 380, 0.1, 160);
    camera.position.set(0, 7.2, 13.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 4;
    controls.maxDistance = 36;

    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x0f172a, 0.75);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 1.3);
    key.position.set(8, 12, 8);
    scene.add(key);

    // Reference grid plane
    const gridHelper = new THREE.GridHelper(16, 16, 0x334155, stateRef.current.darkMode ? 0x1e293b : 0xcbd5e1);
    gridHelper.position.y = -2.2;
    scene.add(gridHelper);

    // --- Quantum 3D Standing-Wave Mesh Objects ---
    const qGroup = new THREE.Group();
    scene.add(qGroup);

    const wallGeo = new THREE.BoxGeometry(0.18, 4.4, 3.2);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.3, transparent: true, opacity: 0.65 });
    const leftWall = new THREE.Mesh(wallGeo, wallMat);
    leftWall.position.set(-5.2, 0, 0);
    const rightWall = new THREE.Mesh(wallGeo, wallMat);
    rightWall.position.set(5.2, 0, 0);
    qGroup.add(leftWall, rightWall);

    const SAMPLES = 120;
    const psiPos = new Float32Array((SAMPLES + 1) * 3);
    const psiGeo = new THREE.BufferGeometry();
    psiGeo.setAttribute('position', new THREE.BufferAttribute(psiPos, 3));
    const psiLine = new THREE.Line(psiGeo, new THREE.LineBasicMaterial({ color: 0xf59e0b }));
    qGroup.add(psiLine);

    const probPos = new Float32Array((SAMPLES + 1) * 3);
    const probGeo = new THREE.BufferGeometry();
    probGeo.setAttribute('position', new THREE.BufferAttribute(probPos, 3));
    const probLine = new THREE.Line(probGeo, new THREE.LineBasicMaterial({ color: 0x06b6d4 }));
    qGroup.add(probLine);

    // Phase-space helical wave ribbon (Re(Psi) along Y, Im/Envelope along Z)
    const ribbonGeo = new THREE.BufferGeometry();
    const ribbonVerts = new Float32Array((SAMPLES + 1) * 2 * 3);
    const ribbonIndices: number[] = [];
    for (let i = 0; i < SAMPLES; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      ribbonIndices.push(a, b, c, b, d, c);
    }
    ribbonGeo.setAttribute('position', new THREE.BufferAttribute(ribbonVerts, 3));
    ribbonGeo.setIndex(ribbonIndices);
    const ribbonMat = new THREE.MeshPhysicalMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.28,
      roughness: 0.25,
      metalness: 0.15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.52,
    });
    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    qGroup.add(ribbonMesh);

    // --- Orbital Mechanics 3D Objects ---
    const orbGroup = new THREE.Group();
    scene.add(orbGroup);

    const starMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const starMesh = new THREE.Mesh(new THREE.SphereGeometry(0.55, 28, 20), starMat);
    orbGroup.add(starMesh);

    const planetMat = new THREE.MeshPhysicalMaterial({
      color: 0x06b6d4,
      roughness: 0.3,
      metalness: 0.2,
      clearcoat: 0.7,
    });
    const planetMesh = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 18), planetMat);
    orbGroup.add(planetMesh);

    const orbitSteps = 128;
    const orbitVerts = new Float32Array((orbitSteps + 1) * 3);
    const orbitGeo = new THREE.BufferGeometry();
    orbitGeo.setAttribute('position', new THREE.BufferAttribute(orbitVerts, 3));
    const orbitLine = new THREE.Line(orbitGeo, new THREE.LineBasicMaterial({ color: 0x64748b }));
    orbGroup.add(orbitLine);

    const radiusVerts = new Float32Array(6);
    const radiusGeo = new THREE.BufferGeometry();
    radiusGeo.setAttribute('position', new THREE.BufferAttribute(radiusVerts, 3));
    const radiusLine = new THREE.Line(radiusGeo, new THREE.LineBasicMaterial({ color: 0x06b6d4 }));
    orbGroup.add(radiusLine);

    const syncGeometryFromState = () => {
      const s = stateRef.current;
      scene.background = new THREE.Color(s.darkMode ? 0x07090e : 0xf1f5f9);
      qGroup.visible = s.mode === 'quantum';
      orbGroup.visible = s.mode === 'orbital';

      if (s.mode === 'quantum') {
        const c1 = Math.sqrt(1 - s.mixWeight);
        const c2 = Math.sqrt(s.mixWeight);
        const deltaOmega = (s.qN2 * s.qN2 - s.qN1 * s.qN1) * 0.45;
        const pAttr = psiGeo.getAttribute('position') as THREE.BufferAttribute;
        const dAttr = probGeo.getAttribute('position') as THREE.BufferAttribute;
        const rAttr = ribbonGeo.getAttribute('position') as THREE.BufferAttribute;

        for (let i = 0; i <= SAMPLES; i++) {
          const u = i / SAMPLES;
          const x = (u - 0.5) * 10.0;
          const phi1 = Math.SQRT2 * Math.sin(s.qN1 * Math.PI * u);
          const phi2 = Math.SQRT2 * Math.sin(s.qN2 * Math.PI * u);
          const cosP = Math.cos(deltaOmega * s.qPhase);
          const sinP = Math.sin(deltaOmega * s.qPhase);
          const psiRe = c1 * phi1 + c2 * phi2 * cosP;
          const psiIm = c2 * phi2 * sinP;
          const prob = c1 * c1 * phi1 * phi1 + c2 * c2 * phi2 * phi2 + 2 * c1 * c2 * phi1 * phi2 * cosP;

          pAttr.setXYZ(i, x, psiRe * 1.1, psiIm * 1.1);
          dAttr.setXYZ(i, x, -1.8 + prob * 1.15, 0);

          rAttr.setXYZ(i * 2, x, -1.8, 0);
          rAttr.setXYZ(i * 2 + 1, x, -1.8 + prob * 1.15, psiIm * 0.85);
        }
        pAttr.needsUpdate = true;
        dAttr.needsUpdate = true;
        rAttr.needsUpdate = true;
        ribbonGeo.computeVertexNormals();
      } else {
        const scale = 3.2;
        const incRad = (s.inclinationDeg * Math.PI) / 180;
        const sinI = Math.sin(incRad);
        const cosI = Math.cos(incRad);

        const oAttr = orbitGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i <= orbitSteps; i++) {
          const t = (i / orbitSteps) * Math.PI * 2;
          const xLocal = s.semiMajorAu * (Math.cos(t) - s.eccentricity) * scale;
          const zLocal = s.semiMajorAu * s.bFactor * Math.sin(t) * scale;
          const yRot = zLocal * sinI;
          const zRot = zLocal * cosI;
          oAttr.setXYZ(i, xLocal, yRot, zRot);
        }
        oAttr.needsUpdate = true;

        const px = s.semiMajorAu * s.orbitalXNorm * scale;
        const zRaw = s.semiMajorAu * s.orbitalYNorm * scale;
        const py = zRaw * sinI;
        const pz = zRaw * cosI;
        planetMesh.position.set(px, py, pz);

        const radAttr = radiusGeo.getAttribute('position') as THREE.BufferAttribute;
        radAttr.setXYZ(0, 0, 0, 0);
        radAttr.setXYZ(1, px, py, pz);
        radAttr.needsUpdate = true;
      }
    };

    let disposed = false;
    let rafId = 0;

    const renderOnce = () => {
      if (disposed) return;
      rafId = 0;
      syncGeometryFromState();
      controls.update();
      renderer.render(scene, camera);
    };

    const requestRender = () => {
      if (disposed || rafId !== 0) return;
      rafId = requestAnimationFrame(renderOnce);
    };
    renderTriggerRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      camera.aspect = w / 380;
      camera.updateProjectionMatrix();
      renderer.setSize(w, 380);
      requestRender();
    };
    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      wallGeo.dispose();
      wallMat.dispose();
      psiGeo.dispose();
      (psiLine.material as THREE.Material).dispose();
      probGeo.dispose();
      (probLine.material as THREE.Material).dispose();
      ribbonGeo.dispose();
      ribbonMat.dispose();
      starMesh.geometry.dispose();
      starMat.dispose();
      planetMesh.geometry.dispose();
      planetMat.dispose();
      orbitGeo.dispose();
      (orbitLine.material as THREE.Material).dispose();
      radiusGeo.dispose();
      (radiusLine.material as THREE.Material).dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#07090E]">
      <div ref={mountRef} className="w-full h-[380px]" />
      <div className="pointer-events-none absolute top-2.5 left-3 px-2.5 py-1 rounded border border-slate-700 bg-[#0E131D] text-[10px] font-mono text-slate-300">
        {mode === 'quantum'
          ? '3D Quantum State Manifold · Drag to Orbit · Scroll to Zoom'
          : `3D Keplerian Orbital Plane · i = ${inclinationDeg}°`}
      </div>
    </div>
  );
};
