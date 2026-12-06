import { BookOpen, Box, FlaskConical, Pause, Play, RotateCcw } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useWorkstation } from '../context/WorkstationContext.tsx';
import { compileMathExpression, numericalIntegralSimpson } from '../lib/mathParser.ts';
import { PhysicsLab3DStage } from './PhysicsLab3DStage.tsx';
import { PythonSandboxPanel } from './PythonSandboxPanel.tsx';
import {
  BiologySimulationId,
  ChemistryMoleculeId,
  ScienceLab3DStage,
} from './ScienceLab3DStage.tsx';

export type LabTab = 'calculus' | 'quantum' | 'orbital' | 'chemistry' | 'biology' | 'python';

interface ComputationalLabViewProps {
  darkMode?: boolean;
  initialTab?: LabTab;
  initialExpression?: string;
  onOpenArticleBySlug: (slugOrTitle: string) => void;
}

const MATH_PRESETS = [
  { label: 'Damped Oscillation', expr: 'sin(2*x) * exp(-0.18*abs(x))', min: -6, max: 6, a: 0, b: 3.14 },
  { label: 'Gaussian Distribution', expr: 'exp(-(x^2)/2) / sqrt(2*pi)', min: -4, max: 4, a: -1, b: 1 },
  { label: 'Harmonic Interference', expr: 'cos(x) + 0.5*cos(3*x)', min: -6.28, max: 6.28, a: -1.5, b: 1.5 },
  { label: 'Cubic Roots', expr: '0.2*x^3 - 1.2*x + 0.4', min: -4, max: 4, a: -2, b: 2 },
  { label: 'Sigmoid Logistic', expr: '1 / (1 + exp(-2*x))', min: -5, max: 5, a: -2, b: 2 },
];

