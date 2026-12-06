import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import React, { useEffect, useRef, useState } from 'react';

export type ChemistryMoleculeId = 'benzene' | 'water' | 'methane' | 'co2';
export type BiologySimulationId = 'dna_helix' | 'hemoglobin_bohr';

interface ScienceLab3DStageProps {
  mode: 'chemistry' | 'biology';
  darkMode: boolean;
  // Chemistry controls
  moleculeId: ChemistryMoleculeId;
  vibrationAmplitude: number;
  orbitalOpacity: number;
  // Biology controls
  bioSimId: BiologySimulationId;
  dnaTempC: number;
  bloodPh: number;
  pCo2MmHg: number;
  playing: boolean;
}

interface AtomSpec {
  element: 'C' | 'H' | 'O' | 'N' | 'P' | 'Fe';
  pos: [number, number, number];
  radius: number;
  color: number;
}

interface BondSpec {
  a: number;
  b: number;
  order: 1 | 2;
}

function getMoleculeDefinition(id: ChemistryMoleculeId): {
  atoms: AtomSpec[];
  bonds: BondSpec[];
  hasPiRing?: boolean;
  dipoleDir?: [number, number, number];
  formula: string;
} {
  if (id === 'benzene') {
    const atoms: AtomSpec[] = [];
    const bonds: BondSpec[] = [];
    const rc = 1.65;
    const rh = 2.72;
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI) / 3;
      atoms.push({ element: 'C', pos: [Math.cos(ang) * rc, 0, Math.sin(ang) * rc], radius: 0.44, color: 0x334155 });
    }
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI) / 3;
      atoms.push({ element: 'H', pos: [Math.cos(ang) * rh, 0, Math.sin(ang) * rh], radius: 0.27, color: 0xf8fafc });
      bonds.push({ a: i, b: (i + 1) % 6, order: i % 2 === 0 ? 2 : 1 });
      bonds.push({ a: i, b: 6 + i, order: 1 });
    }
    return { atoms, bonds, hasPiRing: true, formula: 'C₆H₆ · Aromatic sp² π-Cloud' };
  }
  if (id === 'water') {
    const angle = (104.5 * Math.PI) / 180;
    const d = 1.55;
    const hx = Math.sin(angle / 2) * d;
    const hy = -Math.cos(angle / 2) * d;
    return {
      atoms: [
        { element: 'O', pos: [0, 0.35, 0], radius: 0.56, color: 0xef4444 },
        { element: 'H', pos: [-hx, 0.35 + hy, 0], radius: 0.32, color: 0xf8fafc },
        { element: 'H', pos: [hx, 0.35 + hy, 0], radius: 0.32, color: 0xf8fafc },
      ],
      bonds: [
        { a: 0, b: 1, order: 1 },
        { a: 0, b: 2, order: 1 },
      ],
      dipoleDir: [0, 1, 0],
      formula: 'H₂O · Bent sp³ (104.5°, 1.85 D)',
    };
  }
  if (id === 'methane') {
    const k = 1.15;
    return {
      atoms: [
        { element: 'C', pos: [0, 0, 0], radius: 0.52, color: 0x334155 },
        { element: 'H', pos: [k, k, k], radius: 0.3, color: 0xf8fafc },
        { element: 'H', pos: [-k, -k, k], radius: 0.3, color: 0xf8fafc },
        { element: 'H', pos: [-k, k, -k], radius: 0.3, color: 0xf8fafc },
        { element: 'H', pos: [k, -k, -k], radius: 0.3, color: 0xf8fafc },
      ],
      bonds: [
        { a: 0, b: 1, order: 1 },
        { a: 0, b: 2, order: 1 },
        { a: 0, b: 3, order: 1 },
        { a: 0, b: 4, order: 1 },
      ],
      formula: 'CH₄ · Regular Tetrahedral sp³ (109.5°)',
    };
  }
  // co2
  return {
    atoms: [
      { element: 'C', pos: [0, 0, 0], radius: 0.48, color: 0x334155 },
      { element: 'O', pos: [-1.85, 0, 0], radius: 0.52, color: 0xef4444 },
      { element: 'O', pos: [1.85, 0, 0], radius: 0.52, color: 0xef4444 },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 2 },
    ],
    formula: 'CO₂ · Linear sp IR Stretching (180°)',
  };
}

function makeCylinderBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  mat: THREE.Material
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.001, dir.length());
  const geo = new THREE.CylinderGeometry(radius, radius, len, 12);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

export const ScienceLab3DStage: React.FC<ScienceLab3DStageProps> = ({
  mode,
  darkMode,
  moleculeId,
  vibrationAmplitude,
  orbitalOpacity,
  bioSimId,
  dnaTempC,
  bloodPh,
  pCo2MmHg,
  playing,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hudHidden, setHudHidden] = useState(false);

  const stateRef = useRef({
    mode,
    darkMode,
    moleculeId,
    vibrationAmplitude,
    orbitalOpacity,
    bioSimId,
    dnaTempC,
    bloodPh,
    pCo2MmHg,
    playing,
  });
  stateRef.current = {
    mode,
    darkMode,
    moleculeId,
    vibrationAmplitude,
    orbitalOpacity,
    bioSimId,
    dnaTempC,
    bloodPh,
    pCo2MmHg,
    playing,
  };

  const rebuildSceneRef = useRef<() => void>(() => {});

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'h' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        setHudHidden((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    rebuildSceneRef.current();
  }, [mode, moleculeId, bioSimId, darkMode]);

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
    renderer.setSize(container.clientWidth || 720, 400);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, (container.clientWidth || 720) / 400, 0.1, 140);
    camera.position.set(0, 2.8, 9.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 3.5;
    controls.maxDistance = 24;

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.8);
    const dir = new THREE.DirectionalLight(0xffffff, 1.35);
    dir.position.set(6, 10, 7);
    scene.add(hemi, dir);

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    // Dynamic node references populated on rebuild
    let chemAtomNodes: Array<{ mesh: THREE.Mesh; basePos: THREE.Vector3; phaseOffset: number }> = [];
    let chemOrbitalMeshes: THREE.Mesh[] = [];
    let dnaStrandA: Array<{ group: THREE.Group; baseAngle: number; y: number }> = [];
    let dnaStrandB: Array<{ group: THREE.Group; baseAngle: number; y: number }> = [];
    let dnaRungMeshes: Array<{ mesh: THREE.Mesh; y: number; angle: number }> = [];
    let hemoSubunits: Array<{ group: THREE.Group; basePos: THREE.Vector3; o2Sphere: THREE.Mesh; idx: number }> = [];
    let disposableGeos: THREE.BufferGeometry[] = [];
    let disposableMats: THREE.Material[] = [];

    const clearStage = () => {
      while (stageGroup.children.length > 0) {
        stageGroup.remove(stageGroup.children[0]);
      }
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableGeos = [];
      disposableMats = [];
      chemAtomNodes = [];
      chemOrbitalMeshes = [];
      dnaStrandA = [];
      dnaStrandB = [];
      dnaRungMeshes = [];
      hemoSubunits = [];
    };

    const buildStage = () => {
      clearStage();
      const s = stateRef.current;
      scene.background = new THREE.Color(s.darkMode ? 0x07090e : 0xf1f5f9);

      if (s.mode === 'chemistry') {
        const def = getMoleculeDefinition(s.moleculeId);
        const bondMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.4 });
        disposableMats.push(bondMat);

        def.atoms.forEach((atom, i) => {
          const geo = new THREE.SphereGeometry(atom.radius, 28, 20);
          const mat = new THREE.MeshPhysicalMaterial({
            color: atom.color,
            roughness: 0.18,
            metalness: 0.08,
            clearcoat: 0.85,
            clearcoatRoughness: 0.12,
          });
          disposableGeos.push(geo);
          disposableMats.push(mat);
          const mesh = new THREE.Mesh(geo, mat);
          const bp = new THREE.Vector3(...atom.pos);
          mesh.position.copy(bp);
          stageGroup.add(mesh);
          chemAtomNodes.push({ mesh, basePos: bp, phaseOffset: i * 1.15 });
        });

        def.bonds.forEach((b) => {
          const pa = new THREE.Vector3(...def.atoms[b.a].pos);
          const pb = new THREE.Vector3(...def.atoms[b.b].pos);
          if (b.order === 1) {
            const cyl = makeCylinderBetween(pa, pb, 0.11, bondMat);
            disposableGeos.push(cyl.geometry);
            stageGroup.add(cyl);
          } else {
            const offset = new THREE.Vector3(0, 0.11, 0);
            if (Math.abs(pa.y - pb.y) > 0.5) offset.set(0, 0, 0.11);
            const c1 = makeCylinderBetween(pa.clone().add(offset), pb.clone().add(offset), 0.075, bondMat);
            const c2 = makeCylinderBetween(pa.clone().sub(offset), pb.clone().sub(offset), 0.075, bondMat);
            disposableGeos.push(c1.geometry, c2.geometry);
            stageGroup.add(c1, c2);
          }
        });

        if (def.hasPiRing) {
          const torusGeo = new THREE.TorusGeometry(1.65, 0.32, 20, 64);
          const piMatTop = new THREE.MeshPhysicalMaterial({
            color: 0x06b6d4,
            emissive: 0x0891b2,
            emissiveIntensity: 0.25,
            transparent: true,
            opacity: s.orbitalOpacity,
            roughness: 0.2,
          });
          const piMatBot = new THREE.MeshPhysicalMaterial({
            color: 0xf59e0b,
            emissive: 0xd97706,
            emissiveIntensity: 0.2,
            transparent: true,
            opacity: s.orbitalOpacity,
            roughness: 0.2,
          });
          disposableGeos.push(torusGeo);
          disposableMats.push(piMatTop, piMatBot);
          const topRing = new THREE.Mesh(torusGeo, piMatTop);
          topRing.rotation.x = Math.PI / 2;
          topRing.position.y = 0.68;
          const botRing = new THREE.Mesh(torusGeo, piMatBot);
          botRing.rotation.x = Math.PI / 2;
          botRing.position.y = -0.68;
          stageGroup.add(topRing, botRing);
          chemOrbitalMeshes.push(topRing, botRing);
        } else if (def.dipoleDir) {
          const arrowGeo = new THREE.SphereGeometry(0.95, 24, 18);
          const cloudMat = new THREE.MeshPhysicalMaterial({
            color: 0x06b6d4,
            transparent: true,
            opacity: s.orbitalOpacity * 0.75,
            roughness: 0.2,
          });
          disposableGeos.push(arrowGeo);
          disposableMats.push(cloudMat);
          const loneCloud = new THREE.Mesh(arrowGeo, cloudMat);
          loneCloud.scale.set(1.15, 0.85, 1.35);
          loneCloud.position.set(0, 1.05, 0);
          stageGroup.add(loneCloud);
          chemOrbitalMeshes.push(loneCloud);
        } else {
          // Symmetric sp/sp3 valence shell envelope
          const envGeo = new THREE.SphereGeometry(1.9, 24, 18);
          const envMat = new THREE.MeshPhysicalMaterial({
            color: 0x22d3ee,
            transparent: true,
            opacity: s.orbitalOpacity * 0.32,
            roughness: 0.25,
          });
          disposableGeos.push(envGeo);
          disposableMats.push(envMat);
          const envMesh = new THREE.Mesh(envGeo, envMat);
          stageGroup.add(envMesh);
          chemOrbitalMeshes.push(envMesh);
        }
      } else if (s.bioSimId === 'dna_helix') {
        // B-Form DNA Double Helix (18 base pairs)
        const pairs = 18;
        const phosGeo = new THREE.SphereGeometry(0.22, 18, 14);
        const baseGeo = new THREE.SphereGeometry(0.18, 16, 12);
        const phosMatA = new THREE.MeshPhysicalMaterial({ color: 0x06b6d4, clearcoat: 0.7, roughness: 0.25 });
        const phosMatB = new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, clearcoat: 0.7, roughness: 0.25 });
        const matAT = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.3 });
        const matGC = new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.3 });
        const rungMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4 });
        disposableGeos.push(phosGeo, baseGeo);
        disposableMats.push(phosMatA, phosMatB, matAT, matGC, rungMat);

        for (let i = 0; i < pairs; i++) {
          const y = (i - (pairs - 1) / 2) * 0.42;
          const baseAngle = i * 0.62;
          const isGC = i % 2 === 0;

          const gA = new THREE.Group();
          const pA = new THREE.Mesh(phosGeo, phosMatA);
          const bA = new THREE.Mesh(baseGeo, isGC ? matGC : matAT);
          bA.position.x = -0.65;
          gA.add(pA, bA);
          stageGroup.add(gA);
          dnaStrandA.push({ group: gA, baseAngle, y });

          const gB = new THREE.Group();
          const pB = new THREE.Mesh(phosGeo, phosMatB);
          const bB = new THREE.Mesh(baseGeo, isGC ? matAT : matGC);
          bB.position.x = 0.65;
          gB.add(pB, bB);
          stageGroup.add(gB);
          dnaStrandB.push({ group: gB, baseAngle, y });

          const rungGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.5, 10);
          rungGeo.rotateZ(Math.PI / 2);
          disposableGeos.push(rungGeo);
          const rung = new THREE.Mesh(rungGeo, rungMat);
          stageGroup.add(rung);
          dnaRungMeshes.push({ mesh: rung, y, angle: baseAngle });
        }
      } else {
        // Hemoglobin Quaternary Tetramer + Heme Porphyrins + Bohr O2 Ligands
        const offsets: [number, number, number][] = [
          [-1.35, 1.05, 0.7],
          [1.35, 1.05, -0.7],
          [-1.25, -1.05, -0.7],
          [1.25, -1.05, 0.7],
        ];
        const globinGeo = new THREE.SphereGeometry(0.95, 24, 18);
        const hemeGeo = new THREE.TorusGeometry(0.42, 0.08, 14, 32);
        const feGeo = new THREE.SphereGeometry(0.18, 16, 12);
        const o2Geo = new THREE.SphereGeometry(0.24, 18, 14);
        const alphaMat = new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, roughness: 0.35, transparent: true, opacity: 0.58 });
        const betaMat = new THREE.MeshPhysicalMaterial({ color: 0x6366f1, roughness: 0.35, transparent: true, opacity: 0.58 });
        const hemeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.45 });
        const feMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.4, metalness: 0.7 });
        const o2Mat = new THREE.MeshPhysicalMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.65, clearcoat: 0.9 });
        disposableGeos.push(globinGeo, hemeGeo, feGeo, o2Geo);
        disposableMats.push(alphaMat, betaMat, hemeMat, feMat, o2Mat);

        offsets.forEach((pos, idx) => {
          const g = new THREE.Group();
          const globin = new THREE.Mesh(globinGeo, idx < 2 ? alphaMat : betaMat);
          globin.scale.set(1.08, 0.92, 1.0);
          const heme = new THREE.Mesh(hemeGeo, hemeMat);
          heme.rotation.x = Math.PI / 2;
          const fe = new THREE.Mesh(feGeo, feMat);
          const o2 = new THREE.Mesh(o2Geo, o2Mat);
          o2.position.set(0, 0.52, 0);
          g.add(globin, heme, fe, o2);
          g.position.set(...pos);
          stageGroup.add(g);
          hemoSubunits.push({ group: g, basePos: new THREE.Vector3(...pos), o2Sphere: o2, idx });
        });
      }
    };

    rebuildSceneRef.current = buildStage;
    buildStage();

    let disposed = false;
    let rafId = 0;
    const clock = new THREE.Clock();
    let elapsed = 0;

    const animate = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const s = stateRef.current;
      if (s.playing) elapsed += dt;

      if (s.mode === 'chemistry') {
        stageGroup.rotation.y += s.playing ? dt * 0.25 : 0;
        const amp = s.vibrationAmplitude * 0.14;
        chemAtomNodes.forEach((n) => {
          const vib = s.playing ? Math.sin(elapsed * 5.2 + n.phaseOffset) * amp : 0;
          n.mesh.position.set(
            n.basePos.x * (1 + vib * 0.35),
            n.basePos.y + vib * 0.5,
            n.basePos.z * (1 + vib * 0.35)
          );
        });
        chemOrbitalMeshes.forEach((m) => {
          const mat = m.material as THREE.MeshPhysicalMaterial;
          mat.opacity = s.orbitalOpacity * (s.moleculeId === 'benzene' ? 0.65 : 0.45);
        });
      } else if (s.bioSimId === 'dna_helix') {
        stageGroup.rotation.y += s.playing ? dt * 0.28 : 0;
        // Denaturation unwinds strands & separates hydrogen-bonded base pairs above ~78 °C
        const meltFraction = Math.max(0, Math.min(1, (s.dnaTempC - 68) / 28));
        const radialSpread = 1.45 + meltFraction * 1.15;
        const twistScale = 1 - meltFraction * 0.42;

        dnaStrandA.forEach((n, idx) => {
          const ang = n.baseAngle * twistScale;
          const bob = s.playing ? Math.sin(elapsed * 2 + idx * 0.3) * 0.03 : 0;
          n.group.position.set(Math.cos(ang) * radialSpread, n.y + bob, Math.sin(ang) * radialSpread);
          n.group.rotation.y = -ang;
        });
        dnaStrandB.forEach((n, idx) => {
          const ang = n.baseAngle * twistScale + Math.PI;
          const bob = s.playing ? Math.sin(elapsed * 2 + idx * 0.3) * 0.03 : 0;
          n.group.position.set(Math.cos(ang) * radialSpread, n.y + bob, Math.sin(ang) * radialSpread);
          n.group.rotation.y = -ang + Math.PI;
        });
        dnaRungMeshes.forEach((r) => {
          const ang = r.angle * twistScale;
          r.mesh.position.set(0, r.y, 0);
          r.mesh.rotation.y = -ang;
          const mat = r.mesh.material as THREE.MeshStandardMaterial;
          mat.transparent = meltFraction > 0.05;
          mat.opacity = Math.max(0.08, 1 - meltFraction * 0.92);
        });
      } else {
        // Bohr shift changes P50 and T-vs-R relaxed quaternary oxygen affinity
        stageGroup.rotation.y += s.playing ? dt * 0.22 : 0;
        const bohrLogP50 = Math.log10(26.8) + 0.48 * (7.4 - s.bloodPh) + 0.0025 * (s.pCo2MmHg - 40);
        const p50 = Math.pow(10, bohrLogP50);
        const po2Tissue = 42; // capillary benchmark
        const satFrac = Math.pow(po2Tissue, 2.8) / (Math.pow(po2Tissue, 2.8) + Math.pow(p50, 2.8));
        const rStateExpand = 0.88 + satFrac * 0.26;
        const boundCount = Math.round(satFrac * 4);

        hemoSubunits.forEach((sub) => {
          sub.group.position.copy(sub.basePos).multiplyScalar(rStateExpand);
          const isBound = sub.idx < boundCount;
          const targetY = isBound ? 0.44 : 1.75 + Math.sin(elapsed * 2 + sub.idx) * 0.32;
          sub.o2Sphere.position.y = THREE.MathUtils.damp(sub.o2Sphere.position.y, targetY, 5, dt);
          const mat = sub.o2Sphere.material as THREE.MeshPhysicalMaterial;
          mat.emissiveIntensity = isBound ? 0.9 : 0.25;
        });
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      camera.aspect = w / 400;
      camera.updateProjectionMatrix();
      renderer.setSize(w, 400);
    };
    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      controls.dispose();
      clearStage();
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  const headerLabel =
    mode === 'chemistry'
      ? getMoleculeDefinition(moleculeId).formula
      : bioSimId === 'dna_helix'
        ? `B-DNA Double Helix · ${dnaTempC}°C Thermal Denaturation`
        : `Hemoglobin Tetramer · Bohr pH ${bloodPh.toFixed(2)} / pCO₂ ${pCo2MmHg} mmHg`;

  return (
    <div className="relative rounded-lg overflow-hidden border border-stone-200 dark:border-slate-800 bg-[#07090E]">
      <div ref={mountRef} className="w-full h-[400px]" />
      {!hudHidden && (
        <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-md border border-slate-700/80 bg-[#0E131D]/92 text-[11px] font-mono text-slate-300">
          <span>{headerLabel}</span>
          <span className="text-slate-400">Drag to orbit · Scroll to zoom · Press H to hide HUD</span>
        </div>
      )}
    </div>
  );
};
