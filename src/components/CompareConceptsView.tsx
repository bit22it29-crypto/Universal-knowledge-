import { ArrowLeftRight, BookOpen, Brain, Network } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { GraphEdge, GraphNode, KnowledgeArticle } from '../../shared/types.ts';
import { api } from '../lib/api.ts';

interface CompareConceptsViewProps {
  articles: Array<Pick<KnowledgeArticle, 'id' | 'slug' | 'title' | 'disciplineName'>>;
  initialLeftId?: string;
  initialRightId?: string;
  onOpenArticle: (id: string) => void;
  onAskAiWithPrompt: (prompt: string) => void;
}

export const CompareConceptsView: React.FC<CompareConceptsViewProps> = ({
  articles,
  initialLeftId,
  initialRightId,
  onOpenArticle,
  onAskAiWithPrompt,
}) => {
  const [leftId, setLeftId] = useState<string>(initialLeftId || articles[0]?.id || '');
  const [rightId, setRightId] = useState<string>(initialRightId || articles[1]?.id || articles[0]?.id || '');
  const [leftArticle, setLeftArticle] = useState<KnowledgeArticle | null>(null);
  const [rightArticle, setRightArticle] = useState<KnowledgeArticle | null>(null);
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (initialLeftId) setLeftId(initialLeftId);
    if (initialRightId) setRightId(initialRightId);
  }, [initialLeftId, initialRightId]);

  useEffect(() => {
    api.getGraph('all').then((res) => {
      setNodes(res.nodes);
      setEdges(res.edges);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!leftId || !rightId) return;
    setLoading(true);
    Promise.all([api.getArticle(leftId), api.getArticle(rightId)])
      .then(([a, b]) => {
        setLeftArticle(a.article);
        setRightArticle(b.article);
      })
      .finally(() => setLoading(false));
  }, [leftId, rightId]);

  const handleSwap = () => {
    setLeftId(rightId);
    setRightId(leftId);
  };

  // Compute direct & shared 1-hop graph bridges
  const leftNode = nodes.find((n) => n.articleId === leftId);
  const rightNode = nodes.find((n) => n.articleId === rightId);
  const directBridges =
    leftNode && rightNode
      ? edges.filter(
          (e) =>
            (e.source === leftNode.id && e.target === rightNode.id) ||
            (e.target === leftNode.id && e.source === rightNode.id)
        )
      : [];

  const leftNeighbors = new Set(
    leftNode
      ? edges
          .filter((e) => e.source === leftNode.id || e.target === leftNode.id)
          .map((e) => (e.source === leftNode.id ? e.target : e.source))
      : []
  );
  const sharedBridges =
    rightNode
      ? edges
          .filter((e) => e.source === rightNode.id || e.target === rightNode.id)
          .map((e) => (e.source === rightNode.id ? e.target : e.source))
          .filter((nid) => leftNeighbors.has(nid))
          .map((nid) => nodes.find((n) => n.id === nid))
          .filter((n): n is GraphNode => Boolean(n))
      : [];

  const presetPairs = [
    ['Quantum Mechanics', 'General Relativity'],
    ['Machine Learning', 'Neuroscience'],
    ['DNA & Genetics', 'Evolution'],
    ['Macroeconomics', 'Microeconomics'],
  ];

  const applyPreset = (titleA: string, titleB: string) => {
    const a = articles.find((x) => x.title.toLowerCase().includes(titleA.toLowerCase()));
    const b = articles.find((x) => x.title.toLowerCase().includes(titleB.toLowerCase()));
    if (a) setLeftId(a.id);
    if (b) setRightId(b.id);
  };

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-stone-200 dark:border-slate-800 pb-5">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
            Cross-Disciplinary Analytical Matrix
          </p>
          <h1 className="text-3xl font-display font-medium text-stone-900 dark:text-slate-100 mt-1">
            Compare Monographs Side-by-Side
          </h1>
          <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
            Contrast epistemic status, mathematical formalisms, principles, open questions, and knowledge-graph bridges across any two repository monographs.
          </p>
        </div>

        {leftArticle && rightArticle && (
          <button
            type="button"
            onClick={() =>
              onAskAiWithPrompt(
                `Compare and contrast "${leftArticle.title}" and "${rightArticle.title}", highlighting shared theoretical structures, methodological differences, and open interdisciplinary bridges.`
              )
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Brain className="w-3.5 h-3.5" />
            <span>Synthesize Contrast with AI</span>
          </button>
        )}
      </div>

      {/* Selector Bar */}
      <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-center">
          <div className="md:col-span-5">
            <label className="block text-xs font-mono text-stone-500 dark:text-slate-400 mb-1">
              Monograph A
            </label>
            <select
              value={leftId}
              onChange={(e) => setLeftId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
            >
              {articles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} ({a.disciplineName})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1 flex justify-center pt-4 md:pt-5">
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap compared monographs"
              className="p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          <div className="md:col-span-5">
            <label className="block text-xs font-mono text-stone-500 dark:text-slate-400 mb-1">
              Monograph B
            </label>
            <select
              value={rightId}
              onChange={(e) => setRightId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
            >
              {articles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} ({a.disciplineName})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-slate-400">
          <span className="font-mono">Suggested Pairs:</span>
          {presetPairs.map(([aTitle, bTitle]) => (
            <button
              key={`${aTitle}-${bTitle}`}
              type="button"
              onClick={() => applyPreset(aTitle, bTitle)}
              className="px-2.5 py-1 rounded-md border border-stone-200 dark:border-slate-800 hover:border-cyan-500/60 text-stone-700 dark:text-slate-300 cursor-pointer"
            >
              {aTitle} vs {bTitle}
            </button>
          ))}
        </div>
      </div>

      {/* Graph Bridges Bar */}
      {(directBridges.length > 0 || sharedBridges.length > 0) && (
        <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
            <Network className="w-4 h-4" />
            <span>Epistemic Graph Connections</span>
          </div>
          {directBridges.map((edge) => (
            <div key={edge.id} className="text-sm text-stone-700 dark:text-slate-300">
              <span className="font-mono text-xs text-amber-600 dark:text-amber-400 mr-2">
                [{edge.type.replace(/_/g, ' ')}]
              </span>
              {edge.description}
            </div>
          ))}
          {sharedBridges.length > 0 && (
            <div className="text-xs text-stone-600 dark:text-slate-400 flex flex-wrap items-center gap-2 pt-1">
              <span>Shared conceptual intermediaries:</span>
              {sharedBridges.map((node) => (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => node.articleId && onOpenArticle(node.articleId)}
                  className="text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
                >
                  {node.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {loading || !leftArticle || !rightArticle ? (
        <div className="py-12 text-center text-sm text-stone-500 dark:text-slate-400">
          Loading comparison matrix...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[leftArticle, rightArticle].map((art, colIdx) => (
            <article
              key={`${art.id}-${colIdx}`}
              className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-6"
            >
              <div className="flex items-start justify-between gap-4 border-b border-stone-200 dark:border-slate-800 pb-4">
                <div className="space-y-1">
                  <div className="text-xs font-mono text-stone-500 dark:text-slate-400">
                    {art.disciplineName} · {art.subdisciplineName}
                  </div>
                  <h2 className="text-2xl font-display font-medium text-stone-900 dark:text-slate-100">
                    {art.title}
                  </h2>
                  <div className="text-xs font-mono text-cyan-600 dark:text-cyan-400 tabular-nums">
                    {art.epistemicStatus} · Quality {art.qualityScore}/100 · {art.citations.length} citations
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenArticle(art.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer shrink-0"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Open</span>
                </button>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                  Core Definition
                </h3>
                <p className="text-sm text-stone-700 dark:text-slate-300 leading-relaxed">{art.shortDefinition}</p>
              </div>

              {art.mathematicalEquations.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                    Key Formalisms
                  </h3>
                  {art.mathematicalEquations.slice(0, 2).map((eq) => (
                    <div key={eq.label} className="p-3 rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800">
                      <div className="text-xs text-stone-500 dark:text-slate-400">{eq.label}</div>
                      <div className="text-sm font-mono text-cyan-700 dark:text-cyan-300 mt-0.5 overflow-x-auto">
                        {eq.formula}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                  Fundamental Principles
                </h3>
                <ul className="space-y-1.5 text-xs sm:text-sm text-stone-700 dark:text-slate-300 list-disc pl-5">
                  {art.fundamentalPrinciples.slice(0, 5).map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                  Historical Genesis
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 dark:text-slate-400 leading-relaxed line-clamp-5">
                  {art.historicalDevelopment}
                </p>
              </div>

              <div className="space-y-2 pt-3 border-t border-stone-100 dark:border-slate-800">
                <h3 className="text-xs font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Open Questions
                </h3>
                <ul className="space-y-1.5 text-xs text-stone-600 dark:text-slate-400 list-disc pl-5">
                  {art.controversiesAndOpenQuestions.slice(0, 3).map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