export const ComputationalLabView: React.FC<ComputationalLabViewProps> = ({
  darkMode = true,
  initialTab,
  initialExpression,
  onOpenArticleBySlug,
}) => {
  const { setActiveLabContext, registerLabController, updateLabTelemetry } = useWorkstation();
  const [tab, setTab] = useState<LabTab>(initialTab || 'calculus');
  const [physicsDimMode, setPhysicsDimMode] = useState<'3d' | '2d'>('3d');

  // --- Tab 1: Calculus & Equation Plotter ---
  const [expr, setExpr] = useState(initialExpression || 'sin(2*x) * exp(-0.18*abs(x))');

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialExpression) {
      setTab('calculus');
      setExpr(initialExpression);
    }
  }, [initialExpression]);
  const [xMin, setXMin] = useState(-6);
  const [xMax, setXMax] = useState(6);
  const [intA, setIntA] = useState(0);
  const [intB, setIntB] = useState(3.14);
  const [showDerivative, setShowDerivative] = useState(true);
  const [hoverX, setHoverX] = useState<number | null>(null);

  // --- Tab 2: Quantum Wavefunction ---
  const [qN1, setQN1] = useState(2);
  const [qN2, setQN2] = useState(3);
  const [mixWeight, setMixWeight] = useState(0.35);
  const [boxWidthNm, setBoxWidthNm] = useState(1.2);
  const [qPlaying, setQPlaying] = useState(true);
  const [qPhase, setQPhase] = useState(0);

  // --- Tab 3: Keplerian Orbital Mechanics ---
  const [semiMajorAu, setSemiMajorAu] = useState(1.4);
  const [eccentricity, setEccentricity] = useState(0.42);
  const [stellarMassSolar, setStellarMassSolar] = useState(1.0);
  const [inclinationDeg, setInclinationDeg] = useState(24);
  const [orbPlaying, setOrbPlaying] = useState(true);
  const [meanAnomaly, setMeanAnomaly] = useState(0.4);

  // --- Tab 4: 3D Chemistry Molecular Orbitals ---
  const [moleculeId, setMoleculeId] = useState<ChemistryMoleculeId>('benzene');
  const [vibrationAmp, setVibrationAmp] = useState(0.45);
  const [orbitalOpacity, setOrbitalOpacity] = useState(0.55);
  const [chemPlaying, setChemPlaying] = useState(true);

  // --- Tab 5: 3D Biology (DNA & Bohr Hemoglobin) ---
  const [bioSimId, setBioSimId] = useState<BiologySimulationId>('hemoglobin_bohr');
  const [dnaTempC, setDnaTempC] = useState(37);
  const [bloodPh, setBloodPh] = useState(7.4);
  const [pCo2MmHg, setPCo2MmHg] = useState(40);
  const [bioPlaying, setBioPlaying] = useState(true);

  // --- Tab 6: Python Wasm Summary ---
  const [pythonSummary, setPythonSummary] = useState('RK4 Damped Oscillator');

  const bohrCurveData = useMemo(() => {
    const bohrLogP50 = Math.log10(26.8) + 0.48 * (7.4 - bloodPh) + 0.0025 * (pCo2MmHg - 40);
    const p50 = Math.pow(10, bohrLogP50);
    const hillN = 2.8;
    const satAt = (po2: number) => 100 * (Math.pow(po2, hillN) / (Math.pow(po2, hillN) + Math.pow(p50, hillN)));
    const baselineAt = (po2: number) => 100 * (Math.pow(po2, hillN) / (Math.pow(po2, hillN) + Math.pow(26.8, hillN)));
    const pts: Array<{ p: number; yActive: number; yBase: number }> = [];
    for (let p = 0; p <= 100; p += 2) {
      pts.push({ p, yActive: satAt(p), yBase: baselineAt(p) });
    }
    const tissueUnloadDelta = satAt(100) - satAt(40);
    return { p50, tissueSat40: satAt(40), arterialSat95: satAt(95), tissueUnloadDelta, pts };
  }, [bloodPh, pCo2MmHg]);

  useEffect(() => {
    let summary = '';
    if (tab === 'calculus') summary = `f(x) = ${expr}, integral [${intA.toFixed(1)}, ${intB.toFixed(1)}]`;
    else if (tab === 'quantum') summary = `1D Well n1=${qN1}, n2=${qN2}, mix=${Math.round(mixWeight * 100)}%, L=${boxWidthNm}nm`;
    else if (tab === 'orbital') summary = `Kepler a=${semiMajorAu}AU, e=${eccentricity}, i=${inclinationDeg}deg, M=${stellarMassSolar}Msun`;
    else if (tab === 'chemistry') summary = `3D Molecule=${moleculeId}, vib=${vibrationAmp.toFixed(2)}, orbitalOpacity=${orbitalOpacity.toFixed(2)}`;
    else if (tab === 'biology') {
      summary =
        bioSimId === 'dna_helix'
          ? `DNA B-Form Helix at ${dnaTempC}°C`
          : `Bohr Hemoglobin pH=${bloodPh.toFixed(2)}, pCO2=${pCo2MmHg}mmHg, P50=${bohrCurveData.p50.toFixed(1)}mmHg`;
    } else summary = `Python Wasm: ${pythonSummary}`;

    setActiveLabContext({
      domain: tab,
      presetName:
        tab === 'chemistry'
          ? moleculeId
          : tab === 'biology'
            ? bioSimId
            : tab === 'python'
              ? pythonSummary
              : tab,
      parametersSummary: summary,
    });

    const sliders: Record<string, string | number | boolean> =
      tab === 'calculus'
        ? { expr, intA, intB, xMin, xMax }
        : tab === 'quantum'
          ? { qN1, qN2, mixWeight, boxWidthNm }
          : tab === 'orbital'
            ? { semiMajorAu, eccentricity, stellarMassSolar, inclinationDeg }
            : tab === 'chemistry'
              ? { moleculeId, vibrationAmp, orbitalOpacity }
              : tab === 'biology'
                ? { bioSimId, dnaTempC, bloodPh, pCo2MmHg }
                : { pythonSummary };

    updateLabTelemetry({
      domain: tab,
      presetName:
        tab === 'chemistry'
          ? moleculeId
          : tab === 'biology'
            ? bioSimId
            : tab === 'python'
              ? pythonSummary
              : tab,
      sliders,
      metricsSummary: summary,
    });
  }, [
    tab,
    expr,
    intA,
    intB,
    xMin,
    xMax,
    qN1,
    qN2,
    mixWeight,
    boxWidthNm,
    semiMajorAu,
    eccentricity,
    inclinationDeg,
    stellarMassSolar,
    moleculeId,
    vibrationAmp,
    orbitalOpacity,
    bioSimId,
    dnaTempC,
    bloodPh,
    pCo2MmHg,
    bohrCurveData.p50,
    pythonSummary,
    setActiveLabContext,
    updateLabTelemetry,
  ]);

  // Register programmatic OS Agent controller for direct simulation parameter manipulation
  useEffect(() => {
    registerLabController({
      setParameters: async (params) => {
        const domain = (String(params.domain || tab) as LabTab);
        setTab(domain);
        if (domain === 'calculus') {
          const nextExpr = typeof params.expr === 'string' && params.expr.trim() ? params.expr.trim() : expr;
          const nextA = typeof params.intA === 'number' ? params.intA : intA;
          const nextB = typeof params.intB === 'number' ? params.intB : intB;
          setExpr(nextExpr);
          setIntA(nextA);
          setIntB(nextB);
          return {
            summary: `Updated Calculus plotter: f(x) = ${nextExpr}, integral bounds [${nextA.toFixed(2)}, ${nextB.toFixed(2)}].`,
            data: { domain, expr: nextExpr, intA: nextA, intB: nextB },
          };
        }
        if (domain === 'quantum') {
          const nextN1 = typeof params.qN1 === 'number' ? Math.max(1, Math.min(6, Math.round(params.qN1))) : qN1;
          const nextN2 = typeof params.qN2 === 'number' ? Math.max(1, Math.min(6, Math.round(params.qN2))) : qN2;
          const nextMix = typeof params.mixWeight === 'number' ? Math.max(0, Math.min(0.5, params.mixWeight)) : mixWeight;
          const nextL = typeof params.boxWidthNm === 'number' ? Math.max(0.5, Math.min(3.0, params.boxWidthNm)) : boxWidthNm;
          setQN1(nextN1);
          setQN2(nextN2);
          setMixWeight(nextMix);
          setBoxWidthNm(nextL);
          const e1 = 0.37603 / (nextL * nextL);
          const eN1 = e1 * nextN1 * nextN1;
          const eN2 = e1 * nextN2 * nextN2;
          const expectedE = (1 - nextMix) * eN1 + nextMix * eN2;
          return {
            summary: `Set 3D Quantum Well: n1=${nextN1} (E=${eN1.toFixed(3)} eV), n2=${nextN2} (E=${eN2.toFixed(3)} eV), L=${nextL.toFixed(1)} nm, <E>=${expectedE.toFixed(3)} eV.`,
            data: { domain, qN1: nextN1, qN2: nextN2, boxWidthNm: nextL, expectedE },
          };
        }
        if (domain === 'orbital') {
          const nextA = typeof params.semiMajorAu === 'number' ? Math.max(0.4, Math.min(3.2, params.semiMajorAu)) : semiMajorAu;
          const nextE = typeof params.eccentricity === 'number' ? Math.max(0, Math.min(0.82, params.eccentricity)) : eccentricity;
          const nextM = typeof params.stellarMassSolar === 'number' ? Math.max(0.4, Math.min(2.5, params.stellarMassSolar)) : stellarMassSolar;
          const nextI = typeof params.inclinationDeg === 'number' ? Math.max(0, Math.min(65, params.inclinationDeg)) : inclinationDeg;
          setSemiMajorAu(nextA);
          setEccentricity(nextE);
          setStellarMassSolar(nextM);
          setInclinationDeg(nextI);
          const period = Math.sqrt(Math.pow(nextA, 3) / nextM);
          return {
            summary: `Set 3D Kepler Orbit: a=${nextA.toFixed(2)} AU, e=${nextE.toFixed(2)}, M=${nextM.toFixed(2)} Msun, i=${nextI}deg -> Period T=${period.toFixed(2)} yr.`,
            data: { domain, semiMajorAu: nextA, eccentricity: nextE, periodYears: period },
          };
        }
        if (domain === 'chemistry') {
          const nextMol =
            typeof params.moleculeId === 'string' && ['benzene', 'water', 'methane', 'co2'].includes(params.moleculeId)
              ? (params.moleculeId as ChemistryMoleculeId)
              : moleculeId;
          const nextVib = typeof params.vibrationAmp === 'number' ? Math.max(0, Math.min(1, params.vibrationAmp)) : vibrationAmp;
          const nextOp = typeof params.orbitalOpacity === 'number' ? Math.max(0, Math.min(0.95, params.orbitalOpacity)) : orbitalOpacity;
          setMoleculeId(nextMol);
          setVibrationAmp(nextVib);
          setOrbitalOpacity(nextOp);
          return {
            summary: `Set 3D Chemistry stage: molecule=${nextMol}, vibration=${(nextVib * 100).toFixed(0)}%, orbitalOpacity=${(nextOp * 100).toFixed(0)}%.`,
            data: { domain, moleculeId: nextMol, vibrationAmp: nextVib, orbitalOpacity: nextOp },
          };
        }
        if (domain === 'biology') {
          const nextSim =
            typeof params.bioSimId === 'string' && ['hemoglobin_bohr', 'dna_helix'].includes(params.bioSimId)
              ? (params.bioSimId as BiologySimulationId)
              : bioSimId;
          const nextTemp = typeof params.dnaTempC === 'number' ? Math.max(20, Math.min(98, params.dnaTempC)) : dnaTempC;
          const nextPh = typeof params.bloodPh === 'number' ? Math.max(6.8, Math.min(7.6, params.bloodPh)) : bloodPh;
          const nextCo2 = typeof params.pCo2MmHg === 'number' ? Math.max(20, Math.min(80, params.pCo2MmHg)) : pCo2MmHg;
          setBioSimId(nextSim);
          setDnaTempC(nextTemp);
          setBloodPh(nextPh);
          setPCo2MmHg(nextCo2);
          const p50 = Math.pow(10, Math.log10(26.8) + 0.48 * (7.4 - nextPh) + 0.0025 * (nextCo2 - 40));
          return {
            summary:
              nextSim === 'dna_helix'
                ? `Set 3D Biology DNA Helix at T=${nextTemp}C.`
                : `Set 3D Bohr Hemoglobin: pH=${nextPh.toFixed(2)}, pCO2=${nextCo2} mmHg -> P50=${p50.toFixed(1)} mmHg.`,
            data: { domain, bioSimId: nextSim, p50, bloodPh: nextPh, dnaTempC: nextTemp },
          };
        }
        return { summary: `Activated ${domain} lab tab.` };
      },
    });
    return () => registerLabController(null);
  }, [
    registerLabController,
    tab,
    expr,
    intA,
    intB,
    qN1,
    qN2,
    mixWeight,
    boxWidthNm,
    semiMajorAu,
    eccentricity,
    stellarMassSolar,
    inclinationDeg,
    moleculeId,
    vibrationAmp,
    orbitalOpacity,
    bioSimId,
    dnaTempC,
    bloodPh,
    pCo2MmHg,
  ]);

  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    if ((tab === 'quantum' && qPlaying) || (tab === 'orbital' && orbPlaying)) {
      let last = performance.now();
      const tick = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (tab === 'quantum' && qPlaying) {
          setQPhase((p) => (p + dt * 2.2) % (Math.PI * 200));
        }
        if (tab === 'orbital' && orbPlaying) {
          setMeanAnomaly((m) => (m + dt * 0.85) % (Math.PI * 2));
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
      return () => {
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      };
    }
  }, [tab, qPlaying, orbPlaying]);

  // --- Calculus Calculations ---
  const calcData = useMemo(() => {
    try {
      const fn = compileMathExpression(expr);
      const samples = 220;
      const dx = (xMax - xMin) / samples;
      const points: Array<{ x: number; y: number; dy: number }> = [];
      let minY = Infinity;
      let maxY = -Infinity;
      let roots = 0;

      for (let i = 0; i <= samples; i++) {
        const x = xMin + i * dx;
        const y = fn(x);
        const h = 0.002;
        const dy = (fn(x + h) - fn(x - h)) / (2 * h);
        if (Number.isFinite(y)) {
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
          if (i > 0 && Number.isFinite(points[i - 1]?.y) && points[i - 1].y * y < 0) {
            roots++;
          }
        }
        points.push({ x, y, dy });
      }

      if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
        return { error: 'Expression produces non-finite values across the interval.', points: [] as typeof points, minY: -1, maxY: 1, integral: NaN, roots: 0, fn };
      }

      if (Math.abs(maxY - minY) < 0.001) {
        minY -= 1;
        maxY += 1;
      }
      const pad = (maxY - minY) * 0.14;
      minY -= pad;
      maxY += pad;

      const lo = Math.max(xMin, Math.min(intA, intB));
      const hi = Math.min(xMax, Math.max(intA, intB));
      const integral = numericalIntegralSimpson(fn, lo, hi, 140);

      return { error: null, points, minY, maxY, integral, roots, fn };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : 'Unable to parse mathematical expression.',
        points: [],
        minY: -1,
        maxY: 1,
        integral: NaN,
        roots: 0,
        fn: null,
      };
    }
  }, [expr, xMin, xMax, intA, intB]);

  const W = 720;
  const H = 380;
  const PAD = 42;

  const toSvgX = (x: number) => PAD + ((x - xMin) / Math.max(0.0001, xMax - xMin)) * (W - PAD * 2);
  const toSvgY = (y: number, minY: number, maxY: number) =>
    H - PAD - ((y - minY) / Math.max(0.0001, maxY - minY)) * (H - PAD * 2);

  const curvePath = useMemo(() => {
    if (calcData.points.length === 0) return '';
    return calcData.points
      .filter((p) => Number.isFinite(p.y))
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toSvgX(p.x).toFixed(2)} ${toSvgY(p.y, calcData.minY, calcData.maxY).toFixed(2)}`)
      .join(' ');
  }, [calcData, xMin, xMax]);

  const derivPath = useMemo(() => {
    if (!showDerivative || calcData.points.length === 0) return '';
    return calcData.points
      .filter((p) => Number.isFinite(p.dy) && p.dy >= calcData.minY * 1.4 && p.dy <= calcData.maxY * 1.4)
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toSvgX(p.x).toFixed(2)} ${toSvgY(p.dy, calcData.minY, calcData.maxY).toFixed(2)}`)
      .join(' ');
  }, [calcData, showDerivative, xMin, xMax]);

  const integralPolygon = useMemo(() => {
    if (calcData.points.length === 0) return '';
    const lo = Math.max(xMin, Math.min(intA, intB));
    const hi = Math.min(xMax, Math.max(intA, intB));
    const sub = calcData.points.filter((p) => p.x >= lo && p.x <= hi && Number.isFinite(p.y));
    if (sub.length < 2) return '';
    const baseY = toSvgY(Math.max(calcData.minY, Math.min(0, calcData.maxY)), calcData.minY, calcData.maxY);
    const pts = [
      `${toSvgX(sub[0].x).toFixed(2)},${baseY.toFixed(2)}`,
      ...sub.map((p) => `${toSvgX(p.x).toFixed(2)},${toSvgY(p.y, calcData.minY, calcData.maxY).toFixed(2)}`),
      `${toSvgX(sub[sub.length - 1].x).toFixed(2)},${baseY.toFixed(2)}`,
    ];
    return pts.join(' ');
  }, [calcData, xMin, xMax, intA, intB]);

  // --- Quantum Wavefunction Calculation ---
  const quantumData = useMemo(() => {
    const pts = 160;
    const c1 = Math.sqrt(1 - mixWeight);
    const c2 = Math.sqrt(mixWeight);
    // Relative angular frequencies omega_n proportional to n^2
    const deltaOmega = (qN2 * qN2 - qN1 * qN1) * 0.45;
    const rows: Array<{ u: number; psiReal: number; probDensity: number }> = [];
    let maxProb = 0;

    for (let i = 0; i <= pts; i++) {
      const u = i / pts; // normalized x/L in [0,1]
      const phi1 = Math.SQRT2 * Math.sin(qN1 * Math.PI * u);
      const phi2 = Math.SQRT2 * Math.sin(qN2 * Math.PI * u);
      const cosPhase = Math.cos(deltaOmega * qPhase);
      const psiReal = c1 * phi1 + c2 * phi2 * cosPhase;
      const probDensity = c1 * c1 * phi1 * phi1 + c2 * c2 * phi2 * phi2 + 2 * c1 * c2 * phi1 * phi2 * cosPhase;
      maxProb = Math.max(maxProb, probDensity);
      rows.push({ u, psiReal, probDensity });
    }

    // Ground state energy E1 for electron in 1D box: h^2/(8 m L^2) = 0.37603 / L_nm^2 eV
    const e1 = 0.37603 / (boxWidthNm * boxWidthNm);
    const eN1 = e1 * qN1 * qN1;
    const eN2 = e1 * qN2 * qN2;
    const expectedE = (1 - mixWeight) * eN1 + mixWeight * eN2;

    return { rows, maxProb: Math.max(2.2, maxProb), e1, eN1, eN2, expectedE };
  }, [qN1, qN2, mixWeight, boxWidthNm, qPhase]);

  // --- Orbital Mechanics Calculation (Kepler equation E - e*sin(E) = M) ---
  const orbitalData = useMemo(() => {
    // Solve eccentric anomaly E via 6 Newton-Raphson iterations
    let E = meanAnomaly;
    for (let k = 0; k < 6; k++) {
      E = E - (E - eccentricity * Math.sin(E) - meanAnomaly) / (1 - eccentricity * Math.cos(E));
    }
    const cosE = Math.cos(E);
    const sinE = Math.sin(E);
    const bFactor = Math.sqrt(1 - eccentricity * eccentricity);
    const xNorm = cosE - eccentricity; // focus at (0,0)
    const yNorm = bFactor * sinE;
    const rNorm = 1 - eccentricity * cosE; // r/a
    const rAu = semiMajorAu * rNorm;

    // Period in Earth years: T^2 = a^3 / M_solar
    const periodYears = Math.sqrt(Math.pow(semiMajorAu, 3) / stellarMassSolar);
    // Vis-viva velocity in km/s (Earth mean orbital speed = 29.78 km/s)
    const velocityKmS = 29.78 * Math.sqrt(stellarMassSolar * (2 / rAu - 1 / semiMajorAu));
    const perihelionAu = semiMajorAu * (1 - eccentricity);
    const aphelionAu = semiMajorAu * (1 + eccentricity);

    return { xNorm, yNorm, rAu, periodYears, velocityKmS, perihelionAu, aphelionAu, bFactor };
  }, [meanAnomaly, eccentricity, semiMajorAu, stellarMassSolar]);

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 dark:border-slate-800 pb-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
            Interactive Scientific, Molecular &amp; WebAssembly Sandbox
          </p>
          <h1 className="text-3xl font-display font-medium text-stone-900 dark:text-slate-100 mt-1">
            Computational Knowledge Studio
          </h1>
          <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
            Simulate 3D quantum wells, Keplerian orbits, molecular orbitals, DNA/Bohr biochemistry, symbolic calculus, and client-side Python (NumPy/SymPy).
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-stone-100 dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800 w-fit">
          {(
            [
              { id: 'calculus', label: 'Calculus' },
              { id: 'quantum', label: 'Quantum (3D)' },
              { id: 'orbital', label: 'Orbital (3D)' },
              { id: 'chemistry', label: 'Chemistry (3D)' },
              { id: 'biology', label: 'Biology (3D)' },
              { id: 'python', label: 'Python Wasm' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id
                  ? 'bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-cyan-300'
                  : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: CALCULUS & SYMBOLIC PLOTTER */}
      {tab === 'calculus' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Interactive Plot Stage */}
          <div className="lg:col-span-8 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-stone-500 dark:text-slate-400">
              <span>f(x) = {expr}</span>
              {hoverX !== null && calcData.fn && Number.isFinite(calcData.fn(hoverX)) ? (
                <span className="tabular-nums text-cyan-600 dark:text-cyan-400">
                  x = {hoverX.toFixed(2)} · f(x) = {calcData.fn(hoverX).toFixed(3)}
                </span>
              ) : (
                <span>Hover over plot for live coordinate readout</span>
              )}
            </div>

            {calcData.error ? (
              <div className="h-[380px] flex items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/5 text-xs text-rose-600 dark:text-rose-400 p-6 text-center">
                {calcData.error}
              </div>
            ) : (
              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="w-full h-auto rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const relX = ((e.clientX - rect.left) / rect.width) * W;
                  const mathX = xMin + ((relX - PAD) / (W - PAD * 2)) * (xMax - xMin);
                  if (mathX >= xMin && mathX <= xMax) setHoverX(mathX);
                }}
                onMouseLeave={() => setHoverX(null)}
              >
                {/* Gridlines */}
                {[-3, -2, -1, 0, 1, 2, 3].map((t) => {
                  const gx = xMin + ((t + 3) / 6) * (xMax - xMin);
                  const sx = toSvgX(gx);
                  return (
                    <line
                      key={`vx-${t}`}
                      x1={sx}
                      y1={PAD}
                      x2={sx}
                      y2={H - PAD}
                      stroke="currentColor"
                      className="text-stone-200 dark:text-slate-800"
                      strokeWidth={1}
                    />
                  );
                })}
                {/* Zero Axes */}
                {0 >= xMin && 0 <= xMax && (
                  <line
                    x1={toSvgX(0)}
                    y1={PAD}
                    x2={toSvgX(0)}
                    y2={H - PAD}
                    stroke="currentColor"
                    className="text-stone-400 dark:text-slate-600"
                    strokeWidth={1.5}
                  />
                )}
                {0 >= calcData.minY && 0 <= calcData.maxY && (
                  <line
                    x1={PAD}
                    y1={toSvgY(0, calcData.minY, calcData.maxY)}
                    x2={W - PAD}
                    y2={toSvgY(0, calcData.minY, calcData.maxY)}
                    stroke="currentColor"
                    className="text-stone-400 dark:text-slate-600"
                    strokeWidth={1.5}
                  />
                )}

                {/* Shaded Definite Integral Area */}
                {integralPolygon && (
                  <polygon points={integralPolygon} fill="#06B6D4" fillOpacity={0.18} />
                )}

                {/* Derivative Curve */}
                {showDerivative && derivPath && (
                  <path
                    d={derivPath}
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth={1.75}
                    strokeDasharray="5 4"
                  />
                )}

                {/* Primary Function Curve */}
                {curvePath && (
                  <path d={curvePath} fill="none" stroke="#06B6D4" strokeWidth={2.5} strokeLinecap="round" />
                )}

                {/* Hover Crosshair */}
                {hoverX !== null && calcData.fn && Number.isFinite(calcData.fn(hoverX)) && (
                  <g>
                    <line
                      x1={toSvgX(hoverX)}
                      y1={PAD}
                      x2={toSvgX(hoverX)}
                      y2={H - PAD}
                      stroke="#94A3B8"
                      strokeDasharray="3 3"
                    />
                    <circle
                      cx={toSvgX(hoverX)}
                      cy={toSvgY(calcData.fn(hoverX), calcData.minY, calcData.maxY)}
                      r={5}
                      fill="#06B6D4"
                    />
                  </g>
                )}
              </svg>
            )}

            {/* Live Tabular Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Definite Integral</div>
                <div className="text-base font-mono font-semibold tabular-nums text-cyan-600 dark:text-cyan-400 mt-0.5">
                  {Number.isFinite(calcData.integral) ? calcData.integral.toFixed(4) : '—'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Range Min</div>
                <div className="text-base font-mono font-semibold tabular-nums text-stone-900 dark:text-slate-100 mt-0.5">
                  {calcData.points.length > 0 ? calcData.minY.toFixed(2) : '—'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Range Max</div>
                <div className="text-base font-mono font-semibold tabular-nums text-stone-900 dark:text-slate-100 mt-0.5">
                  {calcData.points.length > 0 ? calcData.maxY.toFixed(2) : '—'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Sign Changes (Roots)</div>
                <div className="text-base font-mono font-semibold tabular-nums text-stone-900 dark:text-slate-100 mt-0.5">
                  {calcData.roots}
                </div>
              </div>
            </div>
          </div>

          {/* Control Deck */}
          <aside className="lg:col-span-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-5">
            <div className="space-y-2">
              <label className="block text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Function f(x)
              </label>
              <input
                type="text"
                value={expr}
                onChange={(e) => setExpr(e.target.value)}
                placeholder="e.g., sin(x) + 0.3*x^2"
                className="w-full px-3.5 py-2 text-sm font-mono rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
              />
              <p className="text-[11px] text-stone-500 dark:text-slate-400">
                Supports sin, cos, tan, exp, ln, log, sqrt, abs, pi, e, and ^.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Presets
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {MATH_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setExpr(p.expr);
                      setXMin(p.min);
                      setXMax(p.max);
                      setIntA(p.a);
                      setIntB(p.b);
                    }}
                    className="text-left px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-slate-800 hover:border-cyan-500/60 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="font-medium text-stone-800 dark:text-slate-200">{p.label}</span>
                    <span className="font-mono text-[11px] text-stone-400 truncate max-w-[130px]">{p.expr}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-stone-100 dark:border-slate-800">
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-mono text-stone-600 dark:text-slate-300 tabular-nums">
                  <span>Integral Lower Bound a</span>
                  <span>{intA.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={xMin}
                  max={xMax}
                  step={0.1}
                  value={intA}
                  onChange={(e) => setIntA(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-mono text-stone-600 dark:text-slate-300 tabular-nums">
                  <span>Integral Upper Bound b</span>
                  <span>{intB.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={xMin}
                  max={xMax}
                  step={0.1}
                  value={intB}
                  onChange={(e) => setIntB(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-stone-700 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={showDerivative}
                  onChange={(e) => setShowDerivative(e.target.checked)}
                  className="rounded border-stone-300 dark:border-slate-700"
                />
                <span>Overlay numerical derivative f'(x) (dashed amber)</span>
              </label>
            </div>

            <button
              type="button"
              onClick={() => onOpenArticleBySlug('Calculus')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Read Calculus Monograph</span>
            </button>
          </aside>
        </div>
      )}

      {/* TAB 2: QUANTUM WAVEFUNCTION WELL */}
      {tab === 'quantum' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-stone-500 dark:text-slate-400">
              <span>1D Infinite Square Well · Ψ(x,t) Superposition</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPhysicsDimMode((m) => (m === '3d' ? '2d' : '3d'))}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-cyan-500/50 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 cursor-pointer"
                >
                  <Box className="w-3 h-3" />
                  <span>{physicsDimMode === '3d' ? '2D Telemetry Curve' : '3D Phase Manifold'}</span>
                </button>
              </div>
            </div>

            {physicsDimMode === '3d' ? (
              <PhysicsLab3DStage
                mode="quantum"
                darkMode={darkMode}
                qN1={qN1}
                qN2={qN2}
                mixWeight={mixWeight}
                qPhase={qPhase}
                boxWidthNm={boxWidthNm}
                semiMajorAu={semiMajorAu}
                eccentricity={eccentricity}
                inclinationDeg={inclinationDeg}
                orbitalXNorm={orbitalData.xNorm}
                orbitalYNorm={orbitalData.yNorm}
                bFactor={orbitalData.bFactor}
              />
            ) : (
            <svg
              viewBox="0 0 720 380"
              className="w-full h-auto rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
            >
              {/* Infinite potential boundary walls */}
              <rect x={42} y={32} width={6} height={316} fill="#64748B" />
              <rect x={672} y={32} width={6} height={316} fill="#64748B" />
              <line x1={48} y1={220} x2={672} y2={220} stroke="currentColor" className="text-stone-300 dark:text-slate-700" strokeWidth={1} />

              {/* Probability Density Fill |Psi|^2 */}
              <polygon
                fill="#06B6D4"
                fillOpacity={0.22}
                points={[
                  '48,220',
                  ...quantumData.rows.map((r) => {
                    const sx = 48 + r.u * (672 - 48);
                    const sy = 220 - (r.probDensity / quantumData.maxProb) * 145;
                    return `${sx.toFixed(2)},${sy.toFixed(2)}`;
                  }),
                  '672,220',
                ].join(' ')}
              />
              <path
                fill="none"
                stroke="#06B6D4"
                strokeWidth={2.5}
                d={quantumData.rows
                  .map((r, i) => {
                    const sx = 48 + r.u * (672 - 48);
                    const sy = 220 - (r.probDensity / quantumData.maxProb) * 145;
                    return `${i === 0 ? 'M' : 'L'} ${sx.toFixed(2)} ${sy.toFixed(2)}`;
                  })
                  .join(' ')}
              />

              {/* Wavefunction Re(Psi) */}
              <path
                fill="none"
                stroke="#F59E0B"
                strokeWidth={1.75}
                d={quantumData.rows
                  .map((r, i) => {
                    const sx = 48 + r.u * (672 - 48);
                    const sy = 285 - r.psiReal * 38;
                    return `${i === 0 ? 'M' : 'L'} ${sx.toFixed(2)} ${sy.toFixed(2)}`;
                  })
                  .join(' ')}
              />
              <text x={58} y={50} fontSize={11} className="fill-stone-500 dark:fill-slate-400 font-mono">
                x = 0 (V = ∞)
              </text>
              <text x={585} y={50} fontSize={11} className="fill-stone-500 dark:fill-slate-400 font-mono">
                x = {boxWidthNm.toFixed(1)} nm
              </text>
            </svg>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Energy E(n₁)</div>
                <div className="text-base font-mono font-semibold tabular-nums text-cyan-600 dark:text-cyan-400 mt-0.5">
                  {quantumData.eN1.toFixed(3)} eV
                </div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Energy E(n₂)</div>
                <div className="text-base font-mono font-semibold tabular-nums text-stone-900 dark:text-slate-100 mt-0.5">
                  {quantumData.eN2.toFixed(3)} eV
                </div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Expected Energy ⟨E⟩</div>
                <div className="text-base font-mono font-semibold tabular-nums text-stone-900 dark:text-slate-100 mt-0.5">
                  {quantumData.expectedE.toFixed(3)} eV
                </div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Nodes (n₁ − 1)</div>
                <div className="text-base font-mono font-semibold tabular-nums text-stone-900 dark:text-slate-100 mt-0.5">
                  {qN1 - 1}
                </div>
              </div>
            </div>
          </div>

          <aside className="lg:col-span-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQPlaying((p) => !p)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
              >
                {qPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{qPlaying ? 'Pause Evolution' : 'Play Evolution'}</span>
              </button>
              <button
                type="button"
                onClick={() => setQPhase(0)}
                aria-label="Reset phase"
                className="p-2 rounded-lg border border-stone-200 dark:border-slate-700 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-mono tabular-nums">
                  <span>Primary Quantum Number n₁</span>
                  <span>{qN1}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={6}
                  step={1}
                  value={qN1}
                  onChange={(e) => setQN1(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-mono tabular-nums">
                  <span>Superposition State n₂</span>
                  <span>{qN2}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={6}
                  step={1}
                  value={qN2}
                  onChange={(e) => setQN2(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-mono tabular-nums">
                  <span>Superposition Weight |c₂|²</span>
                  <span>{Math.round(mixWeight * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.5}
                  step={0.05}
                  value={mixWeight}
                  onChange={(e) => setMixWeight(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-mono tabular-nums">
                  <span>Box Width L (nm)</span>
                  <span>{boxWidthNm.toFixed(1)} nm</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={3.0}
                  step={0.1}
                  value={boxWidthNm}
                  onChange={(e) => setBoxWidthNm(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenArticleBySlug('Quantum Mechanics')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Read Quantum Mechanics Monograph</span>
            </button>
          </aside>
        </div>
      )}

      {/* TAB 3: KEPLERIAN ORBITAL MECHANICS */}
      {tab === 'orbital' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-stone-500 dark:text-slate-400">
              <span>Two-Body Keplerian Elliptical Orbit · Vis-Viva Dynamics</span>
              <div className="flex items-center gap-3">
                <span className="tabular-nums">e = {eccentricity.toFixed(2)} · a = {semiMajorAu.toFixed(2)} AU</span>
                <button
                  type="button"
                  onClick={() => setPhysicsDimMode((m) => (m === '3d' ? '2d' : '3d'))}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-cyan-500/50 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 cursor-pointer"
                >
                  <Box className="w-3 h-3" />
                  <span>{physicsDimMode === '3d' ? '2D Ecliptic Projection' : '3D Inclined Orbit'}</span>
                </button>
              </div>
            </div>

            {physicsDimMode === '3d' ? (
              <PhysicsLab3DStage
                mode="orbital"
                darkMode={darkMode}
                qN1={qN1}
                qN2={qN2}
                mixWeight={mixWeight}
                qPhase={qPhase}
                boxWidthNm={boxWidthNm}
                semiMajorAu={semiMajorAu}
                eccentricity={eccentricity}
                inclinationDeg={inclinationDeg}
                orbitalXNorm={orbitalData.xNorm}
                orbitalYNorm={orbitalData.yNorm}
                bFactor={orbitalData.bFactor}
              />
            ) : (
            <svg
              viewBox="0 0 720 380"
              className="w-full h-auto rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
            >
              {(() => {
                const scale = Math.min(130, 145 / Math.max(0.7, semiMajorAu * (1 + eccentricity) * 0.55));
                const cx = 360;
                const cy = 190;
                const rx = semiMajorAu * scale;
                const ry = semiMajorAu * orbitalData.bFactor * scale;
                const focusShift = semiMajorAu * eccentricity * scale;
                const ellipseCenterX = cx - focusShift;
                const planetX = cx + semiMajorAu * orbitalData.xNorm * scale;
                const planetY = cy + semiMajorAu * orbitalData.yNorm * scale;

                return (
                  <g>
                    {/* Orbit Ellipse */}
                    <ellipse
                      cx={ellipseCenterX}
                      cy={cy}
                      rx={rx}
                      ry={ry}
                      fill="none"
                      stroke="#64748B"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                    />
                    {/* Radius vector */}
                    <line x1={cx} y1={cy} x2={planetX} y2={planetY} stroke="#06B6D4" strokeOpacity={0.5} strokeWidth={1.5} />
                    {/* Central Star at Focus */}
                    <circle cx={cx} cy={cy} r={14} fill="#F59E0B" />
                    <circle cx={cx} cy={cy} r={22} fill="#F59E0B" fillOpacity={0.18} />
                    {/* Orbiting Body */}
                    <circle cx={planetX} cy={planetY} r={8} fill="#06B6D4" stroke="#0F172A" strokeWidth={2} />
                  </g>
                );
              })()}
            </svg>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Orbital Velocity</div>
                <div className="text-base font-mono font-semibold tabular-nums text-cyan-600 dark:text-cyan-400 mt-0.5">
                  {orbitalData.velocityKmS.toFixed(2)} km/s
                </div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Instant Radius r</div>
                <div className="text-base font-mono font-semibold tabular-nums text-stone-900 dark:text-slate-100 mt-0.5">
                  {orbitalData.rAu.toFixed(3)} AU
                </div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Orbital Period T</div>
                <div className="text-base font-mono font-semibold tabular-nums text-stone-900 dark:text-slate-100 mt-0.5">
                  {orbitalData.periodYears.toFixed(2)} yr
                </div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Peri / Aphelion</div>
                <div className="text-sm font-mono font-semibold tabular-nums text-stone-900 dark:text-slate-100 mt-1">
                  {orbitalData.perihelionAu.toFixed(2)} / {orbitalData.aphelionAu.toFixed(2)}
                </div>
              </div>
            </div>
          </div>

          <aside className="lg:col-span-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOrbPlaying((p) => !p)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
              >
                {orbPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{orbPlaying ? 'Pause Orbit' : 'Resume Orbit'}</span>
              </button>
              <button
                type="button"
                onClick={() => setMeanAnomaly(0)}
                aria-label="Reset orbit"
                className="p-2 rounded-lg border border-stone-200 dark:border-slate-700 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-mono tabular-nums">
                  <span>Semi-Major Axis a (AU)</span>
                  <span>{semiMajorAu.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={3.2}
                  step={0.05}
                  value={semiMajorAu}
                  onChange={(e) => setSemiMajorAu(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-mono tabular-nums">
                  <span>Eccentricity e</span>
                  <span>{eccentricity.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.82}
                  step={0.02}
                  value={eccentricity}
                  onChange={(e) => setEccentricity(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-mono tabular-nums">
                  <span>Stellar Mass M (M☉)</span>
                  <span>{stellarMassSolar.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.5}
                  step={0.05}
                  value={stellarMassSolar}
                  onChange={(e) => setStellarMassSolar(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-mono tabular-nums">
                  <span>3D Orbital Inclination i</span>
                  <span>{inclinationDeg}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={65}
                  step={1}
                  value={inclinationDeg}
                  onChange={(e) => setInclinationDeg(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-stone-100 dark:border-slate-800">
              <div className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Quick Configurations
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Earth', a: 1.0, e: 0.02, m: 1.0 },
                  { label: 'Mercury', a: 0.4, e: 0.21, m: 1.0 },
                  { label: 'Eccentric Orbit', a: 1.5, e: 0.68, m: 1.0 },
                  { label: 'Massive Star', a: 1.8, e: 0.35, m: 2.2 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setSemiMajorAu(preset.a);
                      setEccentricity(preset.e);
                      setStellarMassSolar(preset.m);
                    }}
                    className="px-2.5 py-2 text-xs rounded-lg border border-stone-200 dark:border-slate-800 hover:border-cyan-500/60 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenArticleBySlug('General Relativity')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Read General Relativity Monograph</span>
            </button>
          </aside>
        </div>
      )}
      {/* TAB 4: 3D CHEMISTRY MOLECULAR ORBITALS & VSEPR */}
      {tab === 'chemistry' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-stone-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5 text-cyan-500" />
                <span>3D Molecular Geometry, π-Orbitals &amp; Normal-Mode Vibrations</span>
              </span>
              <span className="tabular-nums">Vibration {(vibrationAmp * 100).toFixed(0)}%</span>
            </div>

            <ScienceLab3DStage
              mode="chemistry"
              darkMode={darkMode}
              moleculeId={moleculeId}
              vibrationAmplitude={vibrationAmp}
              orbitalOpacity={orbitalOpacity}
              bioSimId={bioSimId}
              dnaTempC={dnaTempC}
              bloodPh={bloodPh}
              pCo2MmHg={pCo2MmHg}
              playing={chemPlaying}
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Point Group</div>
                <div className="text-base font-mono font-semibold text-cyan-600 dark:text-cyan-400 mt-0.5">
                  {moleculeId === 'benzene'
                    ? 'D₆ₕ'
                    : moleculeId === 'water'
                      ? 'C₂ᵥ'
                      : moleculeId === 'methane'
                        ? 'T_d'
                        : 'D∞ₕ'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Hybridization</div>
                <div className="text-base font-mono font-semibold text-stone-900 dark:text-slate-100 mt-0.5">
                  {moleculeId === 'benzene'
                    ? 'sp² (Delocalized)'
                    : moleculeId === 'co2'
                      ? 'sp (Linear)'
                      : 'sp³'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Bond Angle</div>
                <div className="text-base font-mono font-semibold tabular-nums text-stone-900 dark:text-slate-100 mt-0.5">
                  {moleculeId === 'benzene'
                    ? '120.0°'
                    : moleculeId === 'water'
                      ? '104.5°'
                      : moleculeId === 'methane'
                        ? '109.5°'
                        : '180.0°'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Dipole Moment</div>
                <div className="text-base font-mono font-semibold tabular-nums text-stone-900 dark:text-slate-100 mt-0.5">
                  {moleculeId === 'water' ? '1.85 D' : '0.00 D'}
                </div>
              </div>
            </div>
          </div>

          <aside className="lg:col-span-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setChemPlaying((p) => !p)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
              >
                {chemPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{chemPlaying ? 'Pause Vibration' : 'Animate Vibration'}</span>
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Molecular Structure
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'benzene', label: 'Benzene (C₆H₆)' },
                    { id: 'water', label: 'Water (H₂O)' },
                    { id: 'methane', label: 'Methane (CH₄)' },
                    { id: 'co2', label: 'Carbon Dioxide' },
                  ] as const
                ).map((mol) => (
                  <button
                    key={mol.id}
                    type="button"
                    onClick={() => setMoleculeId(mol.id)}
                    className={`px-3 py-2 text-xs rounded-lg border text-left cursor-pointer transition-colors ${
                      moleculeId === mol.id
                        ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 font-medium'
                        : 'border-stone-200 dark:border-slate-800 hover:border-cyan-500/50'
                    }`}
                  >
                    {mol.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-stone-100 dark:border-slate-800">
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-mono tabular-nums">
                  <span>Thermal Vibrational Amplitude</span>
                  <span>{(vibrationAmp * 100).toFixed(0)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={vibrationAmp}
                  onChange={(e) => setVibrationAmp(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-mono tabular-nums">
                  <span>Electron / π-Orbital Cloud Opacity</span>
                  <span>{(orbitalOpacity * 100).toFixed(0)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.95}
                  step={0.05}
                  value={orbitalOpacity}
                  onChange={(e) => setOrbitalOpacity(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenArticleBySlug('Chemical Bonding')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Read Chemistry &amp; Bonding Monograph</span>
            </button>
          </aside>
        </div>
      )}

      {/* TAB 5: 3D BIOLOGY (DNA DOUBLE HELIX & BOHR HEMOGLOBIN) */}
      {tab === 'biology' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-5">
            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-stone-500 dark:text-slate-400">
                <span>
                  {bioSimId === 'dna_helix'
                    ? 'B-Form DNA Double Helix · Hydrogen-Bond Thermal Melting'
                    : 'Allosteric Hemoglobin Tetramer · Bohr Effect Oxygen Transport'}
                </span>
                <span className="tabular-nums">
                  {bioSimId === 'dna_helix'
                    ? `T = ${dnaTempC}°C`
                    : `pH = ${bloodPh.toFixed(2)} · P₅₀ = ${bohrCurveData.p50.toFixed(1)} mmHg`}
                </span>
              </div>

              <ScienceLab3DStage
                mode="biology"
                darkMode={darkMode}
                moleculeId={moleculeId}
                vibrationAmplitude={vibrationAmp}
                orbitalOpacity={orbitalOpacity}
                bioSimId={bioSimId}
                dnaTempC={dnaTempC}
                bloodPh={bloodPh}
                pCo2MmHg={pCo2MmHg}
                playing={bioPlaying}
              />
            </div>

            {/* Live Quantitative Physiology Curve (Bohr Dissociation Sigmoid) */}
            {bioSimId === 'hemoglobin_bohr' && (
              <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span className="text-stone-700 dark:text-slate-300">
                    Oxygen-Hemoglobin Dissociation Sigmoid (Hill n = 2.8)
                  </span>
                  <span className="text-cyan-600 dark:text-cyan-400 tabular-nums">
                    Arterial (95 mmHg): {bohrCurveData.arterialSat95.toFixed(1)}% · Tissue (40 mmHg):{' '}
                    {bohrCurveData.tissueSat40.toFixed(1)}%
                  </span>
                </div>
                <svg
                  viewBox="0 0 640 200"
                  className="w-full h-auto rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                >
                  {/* Baseline pH 7.40 curve */}
                  <path
                    fill="none"
                    stroke="#64748B"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    d={bohrCurveData.pts
                      .map((pt, i) => {
                        const sx = 42 + (pt.p / 100) * 560;
                        const sy = 172 - (pt.yBase / 100) * 145;
                        return `${i === 0 ? 'M' : 'L'} ${sx.toFixed(2)} ${sy.toFixed(2)}`;
                      })
                      .join(' ')}
                  />
                  {/* Active Bohr-shifted curve */}
                  <path
                    fill="none"
                    stroke="#06B6D4"
                    strokeWidth={2.5}
                    d={bohrCurveData.pts
                      .map((pt, i) => {
                        const sx = 42 + (pt.p / 100) * 560;
                        const sy = 172 - (pt.yActive / 100) * 145;
                        return `${i === 0 ? 'M' : 'L'} ${sx.toFixed(2)} ${sy.toFixed(2)}`;
                      })
                      .join(' ')}
                  />
                  {/* P50 Marker */}
                  <line
                    x1={42 + (Math.min(100, bohrCurveData.p50) / 100) * 560}
                    y1={100}
                    x2={42 + (Math.min(100, bohrCurveData.p50) / 100) * 560}
                    y2={172}
                    stroke="#F59E0B"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={42 + (Math.min(100, bohrCurveData.p50) / 100) * 560}
                    cy={172 - 0.5 * 145}
                    r={4.5}
                    fill="#F59E0B"
                  />
                  <text x={44} y={190} fontSize={10} className="fill-slate-400 font-mono">
                    pO₂: 0 → 100 mmHg (Dashed = Baseline pH 7.40 · Cyan = Active Bohr Shift)
                  </text>
                </svg>
              </div>
            )}
          </div>

          <aside className="lg:col-span-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBioPlaying((p) => !p)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
              >
                {bioPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{bioPlaying ? 'Pause Simulation' : 'Resume Simulation'}</span>
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Biochemical System
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setBioSimId('hemoglobin_bohr')}
                  className={`px-3 py-2 text-xs rounded-lg border text-left cursor-pointer ${
                    bioSimId === 'hemoglobin_bohr'
                      ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 font-medium'
                      : 'border-stone-200 dark:border-slate-800'
                  }`}
                >
                  Bohr Effect Hemoglobin O₂ Tetramer
                </button>
                <button
                  type="button"
                  onClick={() => setBioSimId('dna_helix')}
                  className={`px-3 py-2 text-xs rounded-lg border text-left cursor-pointer ${
                    bioSimId === 'dna_helix'
                      ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 font-medium'
                      : 'border-stone-200 dark:border-slate-800'
                  }`}
                >
                  B-Form DNA Double Helix &amp; Melting
                </button>
              </div>
            </div>

            {bioSimId === 'hemoglobin_bohr' ? (
              <div className="space-y-3 pt-2 border-t border-stone-100 dark:border-slate-800">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-mono tabular-nums">
                    <span>Capillary Blood pH</span>
                    <span>{bloodPh.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={6.8}
                    max={7.6}
                    step={0.02}
                    value={bloodPh}
                    onChange={(e) => setBloodPh(Number(e.target.value))}
                    className="w-full accent-cyan-500 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-mono tabular-nums">
                    <span>Partial Pressure pCO₂</span>
                    <span>{pCo2MmHg} mmHg</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={80}
                    step={2}
                    value={pCo2MmHg}
                    onChange={(e) => setPCo2MmHg(Number(e.target.value))}
                    className="w-full accent-cyan-500 cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setBloodPh(7.4);
                      setPCo2MmHg(40);
                    }}
                    className="px-2.5 py-1.5 text-xs rounded border border-stone-200 dark:border-slate-800 hover:border-cyan-500/50 cursor-pointer"
                  >
                    Alveolar Lung (7.40)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBloodPh(7.12);
                      setPCo2MmHg(68);
                    }}
                    className="px-2.5 py-1.5 text-xs rounded border border-stone-200 dark:border-slate-800 hover:border-cyan-500/50 cursor-pointer"
                  >
                    Sprinting Muscle
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 pt-2 border-t border-stone-100 dark:border-slate-800">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-mono tabular-nums">
                    <span>Thermal Denaturation Temp</span>
                    <span>{dnaTempC}°C</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={98}
                    step={1}
                    value={dnaTempC}
                    onChange={(e) => setDnaTempC(Number(e.target.value))}
                    className="w-full accent-cyan-500 cursor-pointer"
                  />
                </div>
                <p className="text-[11px] text-stone-500 dark:text-slate-400">
                  Raise temperature above 76 °C to observe hydrogen-bond unzipping and strand separation.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => onOpenArticleBySlug('Molecular Biology')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Read Molecular Biology Monograph</span>
            </button>
          </aside>
        </div>
      )}

      {/* TAB 6: PYTHON WEBASSEMBLY SCIENTIFIC SANDBOX */}
      {tab === 'python' && <PythonSandboxPanel onCodeSummaryChange={setPythonSummary} />}
    </div>
  );
};

