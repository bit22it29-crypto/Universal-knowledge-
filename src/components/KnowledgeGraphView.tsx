import * as d3 from 'd3';
import { BookOpen, Plus, RotateCcw, Search, ZoomIn, ZoomOut } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { Discipline, GraphEdge, GraphNode, RelationshipType } from '../../shared/types.ts';
import { api } from '../lib/api.ts';

interface KnowledgeGraphViewProps {
  disciplines: Discipline[];
  initialPathFromId?: string;
  initialPathToId?: string;
  onOpenArticle: (id: string) => void;
}

interface SimNode extends d3.SimulationNodeDatum, GraphNode {}
interface SimLink extends d3.SimulationLinkDatum<SimNode> {
  id: string;
  type: RelationshipType;
  description: string;
  strength: number;
}

const EDGE_COLORS: Record<RelationshipType, string> = {
  related_to: '#64748B',
  depends_on: '#06B6D4',
  contradicts: '#F43F5E',
  explains: '#10B981',
  extends: '#3B82F6',
  historically_influenced: '#F59E0B',
  application_of: '#8B5CF6',
  part_of: '#14B8A6',
};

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

export const KnowledgeGraphView: React.FC<KnowledgeGraphViewProps> = ({
  disciplines,
  initialPathFromId,
  initialPathToId,
  onOpenArticle,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [disciplineFilter, setDisciplineFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<GraphEdge | null>(null);
  const [resetTick, setResetTick] = useState(0);

  // Add connection form state
  const [showAddEdge, setShowAddEdge] = useState(false);
  const [newSource, setNewSource] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newType, setNewType] = useState<RelationshipType>('related_to');
  const [newDesc, setNewDesc] = useState('');
  const [edgeError, setEdgeError] = useState<string | null>(null);

  // Shortest epistemic path finder
  const [pathFromId, setPathFromId] = useState(initialPathFromId || '');
  const [pathToId, setPathToId] = useState(initialPathToId || '');

  useEffect(() => {
    if (initialPathFromId) setPathFromId(initialPathFromId);
    if (initialPathToId) setPathToId(initialPathToId);
  }, [initialPathFromId, initialPathToId]);

  const loadGraph = async () => {
    const res = await api.getGraph(disciplineFilter);
    setNodes(res.nodes);
    setEdges(res.edges);
    const validIds = new Set(res.nodes.map((n) => n.id));
    if (res.nodes.length >= 2) {
      if (!newSource || !validIds.has(newSource)) setNewSource(res.nodes[0].id);
      if (!newTarget || !validIds.has(newTarget)) setNewTarget(res.nodes[1].id);
      if (!pathFromId || !validIds.has(pathFromId)) setPathFromId(res.nodes[0].id);
      if (!pathToId || !validIds.has(pathToId)) {
        setPathToId(res.nodes[Math.min(3, res.nodes.length - 1)].id);
      }
    } else {
      setNewSource(res.nodes[0]?.id || '');
      setNewTarget('');
      setPathFromId(res.nodes[0]?.id || '');
      setPathToId('');
    }
  };

  useEffect(() => {
    loadGraph();
  }, [disciplineFilter]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || nodes.length === 0) return;

    const width = svgEl.clientWidth || 920;
    const height = 600;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const g = svg.append('g');

    const zoomBehavior = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.35, 3])
      .on('zoom', (event) => {
        g.attr('transform', event.transform.toString());
      });

    zoomRef.current = zoomBehavior;
    svg.call(zoomBehavior);

    const simNodes: SimNode[] = nodes.map((n) => ({ ...n }));
    const nodeById = new Map(simNodes.map((n) => [n.id, n]));
    const simLinks: SimLink[] = edges
      .filter((e) => nodeById.has(e.source) && nodeById.has(e.target))
      .map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: e.type,
        description: e.description,
        strength: e.strength,
      }));

    const simulation = d3
      .forceSimulation<SimNode>(simNodes)
      .force(
        'link',
        d3
          .forceLink<SimNode, SimLink>(simLinks)
          .id((d) => d.id)
          .distance(135)
      )
      .force('charge', d3.forceManyBody().strength(-360))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius(42));

    const link = g
      .append('g')
      .selectAll('line')
      .data(simLinks)
      .enter()
      .append('line')
      .attr('class', 'graph-edge')
      .attr('stroke', (d) => EDGE_COLORS[d.type] || '#64748B')
      .attr('stroke-opacity', 0.65)
      .attr('stroke-width', 2)
      .style('cursor', 'pointer')
      .on('click', (_ev, d) => {
        const rawEdge = edges.find((e) => e.id === d.id) || null;
        setSelectedEdge(rawEdge);
        setSelectedNode(null);
      });

    const nodeGroup = g
      .append('g')
      .selectAll('g')
      .data(simNodes)
      .enter()
      .append('g')
      .attr('class', 'graph-node')
      .style('cursor', 'pointer')
      .call(
        d3
          .drag<SVGGElement, SimNode>()
          .on('start', (event, d) => {
            if (!event.active) simulation.alphaTarget(0.3).restart();
            d.fx = d.x;
            d.fy = d.y;
          })
          .on('drag', (event, d) => {
            d.fx = event.x;
            d.fy = event.y;
          })
          .on('end', (event, d) => {
            if (!event.active) simulation.alphaTarget(0);
            d.fx = null;
            d.fy = null;
          })
      )
      .on('click', (_ev, d) => {
        setSelectedNode(d);
        setSelectedEdge(null);
      })
      .on('dblclick', (_ev, d) => {
        if (d.articleId) onOpenArticle(d.articleId);
      });

    nodeGroup
      .append('circle')
      .attr('r', (d) => (d.articleId ? 15 : 10))
      .attr('fill', (d) => (d.articleId ? DISC_COLORS[d.disciplineId] || '#06B6D4' : '#475569'))
      .attr('stroke', '#0F172A')
      .attr('stroke-width', 2);

    nodeGroup
      .append('text')
      .text((d) => d.label)
      .attr('x', 19)
      .attr('y', 4)
      .attr('font-size', '11px')
      .attr('font-family', 'Plus Jakarta Sans, sans-serif')
      .attr('fill', 'currentColor')
      .style('pointer-events', 'none');

    simulation.on('tick', () => {
      link
        .attr('x1', (d) => (d.source as SimNode).x || 0)
        .attr('y1', (d) => (d.source as SimNode).y || 0)
        .attr('x2', (d) => (d.target as SimNode).x || 0)
        .attr('y2', (d) => (d.target as SimNode).y || 0);

      nodeGroup.attr('transform', (d) => `translate(${d.x || 0},${d.y || 0})`);
    });

    return () => {
      simulation.stop();
    };
  }, [nodes, edges, resetTick]);

  // Compute shortest path via BFS between pathFromId & pathToId
  const shortestPath = React.useMemo(() => {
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

  // Update node & edge highlight styling without restarting the force layout
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const qLower = searchQuery.trim().toLowerCase();
    const pathNodeSet = new Set(shortestPath?.nodeIds || []);
    const pathEdgeSet = shortestPath?.edgeIds || new Set<string>();

    d3.select(svgEl)
      .selectAll<SVGCircleElement, SimNode>('g.graph-node circle')
      .attr('fill', (d) => {
        if (qLower && d.label.toLowerCase().includes(qLower)) return '#F59E0B';
        if (pathNodeSet.has(d.id)) return '#F59E0B';
        return d.articleId ? DISC_COLORS[d.disciplineId] || '#06B6D4' : '#475569';
      })
      .attr('stroke-width', (d) => (pathNodeSet.has(d.id) ? 3 : 2));

    d3.select(svgEl)
      .selectAll<SVGLineElement, SimLink>('line.graph-edge')
      .attr('stroke', (d) => (pathEdgeSet.has(d.id) ? '#F59E0B' : EDGE_COLORS[d.type] || '#64748B'))
      .attr('stroke-width', (d) => (pathEdgeSet.has(d.id) ? 3.5 : 2))
      .attr('stroke-opacity', (d) => (pathEdgeSet.size > 0 ? (pathEdgeSet.has(d.id) ? 1 : 0.25) : 0.65));
  }, [searchQuery, nodes, edges, shortestPath, resetTick]);

  const handleZoomBy = (factor: number) => {
    if (!svgRef.current || !zoomRef.current) return;
    d3.select(svgRef.current).transition().duration(180).call(zoomRef.current.scaleBy, factor);
  };

  const handleResetZoomAndLayout = () => {
    if (svgRef.current && zoomRef.current) {
      d3.select(svgRef.current).transition().duration(180).call(zoomRef.current.transform, d3.zoomIdentity);
    }
    setResetTick((t) => t + 1);
  };

  const handleAddEdge = async (e: React.FormEvent) => {
    e.preventDefault();
    setEdgeError(null);
    if (!newSource || !newTarget) {
      setEdgeError('Select both a source and target concept.');
      return;
    }
    if (newSource === newTarget) {
      setEdgeError('Source and target concepts must be different.');
      return;
    }
    if (!newDesc.trim()) {
      setEdgeError('Provide a brief explanation of how the concepts connect.');
      return;
    }
    try {
      await api.addGraphEdge({ source: newSource, target: newTarget, type: newType, description: newDesc });
      setNewDesc('');
      setShowAddEdge(false);
      await loadGraph();
    } catch (err) {
      setEdgeError(err instanceof Error ? err.message : 'Unable to save connection.');
    }
  };

  const neighborEdges = selectedNode
    ? edges.filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
    : [];

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-stone-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-3xl font-display font-medium text-stone-900 dark:text-slate-100">
            Universal Knowledge Graph
          </h1>
          <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
            Drag, zoom, click nodes or edges to trace dependencies, and double-click cyan nodes to open monographs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Highlight concept..."
              className="pl-8 pr-3 py-2 text-xs rounded-lg bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800 focus:outline-none"
            />
          </div>
          <select
            value={disciplineFilter}
            onChange={(e) => setDisciplineFilter(e.target.value)}
            aria-label="Filter graph by discipline"
            className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#0E131D] border border-stone-200 dark:border-slate-800"
          >
            <option value="all">All Divisions</option>
            {disciplines.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code}. {d.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => handleZoomBy(1.25)}
            aria-label="Zoom in graph"
            className="p-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0E131D] cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleZoomBy(0.8)}
            aria-label="Zoom out graph"
            className="p-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0E131D] cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetZoomAndLayout}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0E131D] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddEdge((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Link Concepts</span>
          </button>
        </div>
      </div>

      {showAddEdge && (
        <form
          onSubmit={handleAddEdge}
          className="p-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] space-y-3"
        >
          {edgeError && <p className="text-xs text-rose-600 dark:text-rose-400">{edgeError}</p>}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs text-stone-500 dark:text-slate-400 mb-1">Source Concept</label>
              <select
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
              >
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-stone-500 dark:text-slate-400 mb-1">Relationship Type</label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as RelationshipType)}
                className="w-full px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
              >
                <option value="related_to">Related to</option>
                <option value="depends_on">Depends on</option>
                <option value="explains">Explains</option>
                <option value="extends">Extends</option>
                <option value="contradicts">Contradicts</option>
                <option value="application_of">Application of</option>
                <option value="historically_influenced">Historically influenced</option>
                <option value="part_of">Part of</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-stone-500 dark:text-slate-400 mb-1">Target Concept</label>
              <select
                value={newTarget}
                onChange={(e) => setNewTarget(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
              >
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Explain connection..."
                className="flex-1 px-3 py-2 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium rounded-lg bg-cyan-600 text-white cursor-pointer whitespace-nowrap"
              >
                Save
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] overflow-hidden relative">
          <svg
            ref={svgRef}
            className="w-full h-[600px] text-stone-800 dark:text-slate-200 cursor-grab active:cursor-grabbing"
          />
          <div className="px-4 py-2.5 border-t border-stone-200 dark:border-slate-800 flex flex-wrap gap-4 text-[11px] font-mono text-stone-500 dark:text-slate-400">
            <span>Nodes: {nodes.length}</span>
            <span>Edges: {edges.length}</span>
            <span>Cyan = Full Monograph</span>
            <span>Amber = Search Match</span>
            <span>Click edge for relation details</span>
          </div>
        </div>

        <aside className="lg:col-span-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] p-6 space-y-5">
          {selectedNode ? (
            <>
              <div className="space-y-2">
                <div className="text-xs font-mono text-cyan-600 dark:text-cyan-400">
                  {selectedNode.disciplineName} · {selectedNode.kind}
                </div>
                <h2 className="text-2xl font-display font-medium text-stone-900 dark:text-slate-100">
                  {selectedNode.label}
                </h2>
                <p className="text-sm text-stone-600 dark:text-slate-300 leading-relaxed">{selectedNode.summary}</p>
              </div>
              {selectedNode.articleId && (
                <button
                  type="button"
                  onClick={() => onOpenArticle(selectedNode.articleId!)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Open Full Monograph</span>
                </button>
              )}
              <div className="space-y-2 pt-3 border-t border-stone-200 dark:border-slate-800">
                <h3 className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                  Connected Concepts ({neighborEdges.length})
                </h3>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {neighborEdges.map((edge) => {
                    const otherId = edge.source === selectedNode.id ? edge.target : edge.source;
                    const other = nodes.find((n) => n.id === otherId);
                    return (
                      <div
                        key={edge.id}
                        className="p-3 rounded-lg border border-stone-200 dark:border-slate-800 text-xs space-y-1"
                      >
                        <div className="font-mono text-cyan-600 dark:text-cyan-400">
                          {edge.type.replace(/_/g, ' ')} → {other?.label || otherId}
                        </div>
                        <p className="text-stone-600 dark:text-slate-400">{edge.description}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : selectedEdge ? (
            <div className="space-y-3">
              <div className="text-xs font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                Edge Relationship · {selectedEdge.type.replace(/_/g, ' ')}
              </div>
              <h2 className="text-xl font-display font-medium text-stone-900 dark:text-slate-100">
                {nodes.find((n) => n.id === selectedEdge.source)?.label} →{' '}
                {nodes.find((n) => n.id === selectedEdge.target)?.label}
              </h2>
              <p className="text-sm text-stone-600 dark:text-slate-300 leading-relaxed">{selectedEdge.description}</p>
            </div>
          ) : (
            <div className="space-y-4">
              <h2 className="text-lg font-display font-medium text-stone-900 dark:text-slate-100">
                Cross-Disciplinary Inspector
              </h2>
              <p className="text-sm text-stone-600 dark:text-slate-400 leading-relaxed">
                Select any node or connecting line in the graph to inspect its epistemic bridges—for instance, how Shannon information theory connects to thermodynamics, machine learning, and quantum physics.
              </p>
              <div className="space-y-3 pt-3 border-t border-stone-200 dark:border-slate-800">
                <div className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                  Shortest Path Tracer
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <select
                    value={pathFromId}
                    onChange={(e) => setPathFromId(e.target.value)}
                    aria-label="Path start concept"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                  >
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        From: {n.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={pathToId}
                    onChange={(e) => setPathToId(e.target.value)}
                    aria-label="Path target concept"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-stone-50 dark:bg-[#07090E] border border-stone-200 dark:border-slate-800"
                  >
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        To: {n.label}
                      </option>
                    ))}
                  </select>
                </div>
                {shortestPath ? (
                  <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                    <div className="font-mono">
                      Shortest chain ({shortestPath.nodeIds.length - 1} hops):
                    </div>
                    <div className="leading-relaxed">
                      {shortestPath.nodeIds
                        .map((id) => nodes.find((n) => n.id === id)?.label || id)
                        .join(' → ')}
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-stone-500 dark:text-slate-400">
                    {pathFromId === pathToId
                      ? 'Select two distinct concepts to highlight their shortest bridge.'
                      : 'No path exists within the currently filtered graph.'}
                  </p>
                )}
              </div>

              <div className="space-y-2 pt-3 border-t border-stone-200 dark:border-slate-800">
                <div className="text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                  Relationship Legend
                </div>
                {Object.entries(EDGE_COLORS).map(([k, color]) => (
                  <div key={k} className="flex items-center gap-2 text-xs text-stone-600 dark:text-slate-400">
                    <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: color }} />
                    <span className="font-mono">{k.replace(/_/g, ' ')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
