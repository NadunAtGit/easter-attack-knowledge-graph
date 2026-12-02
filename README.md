# Easter Sunday Attack Knowledge Graph

An LLM-powered pipeline that turns the 739-page **Presidential Commission of Inquiry (PCoI) report on the 21 April 2019 Easter Sunday attacks** (Sri Lanka) into a **Neo4j knowledge graph** of the people, organizations, incidents, warnings and meetings it describes — with **every relationship traceable to a verbatim quote and page number** in the report.

The graph supports two analyses:

1. **The attacker network** — who planned, trained, funded and carried out the attacks, and how they were connected.
2. **The intelligence warning flow** — how prior warnings moved between intelligence officers, police, the Defence Secretary and political leaders, as recorded by the Commission.

| | |
|---|---|
| Source | PCoI Final Report, Volume 1 (739 pages, 31 chapters analysed) |
| Graph | **690 nodes · 911 relationships · 27 relationship types** |
| Extraction | `gpt-oss-120b` via DeepInfra · 205 chunks · **total cost $0.07** |
| Precision (manual audit) | **90% strict (95% CI 81–96%) · 98% lenient** |
| Source verification | Every edge carries quote + page; **1.3%** of extracted relations failed verification and were excluded |

---

## Pipeline

```mermaid
flowchart LR
    A[PDF report<br/>739 pages] --> B[01 Ingest<br/>remove watermark,<br/>rebuild paragraphs,<br/>chunk by chapter]
    B --> C[02 LLM extraction<br/>schema-constrained JSON,<br/>quote + page per relation]
    C --> D[Source verification<br/>fuzzy-match every quote<br/>against the chunk text]
    D --> E[03 Entity resolution<br/>gazetteer, fuzzy matching,<br/>human review + safety guard]
    E --> F[04 Neo4j<br/>batched load,<br/>Cypher analysis, GDS]
    F --> G[Evaluation<br/>63-edge manual audit]
```

### 1 · Ingest & clean — `notebooks/01_ingest_and_clean.ipynb`
- Text extracted with **PyMuPDF**; the diagonal *"President Secretary's Copy"* watermark (rotated, 60 pt) is removed by filtering non-horizontal spans, which otherwise injects fragments like `py`, `Co`, `Se` into the text.
- Lines are classified by font size into body text, footnotes, chapter headings and page numbers; paragraphs are rebuilt from vertical line spacing and hyphenation is repaired.
- 472 body pages → **205 chunks** (~700 words, never crossing a chapter), each paragraph tagged `[pNNN]` so the LLM can cite pages.
- A **gazetteer** is built from the report's own front matter: the alias table of 20 key individuals (short name, full name, *kunya*) and 43 organization/rank abbreviations.

### 2 · LLM extraction — `notebooks/02_llm_extraction.ipynb`
- Model: **`openai/gpt-oss-120b`** (open-weight) through DeepInfra's OpenAI-compatible API, JSON mode, low reasoning effort, 16 parallel workers, resumable per-chunk cache and a hard budget guard.
- Output is validated with **Pydantic** against a fixed ontology (6 entity types, 11 person roles, 28 relation types). Invalid items are set aside individually instead of failing the whole chunk; common model wording (`MARRIED`, `REPORTED_TO`, `SEARCHED`…) is mapped to ontology types.
- Each relation must carry an `evidence_quote`, `page` and `status` (`established` finding / witness `testimony` / `alleged`).
- **Source verification:** every quote is fuzzy-matched against its chunk (page tags stripped, `…` gaps scored piecewise). A recovery pass also re-links name variants with type-aware rules.

| Stage | Relations |
|---|---|
| Extracted by the LLM | 1,206 |
| Kept after verification + recovery | **1,071** |
| Rejected: quote not found in the source text | 16 (only 6 below 80% similarity) |
| Rejected: subject/object not a valid entity (e.g. "political parties") | 117 |
| Rejected: self-relation | 2 |

Tokens: 477k in / 323k out · cost **$0.067** for the whole report.

### 3 · Entity resolution — `notebooks/03_entity_resolution.ipynb`
**1,968 entity mentions → 690 entities.**
- Strips ranks and honorifics into a `title` field (`SSP`, `PC 76735`, `Dr.`, `Director SIS` …) and unifies Mohamed/Mohomad/Muhammad spellings for matching.
- Matches mentions to the gazetteer (e.g. `Mohammadu Cassim Mohammadu Jaharan` → **Zaharan**), auto-merges near-identical spellings, and proposes uncertain merges for **human review** (222 suggestions reviewed in `configs/merge_review.csv`).
- Title-only mentions (`IGP`, `Director SIS`, `Secretary Defence`) are linked to an office holder only when the report itself associates that person with the title, and only after review.
- A **merge safety guard** (union-find with identity checks) refuses any merge that would join two gazetteer individuals or two people with different given names — even if approved by mistake. This prevented real errors found during development, e.g. merging the brothers *Zaharan* and *Shaini*, the bomber *Azad* with politician *Azath Salley*, or different officers sharing a surname. Refusals are logged to `configs/merge_refused.csv`.
- Parallel relations are collapsed into one edge per `(subject, type, object)` that keeps **all evidence**: `evidence_count`, every page, up to three quotes and the strongest status.

