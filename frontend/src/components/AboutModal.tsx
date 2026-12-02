import { X } from "lucide-react";
import type { GraphStats } from "../lib/types";

export default function AboutModal({ stats, onClose }: { stats: GraphStats; onClose: () => void }) {
  const a = stats.audit;
  const precision = a ? Math.round((a.correct / a.n) * 100) : null;
  const lenient = a ? Math.round(((a.correct + a.partly) / a.n) * 100) : null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-panel p-7 shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <h2 className="text-xl font-semibold text-zinc-50">About this graph</h2>
          <button aria-label="Close" onClick={onClose} className="rounded-md p-1 text-zinc-500 hover:bg-white/5 hover:text-zinc-200">
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 space-y-5 text-sm leading-relaxed text-zinc-300">
          <p>
            This knowledge graph was built from the <strong className="text-zinc-100">Final Report of the Presidential Commission of Inquiry</strong> into
            the Easter Sunday attacks of 21 April 2019 in Sri Lanka (Volume 1, 739 pages). It maps the people, organizations,
            incidents, warnings and meetings the report describes, and how they are connected.
          </p>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Fig value={stats.nodes} label="entities" />
            <Fig value={stats.edges} label="relationships" />
            <Fig value={stats.relationTypes} label="relation types" />
            {precision !== null && <Fig value={`${precision}%`} label="audited precision" />}
          </div>

          <Block title="How it was made">
            The report text was cleaned and split into 205 passages. An open-weight language model (<code>gpt-oss-120b</code>) extracted
            entities and relationships into a fixed schema, and had to cite a verbatim quote and page for every relationship. Each quote
            was then checked automatically against the source text, and relationships whose quotes could not be found were discarded.
            Names were merged using the report's own alias tables, fuzzy matching and a manual review, with safeguards that refuse to
            merge different people.
          </Block>

          {a && (
            <Block title="How accurate it is">
              A manual audit of {a.n} randomly sampled relationships found {a.correct} fully correct, {a.partly} partly correct and{" "}
              {a.wrong} wrong: <strong className="text-zinc-100">{precision}% strict precision</strong> ({lenient}% including partly
              correct). Missing relationships (recall) were not measured. Open any relationship in a profile to read the exact quote
              and check it yourself.
            </Block>
          )}

          <Block title="How to read it">
            Each relationship is labelled <em>established</em> (stated by the Commission as a finding), <em>testimony</em> (what a witness
            said) or <em>alleged</em>. The graph shows what the report records. It is <strong className="text-zinc-100">not a court verdict</strong>,
            and a connection does not by itself imply wrongdoing.
          </Block>

          <Block title="Ethics and limitations">
            Victims and children are deliberately excluded, and so are low-profile private individuals: people with no official
            or attacker role who are mentioned only once or twice
            {stats.excludedPrivate ? ` (${stats.excludedPrivate} people left out of this public version)` : ""}. Chapter 13 is absent from the public copy of the report, and the appendices
            were not processed. Titles such as “the IGP” were linked to the office holder at the time of the events; a few later
            references may concern an acting holder. Bare surnames that could mean several people were left unmerged.
          </Block>

          <Block title="Responsible use">
            This is a portfolio project about extracting reliable structure from long documents. Please do not use it to target
            individuals or communities. If you are named here and believe something is wrong, please get in touch through the
            project's GitHub page and it will be reviewed and corrected.
          </Block>

          <p className="text-xs text-zinc-500">
            Centrality and communities: {stats.metricsSource === "neo4j-gds" ? "Neo4j Graph Data Science" : "NetworkX"} (PageRank, Louvain).
            Data exported {stats.exported}.
          </p>
        </div>
      </div>
    </div>
  );
}

function Fig({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="rounded-xl border border-line bg-ink/60 p-3 text-center">
      <div className="text-2xl font-semibold text-accent">{value}</div>
      <div className="text-xs text-zinc-500">{label}</div>
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 font-medium text-zinc-100">{title}</h3>
      <p>{children}</p>
    </section>
  );
}
