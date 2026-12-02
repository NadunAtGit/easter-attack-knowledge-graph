import { MultiDirectedGraph } from "graphology";
import forceAtlas2 from "graphology-layout-forceatlas2";
import type { GEdge, GNode, GraphData } from "./types";

export interface NodeAttrs {
  label: string;
  x: number;
  y: number;
  size: number;
  color: string;
  data: GNode;
}
export interface EdgeAttrs {
  size: number;
  color: string;
  data: GEdge;
}
export type KG = MultiDirectedGraph<NodeAttrs, EdgeAttrs>;

export async function loadGraphData(): Promise<GraphData> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/graph.json`);
  if (!res.ok) throw new Error(`Could not load graph.json (${res.status})`);
  return res.json();
}

/** Small deterministic PRNG so the layout is the same on every load. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildGraph(data: GraphData): KG {
  const g: KG = new MultiDirectedGraph();
  const rand = mulberry32(42);
  const maxPr = Math.max(...data.nodes.map((n) => n.pagerank), 1e-9);

  for (const n of data.nodes) {
    g.addNode(n.id, {
      label: n.name,
      x: rand() * 100,
      y: rand() * 100,
      size: 2.5 + 14 * Math.sqrt(n.pagerank / maxPr),
      color: "#71717a",
      data: n,
    });
  }
  data.edges.forEach((e, i) => {
    if (g.hasNode(e.source) && g.hasNode(e.target)) {
      g.addDirectedEdgeWithKey(`e${i}`, e.source, e.target, {
        size: Math.min(0.6 + 0.6 * Math.log2(e.count), 2.5),
        color: "#3a3f4c",
        data: e,
      });
    }
  });

  forceAtlas2.assign(g, {
    iterations: 400,
    settings: { ...forceAtlas2.inferSettings(g), gravity: 1.5, scalingRatio: 12, barnesHutOptimize: true },
  });
  return g;
}
