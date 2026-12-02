export type NodeType = "Person" | "Organization" | "Location" | "Incident" | "Communication" | "Meeting";
export type Status = "established" | "testimony" | "alleged";

export interface GNode {
  id: string;
  type: NodeType;
  name: string;
  role: string | null;
  aliases: string[];
  positions: string[];
  description: string | null;
  mentions: number;
  firstPage: number | null;
  pagerank: number;
  betweenness: number;
  degree: number;
  community: number;
}

export interface GEdge {
  source: string;
  target: string;
  type: string;
  status: Status;
  count: number;
  pages: number[];
  detail: string | null;
  dates: string[];
  quotes: string[];
  recovered: boolean;
}

export interface GraphStats {
  nodes: number;
  edges: number;
  relationTypes: number;
  communities: number;
  metricsSource: string;
  exported: string;
  excludedPrivate?: number;
  audit?: { n: number; correct: number; partly: number; wrong: number };
}

export interface GraphData {
  stats: GraphStats;
  nodes: GNode[];
  edges: GEdge[];
}

export type ColorMode = "role" | "community";
export type StoryId = "all" | "warnings" | "attackers";
