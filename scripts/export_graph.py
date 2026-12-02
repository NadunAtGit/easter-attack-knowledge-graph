"""Export the knowledge graph to frontend/public/data/graph.json.

Usage (from the project root, venv active):
    python scripts/export_graph.py              # public version (privacy filter on)
    python scripts/export_graph.py --keep-all   # include every person

Reads data/processed/nodes.csv + edges.csv and takes the GDS metrics
(pagerank, betweenness, degree, community) from Neo4j. If Neo4j is not
running, the metrics are computed locally with networkx instead.
"""
import argparse
import json
import math
import os
from datetime import date
from pathlib import Path

import pandas as pd
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
PROC = ROOT / "data" / "processed"
OUT = ROOT / "frontend" / "public" / "data" / "graph.json"
AUDIT = ROOT / "data" / "gold" / "edge_audit.csv"

# Privacy filter for the public site: leave out low-profile private individuals,
# i.e. people with no official/attacker role, mentioned this many times or fewer,
# who are not in the report's own alias table (gazetteer).
PRIVATE_ROLES = {"Other", "Witness", None}
PRIVATE_MAX_MENTIONS = 2


def split(v, sep="|"):
    return [x.strip() for x in str(v).split(sep) if x.strip()] if isinstance(v, str) else []


def clean(v):
    """NaN -> None, numpy -> python."""
    if v is None:
        return None
    if isinstance(v, float) and math.isnan(v):
        return None
    if hasattr(v, "item"):
        return v.item()
    return v


def metrics_from_neo4j():
    from neo4j import GraphDatabase

    load_dotenv(ROOT / ".env", override=True)
    driver = GraphDatabase.driver(os.environ["NEO4J_URI"],
                                  auth=(os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"]))
    driver.verify_connectivity()
    records, _, _ = driver.execute_query("""
        MATCH (n:Entity)
        RETURN n.id AS id, n.pagerank AS pagerank, n.betweenness AS betweenness,
               n.degree AS degree, n.community AS community""")
    driver.close()
    m = pd.DataFrame([r.data() for r in records])
    if m.empty or m.pagerank.isna().all():
        raise RuntimeError("Neo4j has no GDS metrics yet: run Cell 8 of notebook 04 first")
    return m.set_index("id"), "neo4j-gds"


def metrics_from_networkx(nodes, edges):
    import networkx as nx

    g = nx.Graph()
    g.add_nodes_from(nodes.id)
    g.add_edges_from(zip(edges.src, edges.tgt))
    pr = nx.pagerank(g)
    scale = len(g) * 0.15                      # roughly the same scale as GDS PageRank
    comms = nx.community.louvain_communities(g, seed=42)
    comm_of = {n: i for i, c in enumerate(sorted(comms, key=len, reverse=True)) for n in c}
    m = pd.DataFrame({
        "id": list(g.nodes),
        "pagerank": [pr[n] * scale for n in g.nodes],
        "betweenness": [v for v in nx.betweenness_centrality(g, normalized=False).values()],
        "degree": [d for _, d in g.degree()],
        "community": [comm_of[n] for n in g.nodes],
    })
    return m.set_index("id"), "networkx"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--keep-all", action="store_true", help="do not apply the privacy filter")
    args = ap.parse_args()

    nodes = pd.read_csv(PROC / "nodes.csv")
    edges = pd.read_csv(PROC / "edges.csv")

    # The inquiry itself is linked to everyone it investigated: a fake hub, so leave it out.
    META = {"O_coi"}
    nodes = nodes[~nodes.id.isin(META)]
    edges = edges[~edges.src.isin(META) & ~edges.tgt.isin(META)]

    excluded_private = 0
    if not args.keep_all:
        role = nodes.main_role.where(nodes.main_role.notna(), None)
        private = (nodes.label.eq("Person") & role.isin(PRIVATE_ROLES)
                   & nodes.mentions.le(PRIVATE_MAX_MENTIONS) & ~nodes.in_gazetteer.astype(bool))
        drop = set(nodes.id[private])
        excluded_private = len(drop)
        nodes = nodes[~nodes.id.isin(drop)]
        edges = edges[~edges.src.isin(drop) & ~edges.tgt.isin(drop)]
        print(f"Privacy filter: left out {excluded_private} low-profile private individuals "
              f"(use --keep-all to include them)")

    try:
        metrics, source = metrics_from_neo4j()
    except Exception as e:                      # noqa: BLE001
        print(f"Neo4j metrics unavailable ({type(e).__name__}: {e}); computing with networkx")
        metrics, source = metrics_from_networkx(nodes, edges)

    # re-number communities by size so 0 = largest (stable colours in the UI)
    comm_sizes = metrics.community.value_counts()
    rank = {c: i for i, c in enumerate(comm_sizes.index)}
    metrics["community"] = metrics.community.map(rank)

    out_nodes = []
    for r in nodes.itertuples():
        m = metrics.loc[r.id] if r.id in metrics.index else None
        out_nodes.append({
            "id": r.id,
            "type": r.label,
            "name": r.name,
            "role": clean(r.main_role) or None,
            "aliases": [a for a in split(r.aliases) if a != r.name],
            "positions": split(r.positions),
            "description": clean(r.description),
            "mentions": int(r.mentions),
            "firstPage": clean(r.first_page) and int(r.first_page),
            "pagerank": round(float(m.pagerank), 4) if m is not None and pd.notna(m.pagerank) else 0,
            "betweenness": round(float(m.betweenness), 2) if m is not None and pd.notna(m.betweenness) else 0,
            "degree": int(m.degree) if m is not None and pd.notna(m.degree) else 0,
            "community": int(m.community) if m is not None and pd.notna(m.community) else -1,
        })

    out_edges = []
    for r in edges.itertuples():
        out_edges.append({
            "source": r.src,
            "target": r.tgt,
            "type": r.type,
            "status": r.status,
            "count": int(r.evidence_count),
            "pages": [int(float(p)) for p in split(str(r.pages))] if pd.notna(r.pages) else [],
            "detail": clean(r.detail),
            "dates": split(r.dates),
            "quotes": split(r.quotes, " || ") or ([r.quote] if isinstance(r.quote, str) else []),
            "recovered": bool(r.recovered),
        })

    stats = {"nodes": len(out_nodes), "edges": len(out_edges),
             "relationTypes": int(edges.type.nunique()),
             "communities": int(metrics.community.nunique()),
             "metricsSource": source, "exported": date.today().isoformat(),
             "excludedPrivate": excluded_private}
    if AUDIT.exists():
        a = pd.read_csv(AUDIT, dtype=str).fillna("")
        c = a.correct.str.strip().str.lower().str[:1]
        done = c.isin(["y", "n", "p"])
        if done.any():
            stats["audit"] = {"n": int(done.sum()), "correct": int((c == "y").sum()),
                              "partly": int((c == "p").sum()), "wrong": int((c == "n").sum())}

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"stats": stats, "nodes": out_nodes, "edges": out_edges},
                              ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)}  ({OUT.stat().st_size / 1e6:.2f} MB)")
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
