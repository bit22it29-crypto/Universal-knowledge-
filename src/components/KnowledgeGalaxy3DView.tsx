import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BookOpen, Eye, EyeOff, Layers, Orbit, RotateCcw, Route, Search } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Discipline, GraphEdge, GraphNode } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { KnowledgeGraphView } from './KnowledgeGraphView.tsx';

interface KnowledgeGalaxy3DViewProps {
  disciplines: Discipline[];
  darkMode: boolean;
  initialPathFromId?: string;
  initialPathToId?: string;
  onOpenArticle: (id: string) => void;
}

const DISC_COLORS: Record<string, string> = {
  'disc-natural-sciences': '#06B6D4',
  'disc-mathematics': '#3B82F6',
  'disc-computer-science': '#8B5CF6',
  'disc-medicine': '#10B981',
  'disc-humanities': '#F59E0B',
  'disc-social-sciences': '#EC4899',
  'disc-arts': '#F97316',
  'disc-space': '#6366F1',
  'disc-economics': '#14B8A6',
  'disc-law': '#84CC16',
  'disc-engineering': '#0EA5E9',
  'disc-emerging': '#A855F7',
};

interface PositionedNode3D {
  node: GraphNode;
  basePos: THREE.Vector3;
  pos: THREE.Vector3;
  color: string;
}