### 4 · Neo4j & analysis — `notebooks/04_load_neo4j.ipynb`
- Batched `UNWIND … MERGE` load with a uniqueness constraint, name indexes and a full-text index over names and aliases.
- Every node has a type label (`:Person`, `:Organization`, `:Incident`, `:Communication`, `:Meeting`, `:Location`) and people also get a role label (`:Attacker`, `:IntelligenceOfficer`, `:Politician`…).
- **Graph Data Science:** degree, PageRank, betweenness and Louvain communities written back to the nodes.

---

## Data model

```mermaid
flowchart LR
    P((Person)) -- MEMBER_OF / LEADER_OF / FOUNDED --> O((Organization))
    P -- FAMILY_OF / ASSOCIATE_OF / CONTACTED --> P
    P -- PLANNED / CARRIED_OUT / PARTICIPATED_IN --> I((Incident))
    P -- TRAINED_AT / RESIDED_AT / VISITED --> L((Location))
    P -- INFORMED / INSTRUCTED / FORWARDED_TO --> P
    P -- SENT / RECEIVED / ACTED_ON / FAILED_TO_ACT_ON --> C((Communication))
    P -- ATTENDED --> M((Meeting))
    I -- OCCURRED_AT --> L
```

**Relationship properties** — available on every edge:

| Property | Meaning |
|---|---|
| `quote`, `quotes` | Verbatim evidence from the report (up to 3) |
| `pages` | PDF pages where the relation is stated |
| `status` | `established` (871 edges) · `testimony` (18) · `alleged` (22) |
| `evidence_count` | Number of independent passages supporting the edge |
| `recovered` | `true` if restored by the verification/recovery pass |

---

## Results

### Most central people (PageRank)

| Person | Role | PageRank | Degree |
|---|---|---|---|
| Zaharan | Extremist | 32.7 | 180 |
| Nilantha Jayawardena | Intelligence officer | 10.3 | 51 |
| Sadeeq | Extremist | 8.1 | 38 |
| Maithripala Sirisena | Politician | 7.3 | 36 |
| Jameel | Extremist | 5.6 | 27 |
| Milhan | Extremist | 4.9 | 29 |
| Naufer | Extremist | 4.5 | 28 |
| Rilwan | Extremist | 4.4 | 25 |
| Azath Salley | Public official | 4.1 | 20 |
| Pujith Jayasundera | Police officer | 4.1 | 22 |

Louvain finds **218 communities (modularity 0.65)**; the largest include a police and intelligence-officer group and a cluster linking Jameel with Sara and Omarkatha.

### Warning flow
The strongest information links between officials in the graph, as recorded in the report:

| From | Relation | To | Supporting passages |
|---|---|---|---|
| Nilantha Jayawardena (Director, SIS) | INFORMED | Hemasiri Fernando (Secretary of Defence) | 12 |
| Nilantha Jayawardena | INFORMED | Pujith Jayasundera (IGP) | 5 |
| Nilantha Jayawardena | INFORMED | Maithripala Sirisena (President) | 4 |
| Hemasiri Fernando | INSTRUCTED | Nilantha Jayawardena | 3 |
| Nilantha Jayawardena | SENT | Pujith Jayasundera | 3 |

These describe what the Commission recorded about the flow of information; the graph does not make its own findings of responsibility.

<!-- Screenshots: add images to docs/images/ and uncomment
![Warning flow](docs/images/warning_flow.png)
![Attacker network](docs/images/attacker_network.png)
-->

---

## Evaluation

**Precision — manual audit.** 63 edges were sampled at random (stratified by relation type, fixed seed `42`) and judged against their quote and source paragraph (`data/gold/edge_audit.csv`).

| Judgement | Edges |
|---|---|
| Correct | 57 |
| Partly correct (right entities, imprecise type or direction) | 5 |
| Wrong | 1 |
| **Strict precision** | **90% (95% Wilson CI 81–96%)** |
| **Lenient precision** | **98%** |

`INFORMED` — the relation behind the warning-flow analysis — was correct in 11 of 11 sampled edges. Per-type figures for other relations rest on 1–6 samples each and are not reported as reliable.

**Source verification.** 1.3% of all LLM-extracted relations had a quote that could not be found in the source text; only 0.5% scored below 80% similarity (i.e. likely invented). These were excluded automatically.

**Recall** was not measured with a full gold standard (that requires exhaustive hand-labelling of sample chunks). A known-facts spot check is the planned next step.

---

## Ethics

- The graph reflects **the Commission's report**, not a court verdict. Each edge stores whether the report states it as an established finding, witness testimony or an allegation, and links to the exact passage.
- **Victims and children are excluded**, by an extraction rule and an explicit exclusion step after entity resolution.
- People who appear only in passing, and authors of cited sources, are not extracted.
- **The public web demo leaves out low-profile private individuals:** people with no official, attacker or extremist role who are mentioned only once or twice and are not in the report's own alias table (87 people). The analysis notebooks keep the full graph.
- Title-to-person links (e.g. "the IGP") were made only where the report associates the person with the post, and were reviewed by hand.
- The report PDF itself is not redistributed in this repository.

