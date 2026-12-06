import katex from 'katex';
import {
  BookOpen,
  Check,
  Download,
  FileText,
  Plus,
  Quote,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { BibTeXEntry, PaperDraft } from '../../shared/types.ts';
import { useWorkstation } from '../context/WorkstationContext.tsx';
import { BootstrapPayload } from '../lib/api.ts';

interface PaperComposerViewProps {
  articles: BootstrapPayload['articles'];
}

const DEFAULT_PAPER_DRAFT: PaperDraft = {
  id: 'paper-starter-bohr-quantum',
  title: 'Allosteric Cooperative Binding and Quantum Phase Analogues in Molecular Systems',
  authors: 'Universal Knowledge Research Group',
  abstract:
    'We examine mathematical parallels between cooperative ligand binding in quaternary proteins under the Bohr effect and finite-state quantum level repulsion, expressing saturation shifts via exact Hill kinetics and eigenstate superposition.',
  latexBody: `\\section{Introduction}
Cooperative oxygen transport in tetrameric hemoglobin exhibits a sigmoidal saturation manifold governed by allosteric T-to-R conformational transitions \\cite{bohr1904}.

\\section{Mathematical Formalism}
The fractional oxygen saturation $Y(pO_2)$ follows the cooperative Hill equation:
$$Y(pO_2) = \\frac{pO_2^{n}}{pO_2^{n} + P_{50}(\\text{pH}, pCO_2)^{n}}$$

where the proton-coupled Bohr shift satisfies $\\Delta \\log_{10} P_{50} \\approx -0.48\\,\\Delta \\text{pH}$. Similarly, in confined quantum wells of width $L$, eigenstate energies scale quadratically:
$$E_n = \\frac{n^2 h^2}{8 m_e L^2}$$

Combining thermodynamic free-energy landscapes with quantum tunneling models clarifies proton-coupled electron transfer \\cite{schrodinger1944}.

\\section{Discussion and Open Questions}
Further spectroscopy is needed to quantify sub-picosecond vibrational coherence across heme porphyrin rings.`,
  bibtexEntries: [
    {
      key: 'bohr1904',
      entryType: 'article',
      title: 'Ueber einen in biologischer Beziehung wichtigen Einfluss, den die Kohlensäurespannung des Blutes auf dessen Sauerstoffbindung übt',
      author: 'Christian Bohr and Karl Hasselbalch and August Krogh',
      year: '1904',
      journal: 'Skandinavisches Archiv für Physiologie',
    },
    {
      key: 'schrodinger1944',
      entryType: 'book',
      title: 'What Is Life? The Physical Aspect of the Living Cell',
      author: 'Erwin Schrödinger',
      year: '1944',
      journal: 'Cambridge University Press',
    },
  ],
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

function renderMathSpan(expr: string, displayMode: boolean, key: string): React.ReactNode {
  const html = katex.renderToString(expr.trim(), {
    displayMode,
    throwOnError: false,
    strict: false,
  });
  if (displayMode) {
    return (
      <div
        key={key}
        className="my-3 py-2 px-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 overflow-x-auto text-center"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  return <span key={key} className="inline-block align-baseline mx-0.5" dangerouslySetInnerHTML={{ __html: html }} />;
}

function renderInlineLatexText(
  text: string,
  citeIndexMap: Map<string, number>,
  onCiteClick: (key: string) => void
): React.ReactNode[] {
  // Split inline $$...$$ or $...$ or \cite{...} or \textbf{...} or \textit{...}
  const tokenRegex = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\\cite\{[^}]+\}|\\textbf\{[^}]+\}|\\textit\{[^}]+\})/g;
  const parts = text.split(tokenRegex);
  const nodes: React.ReactNode[] = [];

  parts.forEach((part, idx) => {
    if (!part) return;
    if (part.startsWith('$$') && part.endsWith('$$')) {
      nodes.push(renderMathSpan(part.slice(2, -2), true, `dm-${idx}`));
    } else if (part.startsWith('$') && part.endsWith('$') && part.length >= 2) {
      nodes.push(renderMathSpan(part.slice(1, -1), false, `im-${idx}`));
    } else if (part.startsWith('\\cite{') && part.endsWith('}')) {
      const keys = part
        .slice(6, -1)
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
      nodes.push(
        <span key={`cite-${idx}`} className="inline-flex items-baseline gap-0.5">
          [
          {keys.map((k, kIdx) => {
            const num = citeIndexMap.get(k);
            return (
              <React.Fragment key={`${k}-${kIdx}`}>
                {kIdx > 0 && ', '}
                <button
                  type="button"
                  onClick={() => onCiteClick(k)}
                  className="font-mono text-xs text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
                  title={num ? `Reference [${num}]: ${k}` : `Unresolved key: ${k}`}
                >
                  {num ?? `?${k}`}
                </button>
              </React.Fragment>
            );
          })}
          ]
        </span>
      );
    } else if (part.startsWith('\\textbf{') && part.endsWith('}')) {
      nodes.push(<strong key={`bf-${idx}`}>{part.slice(8, -1)}</strong>);
    } else if (part.startsWith('\\textit{') && part.endsWith('}')) {
      nodes.push(<em key={`it-${idx}`}>{part.slice(8, -1)}</em>);
    } else {
      nodes.push(<React.Fragment key={`txt-${idx}`}>{part}</React.Fragment>);
    }
  });

  return nodes;
}

