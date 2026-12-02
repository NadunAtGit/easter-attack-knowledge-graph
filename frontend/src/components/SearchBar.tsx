import { useEffect, useMemo, useRef, useState } from "react";
import Fuse from "fuse.js";
import { Search } from "lucide-react";
import type { GNode } from "../lib/types";
import { kindLabel, nodeColor } from "../lib/style";

export default function SearchBar({ nodes, onPick }: { nodes: GNode[]; onPick: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  const fuse = useMemo(
    () => new Fuse(nodes, {
      keys: [{ name: "name", weight: 3 }, { name: "aliases", weight: 2 }, { name: "positions", weight: 1 }],
      threshold: 0.3,
      ignoreLocation: true,
    }),
    [nodes],
  );
  const results = useMemo(
    () => (query.trim().length < 2 ? [] : fuse.search(query, { limit: 8 }).map((r) => r.item)),
    [fuse, query],
  );

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const pick = (n: GNode) => { onPick(n.id); setQuery(""); setOpen(false); };

  return (
    <div ref={box} className="relative w-full max-w-md">
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
      <input
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); setCursor(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(c + 1, results.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
          if (e.key === "Enter" && results[cursor]) pick(results[cursor]);
          if (e.key === "Escape") setOpen(false);
        }}
        placeholder="Search people, organizations, aliases…"
        className="w-full rounded-lg border border-line bg-panel py-2 pl-9 pr-3 text-sm text-zinc-200 placeholder:text-zinc-500 focus:border-accent/60 focus:outline-none"
      />
      {open && results.length > 0 && (
        <ul className="absolute z-30 mt-1 w-full overflow-hidden rounded-lg border border-line bg-panel shadow-2xl shadow-black/50">
          {results.map((n, i) => {
            const alias = n.aliases.find((a) => a.toLowerCase().includes(query.toLowerCase()));
            return (
              <li key={n.id}>
                <button
                  onMouseEnter={() => setCursor(i)}
                  onClick={() => pick(n)}
                  className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm ${i === cursor ? "bg-white/5" : ""}`}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: nodeColor(n, "role") }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-zinc-100">{n.name}</span>
                    {alias && alias !== n.name && <span className="block truncate text-xs text-zinc-500">also: {alias}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-zinc-500">{kindLabel(n)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