---

## Responsible use

This is a portfolio project about extracting reliable, verifiable structure from long documents with LLMs. It is not an investigation, and it adds no information beyond the public Commission report.

- Please don't use it to target, harass or stereotype individuals or communities. The attacks were carried out by a small group; the graph is not a statement about any religious or ethnic community.
- Every relationship links to its quote and page in the report. Read the evidence before drawing conclusions from a connection.
- **Corrections:** if you are named here and believe something is inaccurate or should not be shown, please open an issue on this repository and it will be reviewed promptly.

---

## Limitations

- **Chapter 13 is absent** from the public copy of the report used here.
- Appendices (Sinhala-font gazettes and scanned pages, PDF pages 493–739) were not processed.
- Title mentions are mapped to a single office holder; a few post-attack references (e.g. to an *acting* IGP) may be attributed to the incumbent.
- Bare surnames that could refer to several people (e.g. "Fernando", "Perera") were deliberately left unmerged, so a few mentions remain as separate nodes.
- Recall is not quantified (see Evaluation).
- Known extraction error kept for transparency: `Nilantha Jayawardena –INFORMED→ Zaharan` (p197–198) — the text describes information *about* Zaharan.

---

## Run it yourself

**Requirements:** Python 3.11+, [Neo4j Desktop](https://neo4j.com/download/) (Neo4j 5 with the **APOC** and **Graph Data Science** plugins), and an OpenAI-compatible API key (DeepInfra or Groq).

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env      # then fill in the values below
```

`.env`
```dotenv
LLM_BASE_URL=https://api.deepinfra.com/v1/openai
LLM_API_KEY=...
LLM_MODEL=openai/gpt-oss-120b
BUDGET_USD=0.40

NEO4J_URI=neo4j://127.0.0.1:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=...
```

1. Download the report PDF and save it as `data/raw/commission_report.pdf`.
2. Run the notebooks in order:

| Notebook | Output | Cost |
|---|---|---|
| `01_ingest_and_clean` | `data/interim/chunks.jsonl`, `configs/gazetteer.json` | free |
| `02_llm_extraction` | `data/processed/relations_v2.csv`, `entity_mentions_v2.csv` | ≈ $0.07 |
| `03_entity_resolution` | `configs/merge_review.csv` → review → `nodes.csv`, `edges.csv` | free |
| `04_load_neo4j` | Graph in Neo4j + analysis + GDS metrics | free |

Every notebook is re-runnable: extraction results are cached per chunk, and review decisions are kept between runs.

### Web app

```powershell
python scripts\export_graph.py          # writes frontend/public/data/graph.json (privacy filter on)
python scripts\export_graph.py --keep-all   # include every person (local use only)
cd frontend
npm install
npm run dev                             # http://localhost:5173
npm run build; npx wrangler deploy      # publish to Cloudflare
```

### Example Cypher

```cypher
// Warning flow between officials
MATCH p = (a:Person)-[:INFORMED|FORWARDED_TO|SENT|INSTRUCTED|FAILED_TO_ACT_ON]->(b)
WHERE a.main_role IN ['IntelligenceOfficer','PoliceOfficer','PublicOfficial','Politician','MilitaryOfficer']
RETURN p

// Evidence behind any edge
MATCH (a:Person {name:'Nilantha Jayawardena'})-[r:INFORMED]->(b:Person {name:'Hemasiri Fernando'})
RETURN r.evidence_count, r.pages, r.quotes
```

---

## Project structure

```
easter-attack-kg/
├── notebooks/            # the pipeline, run in order (01 → 04)
├── configs/
│   ├── gazetteer.json        # aliases + abbreviations from the report's front matter
│   ├── merge_review.csv      # human review of merge suggestions
│   └── merge_refused.csv     # merges blocked by the safety guard
├── data/
│   ├── raw/                  # report PDF (not committed)
│   ├── interim/              # cleaned pages, chunks, per-chunk LLM output (not committed)
│   ├── processed/            # nodes.csv, edges.csv, relation tables (not committed)
│   └── gold/                 # edge_audit.csv — manual precision audit
├── scripts/
│   └── export_graph.py       # Neo4j/CSV → frontend/public/data/graph.json
├── frontend/             # React + TypeScript + Tailwind + Sigma.js web app
├── src/easter_kg/        # package skeleton for refactoring the notebooks into modules
└── requirements.txt
```

## Tech stack
Python · PyMuPDF · Pydantic · OpenAI SDK (DeepInfra / Groq) · `gpt-oss-120b` · RapidFuzz · pandas · Neo4j 5 · Cypher · APOC · Graph Data Science · React · TypeScript · Tailwind CSS · Sigma.js · Cloudflare Workers

## Source
Presidential Commission of Inquiry to Investigate and Inquire into the Easter Sunday Attacks — Final Report, Volume 1 (31 January 2021).