function serializeBibTeX(entries: BibTeXEntry[]): string {
  return entries
    .map((e) => {
      const lines = [
        `@${e.entryType}{${e.key},`,
        `  author = {${e.author}},`,
        `  title = {${e.title}},`,
        `  year = {${e.year}},`,
      ];
      if (e.journal) lines.push(`  journal = {${e.journal}},`);
      if (e.doi) lines.push(`  doi = {${e.doi}},`);
      if (e.url) lines.push(`  url = {${e.url}},`);
      lines.push(`}`);
      return lines.join('\n');
    })
    .join('\n\n');
}

function serializeFullTex(draft: PaperDraft): string {
  return `\\documentclass[11pt,twocolumn]{article}
\\usepackage{amsmath,amssymb,hyperref}

\\title{${draft.title}}
\\author{${draft.authors}}
\\date{\\today}

\\begin{document}
\\maketitle

\\begin{abstract}
${draft.abstract}
\\end{abstract}

${draft.latexBody}

\\bibliographystyle{plain}
\\bibliography{references}
\\end{document}
`;
}

export const PaperComposerView: React.FC<PaperComposerViewProps> = ({ articles }) => {
  const {
    papers,
    savePaper,
    deletePaper,
    briefs,
    activeComposerPaperId,
    updateContextSnapshot,
    registerComposerController,
    updateComposerTelemetry,
  } = useWorkstation();

  const [draft, setDraft] = useState<PaperDraft>(() => papers[0] || DEFAULT_PAPER_DRAFT);
  const draftRef = React.useRef(draft);
  draftRef.current = draft;
  const [previewTab, setPreviewTab] = useState<'rendered' | 'bibtex' | 'fulltex'>('rendered');
  const [showCitePicker, setShowCitePicker] = useState(false);
  const [citeSearch, setCiteSearch] = useState('');
  const [highlightedBibKey, setHighlightedBibKey] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);

  // New BibTeX manual entry state
  const [customBibKey, setCustomBibKey] = useState('');
  const [customBibAuthor, setCustomBibAuthor] = useState('');
  const [customBibTitle, setCustomBibTitle] = useState('');
  const [customBibYear, setCustomBibYear] = useState(String(new Date().getFullYear()));

  // Load requested paper from Context Bus
  useEffect(() => {
    if (activeComposerPaperId) {
      const found = papers.find((p) => p.id === activeComposerPaperId);
      if (found) setDraft(found);
    }
  }, [activeComposerPaperId, papers]);

  useEffect(() => {
    updateContextSnapshot({ activePaperTitle: draft.title });
    const sections = (draft.latexBody.match(/\\section\*?\{/g) || []).length;
    updateComposerTelemetry({
      paperId: draft.id,
      title: draft.title,
      authors: draft.authors,
      abstract: draft.abstract,
      sectionCount: sections,
      bibCount: draft.bibtexEntries.length,
      bibKeys: draft.bibtexEntries.map((b) => b.key),
      bodyPreview: draft.latexBody.slice(0, 600),
    });
    return () => {
      updateContextSnapshot({ activePaperTitle: undefined });
      updateComposerTelemetry(undefined);
    };
  }, [draft, updateContextSnapshot, updateComposerTelemetry]);

  useEffect(() => {
    registerComposerController({
      updatePaper: async (opts) => {
        const now = Date.now();
        let nextDraft: PaperDraft;
        const cur = draftRef.current;
        if (opts.mode === 'create') {
          nextDraft = {
            id: `paper-${now}`,
            title: opts.title?.trim() || 'Autonomous Command OS Paper',
            authors: opts.authors?.trim() || cur.authors || 'Universal Knowledge Scholar',
            abstract: opts.abstract?.trim() || 'Synthesized via Command OS multi-step workflow.',
            latexBody: opts.sectionTitle
              ? `\\section{${opts.sectionTitle}}\n${opts.latexContent || ''}\n`
              : opts.latexContent || '',
            bibtexEntries: cur.bibtexEntries,
            createdAt: now,
            updatedAt: now,
          };
        } else if (opts.mode === 'set_abstract') {
          nextDraft = {
            ...cur,
            title: opts.title?.trim() || cur.title,
            abstract: opts.abstract?.trim() || cur.abstract,
            updatedAt: now,
          };
        } else {
          const addition = opts.sectionTitle
            ? `\n\\section{${opts.sectionTitle}}\n${opts.latexContent || ''}\n`
            : `\n${opts.latexContent || ''}\n`;
          nextDraft = {
            ...cur,
            title: opts.title?.trim() && cur.title === DEFAULT_PAPER_DRAFT.title ? opts.title.trim() : cur.title,
            latexBody: `${cur.latexBody.trimEnd()}${addition}`,
            updatedAt: now,
          };
        }
        setDraft(nextDraft);
        await savePaper(nextDraft);
        const sections = (nextDraft.latexBody.match(/\\section\*?\{/g) || []).length;
        return {
          summary: `${opts.mode === 'create' ? 'Created' : 'Updated'} paper "${nextDraft.title}" (${sections} sections, ${nextDraft.bibtexEntries.length} BibTeX entries).`,
          paperId: nextDraft.id,
          sectionCount: sections,
        };
      },
      appendBibtex: async (entry, citeInBody) => {
        const cur = draftRef.current;
        const exists = cur.bibtexEntries.some((b) => b.key === entry.key);
        const nextEntries = exists ? cur.bibtexEntries : [...cur.bibtexEntries, entry];
        const nextBody = citeInBody ? `${cur.latexBody.trimEnd()} \\cite{${entry.key}}` : cur.latexBody;
        const nextDraft: PaperDraft = {
          ...cur,
          bibtexEntries: nextEntries,
          latexBody: nextBody,
          updatedAt: Date.now(),
        };
        setDraft(nextDraft);
        await savePaper(nextDraft);
        return {
          summary: `Added BibTeX \\cite{${entry.key}} (${entry.title}). Total references: ${nextEntries.length}.`,
          bibCount: nextEntries.length,
        };
      },
    });
    return () => registerComposerController(null);
  }, [registerComposerController, savePaper]);

  const citeIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    draft.bibtexEntries.forEach((b, i) => map.set(b.key, i + 1));
    return map;
  }, [draft.bibtexEntries]);

  const handleSave = async () => {
    const updated: PaperDraft = {
      ...draft,
      updatedAt: Date.now(),
    };
    setDraft(updated);
    await savePaper(updated);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 1800);
  };

  const handleCreateNew = () => {
    const now = Date.now();
    setDraft({
      id: `paper-${now}`,
      title: 'Untitled Research Paper',
      authors: draft.authors || 'Universal Knowledge Scholar',
      abstract: 'Concise problem statement, methodology, and empirical findings.',
      latexBody: `\\section{Introduction}\nBegin composing your scholarly manuscript here. Inline math like $E = mc^2$ and display equations:\n$$\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}$$\nrender live via KaTeX.\n`,
      bibtexEntries: [],
      createdAt: now,
      updatedAt: now,
    });
  };

  const insertSnippetAtEnd = (snippet: string) => {
    setDraft((prev) => ({
      ...prev,
      latexBody: `${prev.latexBody}${prev.latexBody.endsWith('\n') ? '' : '\n'}${snippet}`,
    }));
  };

  const handleAddCitationEntry = (entry: BibTeXEntry) => {
    setDraft((prev) => {
      const exists = prev.bibtexEntries.some((b) => b.key === entry.key);
      const nextEntries = exists ? prev.bibtexEntries : [...prev.bibtexEntries, entry];
      return {
        ...prev,
        bibtexEntries: nextEntries,
        latexBody: `${prev.latexBody.trimEnd()} \\cite{${entry.key}}`,
      };
    });
    setShowCitePicker(false);
  };

  const handleAddCustomBib = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customBibTitle.trim()) return;
    const cleanKey =
      (customBibKey.trim() || `ref${draft.bibtexEntries.length + 1}`).replace(/[^a-zA-Z0-9_-]/g, '');
    handleAddCitationEntry({
      key: cleanKey,
      entryType: 'article',
      title: customBibTitle.trim(),
      author: customBibAuthor.trim() || 'Scholar',
      year: customBibYear.trim() || String(new Date().getFullYear()),
      journal: 'Peer-Reviewed Journal',
    });
    setCustomBibKey('');
    setCustomBibAuthor('');
    setCustomBibTitle('');
  };

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Parse LaTeX blocks safely into structured React JSX paragraphs, sections, subsections, and $$...$$ display math
  const renderedSections = useMemo(() => {
    // Extract standalone $$...$$ blocks cleanly even across newlines
    const blocks = draft.latexBody.split(/(\$\$[\s\S]+?\$\$)/g);
    const elements: React.ReactNode[] = [];
    let keyCounter = 0;

    for (const block of blocks) {
      if (!block.trim()) continue;
      if (block.startsWith('$$') && block.endsWith('$$')) {
        elements.push(renderMathSpan(block.slice(2, -2), true, `disp-${keyCounter++}`));
        continue;
      }

      const lines = block.split('\n');
      let paragraphBuffer: string[] = [];

      const flushPara = () => {
        if (paragraphBuffer.length === 0) return;
        const text = paragraphBuffer.join(' ').trim();
        if (text) {
          elements.push(
            <p key={`p-${keyCounter++}`} className="text-sm text-stone-700 dark:text-slate-300 leading-relaxed mb-3">
              {renderInlineLatexText(text, citeIndexMap, (bibKey) => setHighlightedBibKey(bibKey))}
            </p>
          );
        }
        paragraphBuffer = [];
      };

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) {
          flushPara();
          continue;
        }
        const secMatch = line.match(/^\\section\*?\{(.+)\}$/);
        if (secMatch) {
          flushPara();
          elements.push(
            <h2
              key={`sec-${keyCounter++}`}
              className="text-lg font-display font-semibold text-stone-900 dark:text-slate-100 mt-5 mb-2 border-b border-stone-200 dark:border-slate-800 pb-1"
            >
              {secMatch[1]}
            </h2>
          );
          continue;
        }
        const subMatch = line.match(/^\\subsection\*?\{(.+)\}$/);
        if (subMatch) {
          flushPara();
          elements.push(
            <h3
              key={`sub-${keyCounter++}`}
              className="text-base font-display font-medium text-stone-800 dark:text-slate-200 mt-4 mb-1.5"
            >
              {subMatch[1]}
            </h3>
          );
          continue;
        }
        paragraphBuffer.push(line);
      }
      flushPara();
    }

    return elements;
  }, [draft.latexBody, citeIndexMap]);

  const filteredArticles = useMemo(() => {
    const q = citeSearch.trim().toLowerCase();
    return articles
      .filter((a) => !q || a.title.toLowerCase().includes(q) || a.disciplineName.toLowerCase().includes(q))
      .slice(0, 8);
  }, [articles, citeSearch]);

  return (
    <div className="space-y-5">
      {/* Top Draft & Export Bar */}
      <div className="p-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={papers.some((p) => p.id === draft.id) ? draft.id : ''}
            onChange={(e) => {
              const found = papers.find((p) => p.id === e.target.value);
              if (found) setDraft(found);
            }}
            aria-label="Select saved paper draft"
            className="px-3 py-1.5 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 max-w-[240px]"
          >
            <option value="">{papers.length > 0 ? 'Current Working Draft' : 'Starter Manuscript Template'}</option>
            {papers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleCreateNew}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Paper</span>
          </button>

          {papers.some((p) => p.id === draft.id) && (
            <button
              type="button"
              onClick={async () => {
                await deletePaper(draft.id);
                setDraft(DEFAULT_PAPER_DRAFT);
              }}
              aria-label="Delete saved paper"
              className="p-1.5 rounded-lg border border-stone-200 dark:border-slate-800 text-stone-400 hover:text-rose-500 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadFile(`${draft.id}.tex`, serializeFullTex(draft), 'application/x-tex')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export .tex</span>
          </button>
          <button
            type="button"
            onClick={() => downloadFile(`${draft.id}.bib`, serializeBibTeX(draft.bibtexEntries), 'application/x-bibtex')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export .bib</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
          >
            {savedFeedback ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            <span>{savedFeedback ? 'Synced' : 'Save Draft'}</span>
          </button>
        </div>
      </div>

      {/* Split Pane: LaTeX Editor (Left 6) + KaTeX Live Academic Preview (Right 6) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-6 p-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Manuscript Title
              </label>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                className="w-full px-3 py-2 text-sm font-medium rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Authors
              </label>
              <input
                type="text"
                value={draft.authors}
                onChange={(e) => setDraft((d) => ({ ...d, authors: e.target.value }))}
                className="w-full px-3 py-1.5 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Abstract
              </label>
              <textarea
                rows={2}
                value={draft.abstract}
                onChange={(e) => setDraft((d) => ({ ...d, abstract: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          {/* LaTeX Authoring Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-100 dark:border-slate-800">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => insertSnippetAtEnd('\\section{New Section}\n')}
                className="px-2 py-1 text-[11px] font-mono rounded border border-stone-200 dark:border-slate-800 hover:border-cyan-500 cursor-pointer"
              >
                + \section
              </button>
              <button
                type="button"
                onClick={() => insertSnippetAtEnd('$$\\nabla \\cdot \\mathbf{E} = \\frac{\\rho}{\\varepsilon_0}$$\n')}
                className="px-2 py-1 text-[11px] font-mono rounded border border-stone-200 dark:border-slate-800 hover:border-cyan-500 cursor-pointer"
              >
                + $$ Equation $$
              </button>
              <button
                type="button"
                onClick={() => setShowCitePicker((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono rounded border cursor-pointer ${
                  showCitePicker
                    ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                    : 'border-stone-200 dark:border-slate-800 hover:border-cyan-500'
                }`}
              >
                <Quote className="w-3 h-3" />
                <span>Insert \cite{'{}'} ({draft.bibtexEntries.length})</span>
              </button>
            </div>
          </div>

          {/* Citation Picker Drawer */}
          {showCitePicker && (
            <div className="p-3.5 rounded-lg border border-cyan-500/30 bg-stone-50 dark:bg-[#07090E] space-y-3">
              <input
                type="text"
                value={citeSearch}
                onChange={(e) => setCiteSearch(e.target.value)}
                placeholder="Search repository monographs or saved AI briefs to cite..."
                className="w-full px-3 py-1.5 text-xs rounded bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800 focus:outline-none focus:border-cyan-500"
              />

              {briefs.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                    From Saved AI Synthesis Briefs
                  </div>
                  <div className="max-h-28 overflow-y-auto space-y-1">
                    {briefs.slice(0, 4).map((b) =>
                      b.citations.slice(0, 3).map((cit, i) => (
                        <button
                          key={`${b.id}-${i}`}
                          type="button"
                          onClick={() =>
                            handleAddCitationEntry({
                              key: `brief_${b.id.slice(-4)}_${i + 1}`,
                              entryType: cit.sourceType === 'paper' ? 'article' : 'misc',
                              title: cit.title,
                              author: cit.venue || 'Synthesis Source',
                              year: String(new Date(b.createdAt).getFullYear()),
                              journal: cit.venue || 'Retrieved Open Literature',
                              doi: cit.doi,
                              url: cit.url,
                            })
                          }
                          className="w-full text-left px-2.5 py-1.5 text-[11px] rounded border border-stone-200 dark:border-slate-800 hover:border-cyan-500 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="truncate">{cit.title}</span>
                          <span className="font-mono text-[10px] text-cyan-500 shrink-0">+ Cite</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-wider text-stone-400">
                  From Encyclopedic Repository
                </div>
                <div className="max-h-32 overflow-y-auto space-y-1">
                  {filteredArticles.map((art) => (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() =>
                        handleAddCitationEntry({
                          key: art.slug.replace(/[^a-zA-Z0-9]/g, '').slice(0, 14) || art.id,
                          entryType: 'misc',
                          title: art.title,
                          author: 'Universal Knowledge Repository',
                          year: art.updatedAt.slice(0, 4) || '2025',
                          journal: art.disciplineName,
                        })
                      }
                      className="w-full text-left px-2.5 py-1.5 text-[11px] rounded border border-stone-200 dark:border-slate-800 hover:border-cyan-500 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="truncate flex items-center gap-1.5">
                        <BookOpen className="w-3 h-3 text-stone-400 shrink-0" />
                        <span>{art.title}</span>
                      </span>
                      <span className="font-mono text-[10px] text-cyan-500 shrink-0">+ \cite</span>
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleAddCustomBib} className="pt-2 border-t border-stone-200 dark:border-slate-800 grid grid-cols-12 gap-2">
                <input
                  type="text"
                  value={customBibKey}
                  onChange={(e) => setCustomBibKey(e.target.value)}
                  placeholder="Key (e.g. feynman1965)"
                  className="col-span-4 px-2 py-1 text-[11px] font-mono rounded bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800"
                />
                <input
                  type="text"
                  value={customBibAuthor}
                  onChange={(e) => setCustomBibAuthor(e.target.value)}
                  placeholder="Author(s)"
                  className="col-span-5 px-2 py-1 text-[11px] rounded bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800"
                />
                <input
                  type="text"
                  value={customBibYear}
                  onChange={(e) => setCustomBibYear(e.target.value)}
                  placeholder="Year"
                  className="col-span-3 px-2 py-1 text-[11px] font-mono rounded bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800"
                />
                <input
                  type="text"
                  value={customBibTitle}
                  onChange={(e) => setCustomBibTitle(e.target.value)}
                  placeholder="Custom paper or book title..."
                  className="col-span-9 px-2 py-1 text-[11px] rounded bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800"
                />
                <button
                  type="submit"
                  className="col-span-3 px-2 py-1 text-[11px] font-medium rounded bg-cyan-600 text-white cursor-pointer"
                >
                  Add Ref
                </button>
              </form>
            </div>
          )}

          <textarea
            rows={18}
            value={draft.latexBody}
            onChange={(e) => setDraft((d) => ({ ...d, latexBody: e.target.value }))}
            spellCheck={false}
            aria-label="LaTeX manuscript body"
            className="w-full p-4 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 font-mono text-xs leading-relaxed text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/40 resize-y"
          />
        </section>

        {/* Right Publication Preview & BibTeX Panel */}
        <section className="xl:col-span-6 p-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-1.5 text-xs font-mono text-stone-500 dark:text-slate-400">
              <FileText className="w-3.5 h-3.5 text-cyan-500" />
              <span>Publication Preview (KaTeX)</span>
            </div>

            <div className="flex gap-1 p-0.5 rounded-lg bg-stone-100 dark:bg-[#07090E]">
              {(
                [
                  { id: 'rendered', label: 'Typeset Paper' },
                  { id: 'bibtex', label: `BibTeX (${draft.bibtexEntries.length})` },
                  { id: 'fulltex', label: 'LaTeX Source' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPreviewTab(t.id)}
                  className={`px-2.5 py-1 text-[11px] rounded cursor-pointer ${
                    previewTab === t.id
                      ? 'bg-white text-stone-900 shadow-xs dark:bg-slate-800 dark:text-cyan-300 font-medium'
                      : 'text-stone-500 dark:text-slate-400'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {previewTab === 'rendered' && (
            <article className="space-y-4 max-h-[680px] overflow-y-auto pr-2">
              <header className="text-center border-b border-stone-200 dark:border-slate-800 pb-4 space-y-1.5">
                <h1 className="text-2xl font-display font-semibold text-stone-900 dark:text-slate-100 text-balance">
                  {draft.title || 'Untitled Manuscript'}
                </h1>
                <div className="text-xs font-mono text-stone-500 dark:text-slate-400">{draft.authors}</div>
              </header>

              {draft.abstract.trim() && (
                <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 text-xs text-stone-700 dark:text-slate-300 leading-relaxed">
                  <span className="font-mono uppercase tracking-wider text-[10px] text-cyan-600 dark:text-cyan-400 block mb-1">
                    Abstract
                  </span>
                  {draft.abstract}
                </div>
              )}

              <div>{renderedSections}</div>

              {draft.bibtexEntries.length > 0 && (
                <div className="pt-4 border-t border-stone-200 dark:border-slate-800 space-y-2">
                  <h2 className="text-sm font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                    References
                  </h2>
                  <ol className="space-y-1.5 text-xs text-stone-700 dark:text-slate-300">
                    {draft.bibtexEntries.map((bib, idx) => (
                      <li
                        key={bib.key}
                        className={`p-2 rounded transition-colors ${
                          highlightedBibKey === bib.key
                            ? 'bg-cyan-500/15 border border-cyan-500/40'
                            : 'bg-stone-50/70 dark:bg-[#07090E]'
                        }`}
                      >
                        <span className="font-mono text-cyan-600 dark:text-cyan-400 mr-1.5">[{idx + 1}]</span>
                        <span>{bib.author} ({bib.year}). </span>
                        <span className="font-medium">{bib.title}. </span>
                        {bib.journal && <span className="italic">{bib.journal}. </span>}
                        <span className="font-mono text-[10px] text-stone-400">key:{bib.key}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </article>
          )}

          {previewTab === 'bibtex' && (
            <pre className="p-4 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 font-mono text-xs text-stone-800 dark:text-slate-200 overflow-x-auto max-h-[650px]">
              {draft.bibtexEntries.length > 0
                ? serializeBibTeX(draft.bibtexEntries)
                : '% No BibTeX references added yet. Click "Insert \\cite{}" above.'}
            </pre>
          )}

          {previewTab === 'fulltex' && (
            <pre className="p-4 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800 font-mono text-xs text-stone-800 dark:text-slate-200 overflow-x-auto max-h-[650px]">
              {serializeFullTex(draft)}
            </pre>
          )}
        </section>
      </div>
    </div>
  );
};
