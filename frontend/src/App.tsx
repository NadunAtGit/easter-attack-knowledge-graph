import { useCallback, useEffect, useMemo, useState } from "react";
import { Info, Network } from "lucide-react";
import GraphView from "./components/GraphView";
import SearchBar from "./components/SearchBar";
import ProfilePanel from "./components/ProfilePanel";
import Sidebar from "./components/Sidebar";
import AboutModal from "./components/AboutModal";
import { buildGraph, loadGraphData } from "./lib/graph";
import type { KG } from "./lib/graph";
import { RELATION_GROUPS, STORIES } from "./lib/style";
import type { ColorMode, GraphData, StoryId } from "./lib/types";

const ALL_GROUPS = new Set(RELATION_GROUPS.map((g) => g.id));
const ALL_STATUSES = new Set(["established", "testimony", "alleged"]);

function toggle(set: Set<string>, v: string) {
  const next = new Set(set);
  if (next.has(v)) next.delete(v); else next.add(v);
  return next;
}

export default function App() {
  const [data, setData] = useState<GraphData | null>(null);
  const [graph, setGraph] = useState<KG | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [story, setStory] = useState<StoryId>("all");
  const [colorMode, setColorMode] = useState<ColorMode>("role");
  const [groups, setGroups] = useState<Set<string>>(ALL_GROUPS);
  const [statuses, setStatuses] = useState<Set<string>>(ALL_STATUSES);
  const [selected, setSelected] = useState<string | null>(null);
  const [about, setAbout] = useState(false);

  useEffect(() => {
    loadGraphData()
      .then((d) => { setData(d); setGraph(buildGraph(d)); })
      .catch((e: Error) => setError(e.message));
  }, []);

  // which nodes / edges the current story + filters show
  const { visibleNodes, visibleEdges } = useMemo(() => {
    const nodes = new Set<string>();
    const edges = new Set<string>();
    if (!graph) return { visibleNodes: nodes, visibleEdges: edges };
    const s = STORIES.find((x) => x.id === story)!;
    const types = s.edgeTypes ?? new Set(RELATION_GROUPS.filter((g) => groups.has(g.id)).flatMap((g) => g.types));

    graph.forEachEdge((key, attrs, src, tgt) => {
      const d = attrs.data;
      if (!types.has(d.type) || !statuses.has(d.status)) return;
      if (!s.anchor(graph.getNodeAttribute(src, "data")) && !s.anchor(graph.getNodeAttribute(tgt, "data"))) return;
      edges.add(key); nodes.add(src); nodes.add(tgt);
    });
    if (story === "all") graph.forEachNode((n) => nodes.add(n));
    if (selected) nodes.add(selected);
    return { visibleNodes: nodes, visibleEdges: edges };
  }, [graph, story, groups, statuses, selected]);

  const ranked = useMemo(() => (data ? [...data.nodes].sort((a, b) => b.pagerank - a.pagerank) : []), [data]);
  const top = useMemo(() => ranked.filter((n) => n.type === "Person").slice(0, 12), [ranked]);
  const selectedNode = selected && graph?.hasNode(selected) ? graph.getNodeAttribute(selected, "data") : null;

  const select = useCallback((id: string | null) => setSelected(id), []);

  if (error) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <div>
          <p className="text-lg text-red-300">Could not load the graph</p>
          <p className="mt-1 text-sm text-zinc-500">{error}. Run <code>python scripts/export_graph.py</code> first.</p>
        </div>
      </div>
    );
  }
  if (!data || !graph) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-zinc-500">
        <Network className="animate-pulse text-accent" size={32} />
        <p className="text-sm">Laying out the network…</p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-16 shrink-0 items-center gap-4 border-b border-line px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Network className="shrink-0 text-accent" size={22} />
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-zinc-50">Easter Sunday Attacks · Knowledge Graph</h1>
            <p className="truncate text-xs text-zinc-500">Built from the Presidential Commission of Inquiry report (2021)</p>
          </div>
        </div>
        <div className="flex flex-1 justify-center">
          <SearchBar nodes={data.nodes} onPick={select} />
        </div>
        <button
          onClick={() => setAbout(true)}
          className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm text-zinc-300 hover:border-zinc-600 hover:text-zinc-50"
        >
          <Info size={15} /> About
        </button>
      </header>

      <main className="flex min-h-0 flex-1">
        <div className="hidden w-72 shrink-0 border-r border-line bg-panel/40 lg:block">
          <Sidebar
            story={story}
            setStory={(s) => { setStory(s); setSelected(null); }}
            colorMode={colorMode}
            setColorMode={setColorMode}
            groups={groups}
            toggleGroup={(g) => setGroups((s) => toggle(s, g))}
            statuses={statuses}
            toggleStatus={(v) => setStatuses((s) => toggle(s, v))}
            counts={{ nodes: visibleNodes.size, edges: visibleEdges.size }}
            top={top}
            onSelect={select}
          />
        </div>

        <div className="relative min-w-0 flex-1">
          <GraphView
            graph={graph}
            colorMode={colorMode}
            visibleNodes={visibleNodes}
            visibleEdges={visibleEdges}
            selected={selected}
            onSelect={select}
            fitKey={story}
          />
          {!selected && (
            <div className="pointer-events-none absolute left-4 top-4 rounded-lg border border-line bg-panel/80 px-3 py-2 text-xs text-zinc-400 backdrop-blur">
              Hover to highlight connections · click a node to read the evidence
            </div>
          )}
          <p className="pointer-events-none absolute bottom-4 left-4 max-w-md text-[11px] leading-snug text-zinc-600">
            Shows what the Commission's report records; not a court verdict. Every relationship links to a quote and page in the report.
          </p>
        </div>

        {selectedNode && (
          <div className="w-[26rem] shrink-0 border-l border-line bg-panel/60">
            <ProfilePanel
              graph={graph}
              node={selectedNode}
              rank={ranked.findIndex((n) => n.id === selectedNode.id) + 1}
              visibleEdges={visibleEdges}
              onSelect={select}
              onClose={() => select(null)}
            />
          </div>
        )}
      </main>

      {about && <AboutModal stats={data.stats} onClose={() => setAbout(false)} />}
    </div>
  );
}
