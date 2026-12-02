import type { ColorMode, GNode, StoryId } from "../lib/types";
import { RELATION_GROUPS, ROLE_COLORS, ROLE_LABELS, STORIES, TYPE_COLORS, kindLabel, nodeColor } from "../lib/style";

interface Props {
  story: StoryId;
  setStory: (s: StoryId) => void;
  colorMode: ColorMode;
  setColorMode: (m: ColorMode) => void;
  groups: Set<string>;
  toggleGroup: (id: string) => void;
  statuses: Set<string>;
  toggleStatus: (s: string) => void;
  counts: { nodes: number; edges: number };
  top: GNode[];
  onSelect: (id: string) => void;
}

export default function Sidebar(p: Props) {
  const current = STORIES.find((s) => s.id === p.story)!;
  return (
    <aside className="flex h-full flex-col gap-6 overflow-y-auto p-5 pt-6">
      <Section title="Story">
        <div className="grid gap-1.5">
          {STORIES.map((s) => (
            <button
              key={s.id}
              onClick={() => p.setStory(s.id)}
              className={`rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                p.story === s.id ? "border-accent/60 bg-accent/10 text-zinc-50" : "border-line text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-zinc-500">{current.blurb}</p>
        <p className="mt-1 text-xs text-zinc-500">
          Showing <span className="text-zinc-300">{p.counts.nodes}</span> entities · <span className="text-zinc-300">{p.counts.edges}</span> relationships
        </p>
      </Section>

      {p.story === "all" && (
        <Section title="Relationship types">
          <div className="grid gap-1">
            {RELATION_GROUPS.map((g) => (
              <Check key={g.id} checked={p.groups.has(g.id)} onChange={() => p.toggleGroup(g.id)} label={g.label} />
            ))}
          </div>
        </Section>
      )}

      <Section title="Evidence status">
        <div className="grid gap-1">
          <Check checked={p.statuses.has("established")} onChange={() => p.toggleStatus("established")} label="Established finding" />
          <Check checked={p.statuses.has("testimony")} onChange={() => p.toggleStatus("testimony")} label="Witness testimony" />
          <Check checked={p.statuses.has("alleged")} onChange={() => p.toggleStatus("alleged")} label="Allegation" />
        </div>
      </Section>

      <Section title="Colour by">
        <div className="flex rounded-lg border border-line p-0.5 text-sm">
          {(["role", "community"] as ColorMode[]).map((m) => (
            <button
              key={m}
              onClick={() => p.setColorMode(m)}
              className={`flex-1 rounded-md py-1 capitalize ${p.colorMode === m ? "bg-white/10 text-zinc-50" : "text-zinc-500 hover:text-zinc-300"}`}
            >
              {m}
            </button>
          ))}
        </div>
        {p.colorMode === "role" ? (
          <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-zinc-400">
            {Object.entries(ROLE_LABELS).filter(([k]) => k !== "Witness").map(([k, label]) => (
              <Legend key={k} color={ROLE_COLORS[k]} label={label} />
            ))}
            {Object.entries(TYPE_COLORS).map(([k, c]) => <Legend key={k} color={c} label={k} />)}
          </ul>
        ) : (
          <p className="mt-2 text-xs leading-relaxed text-zinc-500">
            Colours show communities detected with the Louvain algorithm: groups of entities more connected to each other than to the rest.
          </p>
        )}
      </Section>

      <Section title="Most central (PageRank)">
        <ol className="space-y-1">
          {p.top.map((n, i) => (
            <li key={n.id}>
              <button onClick={() => p.onSelect(n.id)} className="group flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-sm hover:bg-white/5">
                <span className="w-5 text-right text-xs text-zinc-600">{i + 1}</span>
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: nodeColor(n, "role") }} />
                <span className="flex-1 truncate text-zinc-300 group-hover:text-zinc-50">{n.name}</span>
                <span className="text-[11px] text-zinc-600">{kindLabel(n)}</span>
              </button>
            </li>
          ))}
        </ol>
      </Section>
    </aside>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-zinc-500">{title}</h3>
      {children}
    </section>
  );
}

function Check({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-sm text-zinc-300 hover:bg-white/5">
      <input type="checkbox" checked={checked} onChange={onChange} className="h-3.5 w-3.5 accent-[#c8a24a]" />
      {label}
    </label>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
      <span className="truncate">{label}</span>
    </li>
  );
}
