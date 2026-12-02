import { useEffect, useRef, useState } from "react";
import Sigma from "sigma";
import type { NodeDisplayData, EdgeDisplayData } from "sigma/types";
import { Maximize2, Minus, Plus } from "lucide-react";
import type { EdgeAttrs, KG, NodeAttrs } from "../lib/graph";
import { nodeColor } from "../lib/style";
import type { ColorMode } from "../lib/types";

interface Props {
  graph: KG;
  colorMode: ColorMode;
  visibleNodes: Set<string>;
  visibleEdges: Set<string>;
  selected: string | null;
  onSelect: (id: string | null) => void;
  fitKey: string;                       // changes => re-frame the camera on the visible nodes
}

const DIM_NODE = "#262a33";
const DIM_EDGE = "#1b1e25";
const EDGE = "#3a3f4c";
const ACCENT = "#c8a24a";
const LABEL = "#d4d4d8";
const FONT = "Inter, ui-sans-serif, system-ui, sans-serif";
const SHEET_SHIFT = -0.45;     // sign verified visually: moves the node up on screen

export default function GraphView({ graph, colorMode, visibleNodes, visibleEdges, selected, onSelect, fitKey }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const sigmaRef = useRef<Sigma<NodeAttrs, EdgeAttrs> | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  // keep the latest onSelect without re-creating sigma
  const onSelectRef = useRef(onSelect);
  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);

  // everything the reducers read lives in one ref, so sigma is created only once
  const view = useRef({ colorMode, visibleNodes, visibleEdges, selected, hovered, neighbors: new Set<string>() });

  useEffect(() => {
    if (!container.current) return;
    const sigma = new Sigma<NodeAttrs, EdgeAttrs>(graph, container.current, {
      settings: {
        itemSizesReference: "screen",
        zoomToSizeRatioFunction: (ratio: number) => Math.sqrt(ratio),
        labelRenderedSizeThreshold: 7,
        labelDensity: 0.5,
        labelGridCellSize: 140,
        stagePadding: 40,
        minCameraRatio: 0.03,
        maxCameraRatio: 3,
      },
      nodeReducer: (node, data) => {
        const v = view.current;
        const res: Partial<NodeDisplayData> = {
          labelColor: LABEL,
          labelFont: FONT,
          labelSize: 12,
          backdropColor: "#171a22",
          backdropShadowColor: "rgba(0,0,0,0.6)",
          color: nodeColor(graph.getNodeAttribute(node, "data"), v.colorMode),
        };
        if (!v.visibleNodes.has(node)) return { ...res, visibility: "hidden", labelVisibility: "hidden" };
        const active = v.hovered ?? v.selected;
        if (active) {
          if (node === active) return { ...res, highlighted: true, labelVisibility: "visible", depth: "topNodes", size: data.size * 1.15 };
          if (v.neighbors.has(node)) return { ...res, labelVisibility: "visible", depth: "topNodes" };
          return { ...res, color: DIM_NODE, labelVisibility: "hidden" };
        }
        return res;
      },
      edgeReducer: (edge) => {
        const v = view.current;
        if (!v.visibleEdges.has(edge)) return { visibility: "hidden" } as Partial<EdgeDisplayData>;
        const active = v.hovered ?? v.selected;
        if (active) {
          const [s, t] = graph.extremities(edge);
          if (s === active || t === active) return { color: ACCENT, depth: "topEdges" };
          return { color: DIM_EDGE };
        }
        return { color: EDGE };
      },
    });
    sigmaRef.current = sigma;

    sigma.on("enterNode", ({ node }) => {
      setHovered(node);
      if (container.current) container.current.style.cursor = "pointer";
    });
    sigma.on("leaveNode", () => {
      setHovered(null);
      if (container.current) container.current.style.cursor = "default";
    });
    sigma.on("clickNode", ({ node }) => onSelectRef.current(node));
    sigma.on("clickStage", () => onSelectRef.current(null));

    return () => {
      sigma.kill();
      sigmaRef.current = null;
    };
  }, [graph]);

  // push React state into the reducers and refresh
  useEffect(() => {
    const active = hovered ?? selected;
    const neighbors = new Set<string>();
    if (active && graph.hasNode(active)) {
      graph.forEachEdge(active, (edge, _a, s, t) => {
        if (visibleEdges.has(edge)) neighbors.add(s === active ? t : s);
      });
    }
    view.current = { colorMode, visibleNodes, visibleEdges, selected, hovered, neighbors };
    sigmaRef.current?.refresh();
  }, [graph, colorMode, visibleNodes, visibleEdges, selected, hovered]);

  // re-frame on the visible nodes when the story changes
  useEffect(() => {
    const sigma = sigmaRef.current;
    if (!sigma || visibleNodes.size === 0) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    visibleNodes.forEach((n) => {
      const d = sigma.getNodeDisplayData(n);
      if (!d) return;
      x0 = Math.min(x0, d.x); y0 = Math.min(y0, d.y); x1 = Math.max(x1, d.x); y1 = Math.max(y1, d.y);
    });
    if (!isFinite(x0)) return;
    const ratio = Math.min(Math.max(Math.max(x1 - x0, y1 - y0) * 1.1, 0.05), 1.2);
    sigma.getCamera().animate({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, ratio }, { duration: 600 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  // fly to the selected node
  useEffect(() => {
    const sigma = sigmaRef.current;
    if (!sigma || !selected) return;
    const d = sigma.getNodeDisplayData(selected);
    if (!d) return;
    const ratio = Math.min(sigma.getCamera().ratio, 0.35);
    // on phones the profile is a bottom sheet: place the node in the visible top part instead of the centre
    const { width, height } = sigma.getDimensions();
    const isPhone = window.matchMedia("(max-width: 767px)").matches;
    const offset = isPhone ? SHEET_SHIFT * ratio * (height / Math.min(width, height)) : 0;
    sigma.getCamera().animate({ x: d.x, y: d.y + offset, ratio }, { duration: 600 });
  }, [selected]);

  const cam = () => sigmaRef.current?.getCamera();
  return (
    <div className="relative h-full w-full">
      <div ref={container} className="absolute inset-0" />
      <div className="absolute bottom-4 right-4 flex flex-col overflow-hidden rounded-lg border border-line bg-panel/90 backdrop-blur">
        <button aria-label="Zoom in" className="p-2 text-zinc-400 hover:bg-white/5 hover:text-zinc-100" onClick={() => cam()?.zoomIn({ duration: 250 })}>
          <Plus size={16} />
        </button>
        <button aria-label="Zoom out" className="border-y border-line p-2 text-zinc-400 hover:bg-white/5 hover:text-zinc-100" onClick={() => cam()?.zoomOut({ duration: 250 })}>
          <Minus size={16} />
        </button>
        <button aria-label="Reset view" className="p-2 text-zinc-400 hover:bg-white/5 hover:text-zinc-100" onClick={() => cam()?.reset({ duration: 400 })}>
          <Maximize2 size={16} />
        </button>
      </div>
    </div>
  );
}