function fibonacciSpherePoint(index: number, total: number, radius: number): THREE.Vector3 {
  const phi = Math.acos(1 - (2 * (index + 0.5)) / Math.max(1, total));
  const theta = Math.PI * (1 + Math.sqrt(5)) * index;
  return new THREE.Vector3(
    radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi) * 0.68,
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

export const KnowledgeGalaxy3DView: React.FC<KnowledgeGalaxy3DViewProps> = ({
  disciplines,
  darkMode,
  initialPathFromId,
  initialPathToId,
  onOpenArticle,
}) => {
  const [renderMode, setRenderMode] = useState<'3d' | '2d'>('3d');
  const [webglFallbackNotice, setWebglFallbackNotice] = useState<string | null>(null);
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [disciplineFilter, setDisciplineFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [clusterSpread, setClusterSpread] = useState(1.0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [hudHidden, setHudHidden] = useState(false);

  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [hoveredNode, setHoveredNode] = useState<{ node: GraphNode; x: number; y: number } | null>(null);
  const [pathFromId, setPathFromId] = useState(initialPathFromId || '');
  const [pathToId, setPathToId] = useState(initialPathToId || '');
  const [showPathTracer, setShowPathTracer] = useState(false);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const flyTargetRef = useRef<{ camPos: THREE.Vector3; lookAt: THREE.Vector3 } | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const spreadRef = useRef(clusterSpread);
  spreadRef.current = clusterSpread;
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;
  const darkModeRef = useRef(darkMode);
  darkModeRef.current = darkMode;

  useEffect(() => {
    if (initialPathFromId) {
      setPathFromId(initialPathFromId);
      setShowPathTracer(true);
    }
    if (initialPathToId) {
      setPathToId(initialPathToId);
      setShowPathTracer(true);
    }
  }, [initialPathFromId, initialPathToId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key.toLowerCase() === 'h') {
        setHudHidden((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let active = true;
    api
      .getGraph(disciplineFilter)
      .then((res) => {
        if (!active) return;
        setNodes(res.nodes);
        setEdges(res.edges);
        const validIds = new Set(res.nodes.map((n) => n.id));
        if (res.nodes.length >= 2) {
          setPathFromId((prev) => (prev && validIds.has(prev) ? prev : res.nodes[0].id));
          setPathToId((prev) => (prev && validIds.has(prev) ? prev : res.nodes[Math.min(4, res.nodes.length - 1)].id));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [disciplineFilter]);

  const shortestPath = useMemo(() => {
    if (!pathFromId || !pathToId || pathFromId === pathToId) return null;
    const adj = new Map<string, Array<{ neighbor: string; edgeId: string }>>();
    for (const e of edges) {
      if (!adj.has(e.source)) adj.set(e.source, []);
      if (!adj.has(e.target)) adj.set(e.target, []);
      adj.get(e.source)!.push({ neighbor: e.target, edgeId: e.id });
      adj.get(e.target)!.push({ neighbor: e.source, edgeId: e.id });
    }
    const queue: string[] = [pathFromId];
    const visited = new Set<string>([pathFromId]);
    const parent = new Map<string, { prev: string; edgeId: string }>();

    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (curr === pathToId) {
        const nodeIds: string[] = [];
        const edgeIds = new Set<string>();
        let trace = pathToId;
        while (trace !== pathFromId) {
          nodeIds.unshift(trace);
          const p = parent.get(trace)!;
          edgeIds.add(p.edgeId);
          trace = p.prev;
        }
        nodeIds.unshift(pathFromId);
        return { nodeIds, edgeIds };
      }
      for (const next of adj.get(curr) || []) {
        if (!visited.has(next.neighbor)) {
          visited.add(next.neighbor);
          parent.set(next.neighbor, { prev: curr, edgeId: next.edgeId });
          queue.push(next.neighbor);
        }
      }
    }
    return null;
  }, [pathFromId, pathToId, edges]);

  // Deterministic 3D spatial clustering by division (A-L)
  const positionedNodes = useMemo<PositionedNode3D[]>(() => {
    const discIds = disciplines.map((d) => d.id);
    const byDisc = new Map<string, GraphNode[]>();
    for (const n of nodes) {
      const list = byDisc.get(n.disciplineId) || [];
      list.push(n);
      byDisc.set(n.disciplineId, list);
    }

    const out: PositionedNode3D[] = [];
    for (const [discId, groupNodes] of byDisc.entries()) {
      const dIndex = Math.max(0, discIds.indexOf(discId));
      const sectorCenter = fibonacciSpherePoint(dIndex, Math.max(12, discIds.length), 18);
      const color = DISC_COLORS[discId] || '#06B6D4';

      groupNodes.forEach((n, idx) => {
        const local = fibonacciSpherePoint(idx, Math.max(1, groupNodes.length), 4.6);
        const basePos = sectorCenter.clone().add(local);
        out.push({
          node: n,
          basePos,
          pos: basePos.clone().multiplyScalar(clusterSpread),
          color,
        });
      });
    }
    return out;
  }, [nodes, disciplines, clusterSpread]);

  useEffect(() => {
    if (renderMode !== '3d') return;
    const container = mountRef.current;
    if (!container || positionedNodes.length === 0) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglFallbackNotice('WebGL unavailable in current browser environment — displaying 2D topological graph.');
      setRenderMode('2d');
      return;
    }

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererString = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareWebGL = /SwiftShader|llvmpipe|Software/i.test(rendererString);

    renderer.setPixelRatio(isSoftwareWebGL ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 900, container.clientHeight || 580);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFallbackNotice('WebGL context interrupted — switched cleanly to interactive 2D topology view.');
      setRenderMode('2d');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(darkModeRef.current ? 0x07090e : 0xf1f5f9);
    scene.fog = new THREE.FogExp2(darkModeRef.current ? 0x07090e : 0xf1f5f9, 0.0085);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const width = container.clientWidth || 900;
    const height = container.clientHeight || 580;
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.2, 220);
    camera.position.set(0, 14, 48);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 8;
    controls.maxDistance = 95;
    controlsRef.current = controls;

    // Cancel camera animation immediately when user grabs the viewport
    const onControlStart = () => {
      flyTargetRef.current = null;
    };
    controls.addEventListener('start', onControlStart);

    // Subtle key & fill lighting
    const hemi = new THREE.HemisphereLight(0x94a3b8, 0x0f172a, 0.7);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(22, 34, 18);
    scene.add(keyLight);

    // Orbital reference rings in the equatorial plane
    const ringGroup = new THREE.Group();
    [12, 20, 28].forEach((r, idx) => {
      const ringGeo = new THREE.RingGeometry(r - 0.04, r + 0.04, 96);
      ringGeo.rotateX(Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: darkModeRef.current ? 0x1e293b : 0xcbd5e1,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.5 - idx * 0.1,
      });
      ringGroup.add(new THREE.Mesh(ringGeo, ringMat));
    });
    scene.add(ringGroup);

    // Subtle deep-field points backdrop
    const starCount = isSoftwareWebGL ? 260 : 650;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const p = fibonacciSpherePoint(i, starCount, 58 + (i % 19) * 1.4);
      starPositions[i * 3] = p.x;
      starPositions[i * 3 + 1] = p.y * 1.3;
      starPositions[i * 3 + 2] = p.z;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.28,
      color: darkModeRef.current ? 0x64748b : 0x94a3b8,
      transparent: true,
      opacity: 0.65,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Concept Nodes as PBR spheres (pickable mesh group on Layer 1)
    const nodeGroup = new THREE.Group();
    scene.add(nodeGroup);

    const sphereHigh = new THREE.SphereGeometry(0.68, 22, 16);
    const sphereCore = new THREE.SphereGeometry(0.45, 16, 12);
    const pickMeshes: THREE.Mesh[] = [];
    const nodePosMap = new Map<string, THREE.Vector3>();
    const qLower = searchQuery.trim().toLowerCase();
    const pathSet = new Set(shortestPath?.nodeIds || []);

    positionedNodes.forEach((pn) => {
      nodePosMap.set(pn.node.id, pn.pos);
      const isHighlighted =
        (qLower && pn.node.label.toLowerCase().includes(qLower)) ||
        pathSet.has(pn.node.id) ||
        selectedNode?.id === pn.node.id;

      const mat = new THREE.MeshPhysicalMaterial({
        color: isHighlighted ? 0xf59e0b : new THREE.Color(pn.color),
        roughness: 0.25,
        metalness: 0.18,
        clearcoat: 0.6,
        emissive: isHighlighted ? new THREE.Color(0xf59e0b) : new THREE.Color(pn.color),
        emissiveIntensity: isHighlighted ? 0.55 : pn.node.articleId ? 0.22 : 0.08,
      });

      const mesh = new THREE.Mesh(pn.node.articleId ? sphereHigh : sphereCore, mat);
      mesh.position.copy(pn.pos);
      mesh.scale.setScalar(isHighlighted ? 1.42 : 1.0);
      mesh.userData = { graphNode: pn.node, baseColor: pn.color };
      mesh.layers.enable(1);
      nodeGroup.add(mesh);
      pickMeshes.push(mesh);
    });

    // Edge Filaments
    const validEdges = edges.filter((e) => nodePosMap.has(e.source) && nodePosMap.has(e.target));
    const lineVerts = new Float32Array(validEdges.length * 6);
    const lineColors = new Float32Array(validEdges.length * 6);
    const pathEdgeSet = shortestPath?.edgeIds || new Set<string>();
    const defaultEdgeCol = new THREE.Color(darkModeRef.current ? 0x334155 : 0x94a3b8);
    const activeEdgeCol = new THREE.Color(0xf59e0b);
    const cyanCol = new THREE.Color(0x06b6d4);

    validEdges.forEach((edge, i) => {
      const a = nodePosMap.get(edge.source)!;
      const b = nodePosMap.get(edge.target)!;
      lineVerts[i * 6 + 0] = a.x;
      lineVerts[i * 6 + 1] = a.y;
      lineVerts[i * 6 + 2] = a.z;
      lineVerts[i * 6 + 3] = b.x;
      lineVerts[i * 6 + 4] = b.y;
      lineVerts[i * 6 + 5] = b.z;

      const isPath = pathEdgeSet.has(edge.id);
      const isSelectedAdj = selectedNode && (edge.source === selectedNode.id || edge.target === selectedNode.id);
      const col = isPath ? activeEdgeCol : isSelectedAdj ? cyanCol : defaultEdgeCol;
      lineColors[i * 6 + 0] = col.r;
      lineColors[i * 6 + 1] = col.g;
      lineColors[i * 6 + 2] = col.b;
      lineColors[i * 6 + 3] = col.r;
      lineColors[i * 6 + 4] = col.g;
      lineColors[i * 6 + 5] = col.b;
    });

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(lineVerts, 3));
    lineGeo.setAttribute('color', new THREE.BufferAttribute(lineColors, 3));
    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: pathEdgeSet.size > 0 ? 0.85 : 0.45,
    });
    const edgeLines = new THREE.LineSegments(lineGeo, lineMat);
    scene.add(edgeLines);

    // Raycasting on LAYER 1 only
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const updateHover = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickMeshes, false);
      if (hits.length > 0) {
        const hitNode = hits[0].object.userData.graphNode as GraphNode;
        renderer.domElement.style.cursor = 'pointer';
        setHoveredNode({ node: hitNode, x: clientX - rect.left, y: clientY - rect.top });
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredNode(null);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      updateHover(e.clientX, e.clientY);
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickMeshes, false);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const hitNode = hitObj.userData.graphNode as GraphNode;
        setSelectedNode(hitNode);
        const worldPos = new THREE.Vector3();
        hitObj.getWorldPosition(worldPos);
        const offset = camera.position.clone().sub(controls.target).normalize().multiplyScalar(14);
        flyTargetRef.current = {
          camPos: worldPos.clone().add(offset),
          lookAt: worldPos.clone(),
        };
        requestRenderRef.current();
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 900;
      const h = container.clientHeight || 580;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRenderRef.current();
    };
    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);

    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let lastTime = performance.now();

    const renderFrame = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (flyTargetRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, flyTargetRef.current.camPos.x, 4.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, flyTargetRef.current.camPos.y, 4.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, flyTargetRef.current.camPos.z, 4.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, flyTargetRef.current.lookAt.x, 5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, flyTargetRef.current.lookAt.y, 5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, flyTargetRef.current.lookAt.z, 5, dt);
        if (camera.position.distanceTo(flyTargetRef.current.camPos) < 0.08) {
          flyTargetRef.current = null;
        }
      }

      controls.autoRotate = Boolean(autoRotateRef.current && !prefersReduced && !flyTargetRef.current);
      controls.autoRotateSpeed = 0.55;
      controls.update();

      renderer.render(scene, camera);

      const shouldContinue = autoRotateRef.current || Boolean(flyTargetRef.current);
      if (shouldContinue && !prefersReduced) {
        if (isSoftwareWebGL) {
          timerId = window.setTimeout(() => {
            rafId = requestAnimationFrame(renderFrame);
          }, 34);
        } else {
          rafId = requestAnimationFrame(renderFrame);
        }
      } else {
        rafId = 0;
      }
    };

    const requestRender = () => {
      if (disposed || rafId !== 0) return;
      rafId = requestAnimationFrame(renderFrame);
    };
    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    // Initial render
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      resizeObs.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', requestRender);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      sphereHigh.dispose();
      sphereCore.dispose();
      starGeo.dispose();
      starMat.dispose();
      lineGeo.dispose();
      lineMat.dispose();
      pickMeshes.forEach((m) => {
        if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
        else m.material.dispose();
      });
      ringGroup.children.forEach((child) => {
        const mesh = child as THREE.Mesh;
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      });
      envTarget.dispose();
      renderer.dispose();
    };
  }, [renderMode, positionedNodes, edges, shortestPath, searchQuery, selectedNode?.id, darkMode]);

  const handleResetOrbit = () => {
    if (!cameraRef.current || !controlsRef.current) return;
    flyTargetRef.current = {
      camPos: new THREE.Vector3(0, 14, 48),
      lookAt: new THREE.Vector3(0, 0, 0),
    };
    requestRenderRef.current();
  };

  if (renderMode === '2d') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-slate-800 pb-3">
          <div className="text-xs font-mono text-amber-600 dark:text-amber-400">
            {webglFallbackNotice || '2D Force-Directed Topology Matrix'}
          </div>
          <button
            type="button"
            onClick={() => {
              setWebglFallbackNotice(null);
              setRenderMode('3d');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-cyan-500/50 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 cursor-pointer"
          >
            <Orbit className="w-3.5 h-3.5" />
            <span>Switch to 3D Knowledge Galaxy</span>
          </button>
        </div>
        <KnowledgeGraphView
          disciplines={disciplines}
          initialPathFromId={pathFromId}
          initialPathToId={pathToId}
          onOpenArticle={onOpenArticle}
        />
      </div>
    );
  }

  const neighborEdges = selectedNode
    ? edges.filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
    : [];

  return (
    <div className="space-y-4 pb-6">
      {/* Compact Workstation Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-widest text-cyan-600 dark:text-cyan-400">
            Spatial Knowledge Constellation · WebGL Observatory
          </p>
          <h1 className="text-2xl font-display font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            3D Knowledge Galaxy
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Locate node in 3D space..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg bg-white dark:bg-[#0E131D] border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-cyan-500"
            />
          </div>
          <select
            value={disciplineFilter}
            onChange={(e) => setDisciplineFilter(e.target.value)}
            aria-label="Filter 3D galaxy by division"
            className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#0E131D] border border-slate-200 dark:border-slate-800"
          >
            <option value="all">All 12 Divisions (A–L)</option>
            {disciplines.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code}. {d.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowPathTracer((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              showPathTracer
                ? 'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D]'
            }`}
          >
            <Route className="w-3.5 h-3.5" />
            <span>Trace Bridge</span>
          </button>
          <button
            type="button"
            onClick={() => setRenderMode('2d')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] hover:border-cyan-500/60 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>2D Matrix</span>
          </button>
        </div>
      </div>

      {/* Shortest Path Configuration Strip (when toggled open) */}
      {showPathTracer && (
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] flex flex-wrap items-center gap-3 text-xs">
          <span className="font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">Epistemic Bridge</span>
          <select
            value={pathFromId}
            onChange={(e) => setPathFromId(e.target.value)}
            aria-label="Bridge origin node"
            className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800"
          >
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                From: {n.label}
              </option>
            ))}
          </select>
          <span className="font-mono text-slate-400">→</span>
          <select
            value={pathToId}
            onChange={(e) => setPathToId(e.target.value)}
            aria-label="Bridge target node"
            className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800"
          >
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                To: {n.label}
              </option>
            ))}
          </select>
          {shortestPath ? (
            <span className="font-mono text-amber-600 dark:text-amber-300 tabular-nums">
              {shortestPath.nodeIds.length - 1} hops:{' '}
              {shortestPath.nodeIds.map((id) => nodes.find((n) => n.id === id)?.label || id).join(' → ')}
            </span>
          ) : (
            <span className="text-slate-500 dark:text-slate-400">Select two connected concepts to trace in amber.</span>
          )}
        </div>
      )}

      {/* Split 3D Viewport + Side Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* 3D Interactive Stage */}
        <div className="xl:col-span-8 relative rounded-xl border border-slate-200 dark:border-slate-800 bg-[#07090E] overflow-hidden min-h-[540px]">
          <div ref={mountRef} className="w-full h-[560px]" />

          {/* Solid crisp hover readout near pointer (zero backdrop-blur over WebGL) */}
          {hoveredNode && (
            <div
              className="pointer-events-none absolute z-20 px-2.5 py-1.5 rounded border border-slate-700 bg-[#0E131D] text-slate-100 text-xs shadow-lg max-w-[240px]"
              style={{
                left: Math.min(hoveredNode.x + 14, 520),
                top: Math.max(12, hoveredNode.y - 12),
              }}
            >
              <div className="font-mono text-[10px] text-cyan-400">{hoveredNode.node.disciplineName}</div>
              <div className="font-medium truncate">{hoveredNode.node.label}</div>
            </div>
          )}

          {/* Top-left compact live telemetry readout */}
          {!hudHidden && (
            <div className="pointer-events-none absolute top-3 left-3 z-10 px-3 py-1.5 rounded border border-slate-300 dark:border-slate-800 bg-white dark:bg-[#0E131D] text-[11px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">
              {nodes.length} Nodes · {edges.length} Bridges · Drag to Orbit · Click to Inspect
            </div>
          )}

          {/* Unified Bottom Dock for Camera & Zen Controls */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center gap-3 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E131D] text-xs shadow-xl">
            {!hudHidden && (
              <>
                <button
                  type="button"
                  onClick={handleResetOrbit}
                  className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:text-cyan-500 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Camera</span>
                </button>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  <span className="font-mono text-[11px]">Spread</span>
                  <input
                    type="range"
                    min={0.65}
                    max={1.45}
                    step={0.05}
                    value={clusterSpread}
                    onChange={(e) => setClusterSpread(Number(e.target.value))}
                    className="w-20 accent-cyan-500 cursor-pointer"
                  />
                </label>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={autoRotate}
                    onChange={(e) => setAutoRotate(e.target.checked)}
                    className="accent-cyan-500"
                  />
                  <span>Orbit Drift</span>
                </label>
                <span className="text-slate-300 dark:text-slate-700">|</span>
              </>
            )}
            <button
              type="button"
              onClick={() => setHudHidden((h) => !h)}
              className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-cyan-500 cursor-pointer whitespace-nowrap"
            >
              {hudHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{hudHidden ? 'Show HUD (H)' : 'Zen (H)'}</span>
            </button>
          </div>
        </div>

        {/* Side Concept Telemetry Inspector */}
        <aside className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 flex flex-col justify-between space-y-5">
          {selectedNode ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                  {selectedNode.disciplineName} · {selectedNode.kind}
                </div>
                <h2 className="text-xl font-display font-semibold text-slate-900 dark:text-slate-100">
                  {selectedNode.label}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{selectedNode.summary}</p>
              </div>

              {selectedNode.articleId && (
                <button
                  type="button"
                  onClick={() => onOpenArticle(selectedNode.articleId!)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 hover:opacity-90 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Open Full Monograph</span>
                </button>
              )}

              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Connected Concepts ({neighborEdges.length})
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {neighborEdges.map((edge) => {
                    const otherId = edge.source === selectedNode.id ? edge.target : edge.source;
                    const other = nodes.find((n) => n.id === otherId);
                    return (
                      <button
                        key={edge.id}
                        type="button"
                        onClick={() => other && setSelectedNode(other)}
                        className="w-full text-left p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-cyan-500/60 text-xs space-y-1 cursor-pointer"
                      >
                        <div className="font-mono text-cyan-600 dark:text-cyan-400">
                          {edge.type.replace(/_/g, ' ')} → {other?.label || otherId}
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 line-clamp-2">{edge.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                Constellation Inspector
              </div>
              <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                Twelve Orbital Knowledge Divisions
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Concepts cluster in 3D space across Divisions A–L. Click any sphere to fly the orbital camera, inspect typed dependencies, or open its full multilingual monograph.
              </p>
              <div className="grid grid-cols-1 gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 max-h-64 overflow-y-auto">
                {disciplines.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDisciplineFilter(disciplineFilter === d.id ? 'all' : d.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded text-xs flex items-center justify-between gap-2 cursor-pointer border ${
                      disciplineFilter === d.id
                        ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                        : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: DISC_COLORS[d.id] || '#06B6D4' }}
                      />
                      <span className="truncate">
                        {d.code}. {d.name}
                      </span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                      {nodes.filter((n) => n.disciplineId === d.id).length}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
            <span>Amber = Search / Shortest Path</span>
            <span>H = Zen HUD</span>
          </div>
        </aside>
      </div>
    </div>
  );
};
