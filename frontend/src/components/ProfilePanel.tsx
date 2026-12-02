import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, FileText, X } from "lucide-react";
import type { KG } from "../lib/graph";
import type { GEdge, GNode } from "../lib/types";
import { STATUS_STYLES, kindLabel, nodeColor, relationLabel } from "../lib/style";

interface Link { edge: GEdge; other: GNode; outgoing: boolean }

export default function ProfilePanel({ graph, node, rank, visibleEdges, onSelect, onClose }: {
  graph: KG;
  node: GNode;
  rank: number;
  visibleEdges: Set<string>;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const groups = useMemo(() => {
    const byType = new Map<string, Link[]>();
    graph.forEachEdge(node.id, (key, attrs, s, t) => {
      if (!visibleEdges.has(key)) return;
      const outgoing = s === node.id;
      const other = graph.getNodeAttribute(outgoing ? t : s, "data");
      const list = byType.get(attrs.data.type) ?? [];
      list.push({ edge: attrs.data, other, outgoing });
      byType.set(attrs.data.type, list);
    });
    for (const list of byType.values()) list.sort((a, b) => b.edge.count - a.edge.count);
    return [...byType.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [graph, node.id, visibleEdges]);

  const total = groups.reduce((n, [, l]) => n + l.length, 0);

  return (
    <aside className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto md:overflow-hidden">
      <header className="border-b border-line p-4 md:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-1 flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-500">
              <span className="h-2 w-2 rounded-full" style={{ background: nodeColor(node, "role") }} />
              {kindLabel(node)}
            </div>
            <h2 className="text-xl font-semibold leading-tight text-zinc-50">{node.name}</h2>
          </div>
          <button aria-label="Close" onClick={onClose} className="rounded-md p-1 text-zinc-500 hover:bg-white/5 hover:text-zinc-200">
            <X size={18} />
          </button>
        </div>

        {node.positions.length > 0 && (
          <p className="mt-2 text-sm text-zinc-300">{node.positions.slice(0, 3).join(" · ")}</p>
        )}
        {node.description && <p className="mt-2 text-sm leading-relaxed text-zinc-400">{node.description}</p>}

        <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
          <Stat label="Mentions" value={node.mentions} />
          <Stat label="Connections" value={node.degree} />
          <Stat label="Centrality rank" value={rank > 0 ? `#${rank}` : "–"} />
        </dl>

        {node.aliases.length > 0 && (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-zinc-500 hover:text-zinc-300">Also known as ({node.aliases.length})</summary>
            <p className="mt-1 text-zinc-400">{node.aliases.join(" · ")}</p>
          </details>
        )}
        {node.firstPage && (
          <p className="mt-2 text-xs text-zinc-500">First mentioned on report page {node.firstPage}</p>
        )}
      </header>

      <div className="p-4 md:min-h-0 md:flex-1 md:overflow-y-auto md:p-5">
        <h3 className="mb-3 text-xs font-medium uppercase tracking-wider text-zinc-500">
          Relationships ({total}) · with evidence from the report
        </h3>
        {groups.length === 0 && <p className="text-sm text-zinc-500">No relationships in the current view.</p>}
        <div className="space-y-5">
          {groups.map(([type, links]) => (
            <section key={type}>
              <h4 className="mb-2 text-sm font-medium capitalize text-accent">{relationLabel(type)}</h4>
              <ul className="space-y-2">
                {links.map((l, i) => <LinkRow key={i} link={l} onSelect={onSelect} />)}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </aside>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-line bg-ink/60 px-2 py-2">
      <dd className="text-lg font-semibold text-zinc-100">{value}</dd>
      <dt className="text-[11px] text-zinc-500">{label}</dt>
    </div>
  );
}

function LinkRow({ link, onSelect }: { link: Link; onSelect: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const { edge, other, outgoing } = link;
  const Arrow = outgoing ? ArrowRight : ArrowLeft;
  return (
    <li className="rounded-lg border border-line bg-ink/40">
      <div className="flex items-center gap-2 px-3 py-2">
        <Arrow size={14} className="shrink-0 text-zinc-500" aria-label={outgoing ? "outgoing" : "incoming"} />
        <button onClick={() => onSelect(other.id)} className="min-w-0 flex-1 truncate text-left text-sm text-zinc-100 hover:text-accent">
          {other.name}
          {edge.detail && <span className="ml-1 text-zinc-500">({edge.detail})</span>}
        </button>
        <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ${STATUS_STYLES[edge.status] ?? ""}`}>
          {edge.status}
        </span>
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-xs text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
          aria-expanded={open}
        >
          <FileText size={12} /> {edge.count}
          <ChevronDown size={12} className={`transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open && (
        <div className="space-y-2 border-t border-line px-3 py-3">
          {edge.quotes.map((q, i) => (
            <blockquote key={i} className="border-l-2 border-accent/50 pl-3 text-sm italic leading-relaxed text-zinc-300">
              “{q}”
            </blockquote>
          ))}
          <p className="text-xs text-zinc-500">
            Report page{edge.pages.length > 1 ? "s" : ""} {edge.pages.join(", ")}
            {edge.dates.length > 0 && <> · {edge.dates.join(", ")}</>}
            {edge.count > edge.quotes.length && <> · {edge.count} supporting passages</>}
          </p>
        </div>
      )}
    </li>
  );
}
