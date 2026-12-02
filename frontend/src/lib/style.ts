import type { GNode, StoryId } from "./types";

/** Colour per person role, and per entity type for non-people. */
export const ROLE_COLORS: Record<string, string> = {
  Attacker: "#e5484d",
  Extremist: "#f76b15",
  Facilitator: "#ffb224",
  IntelligenceOfficer: "#3e8bff",
  PoliceOfficer: "#38bdf8",
  MilitaryOfficer: "#46a758",
  Politician: "#a875f0",
  PublicOfficial: "#d46bd8",
  ReligiousLeader: "#12a594",
  Witness: "#9ca3af",
  Other: "#71717a",
};

export const TYPE_COLORS: Record<string, string> = {
  Organization: "#c8a24a",
  Location: "#64748b",
  Incident: "#f43f5e",
  Communication: "#7dd3fc",
  Meeting: "#a3a3ff",
};

export const ROLE_LABELS: Record<string, string> = {
  Attacker: "Attacker",
  Extremist: "Extremist",
  Facilitator: "Facilitator",
  IntelligenceOfficer: "Intelligence officer",
  PoliceOfficer: "Police officer",
  MilitaryOfficer: "Military officer",
  Politician: "Politician",
  PublicOfficial: "Public official",
  ReligiousLeader: "Religious leader",
  Witness: "Witness",
  Other: "Other person",
};

const COMMUNITY_PALETTE = [
  "#3e8bff", "#f76b15", "#46a758", "#a875f0", "#e5484d", "#12a594",
  "#ffb224", "#d46bd8", "#38bdf8", "#c8a24a", "#f43f5e", "#84cc16",
];

export function nodeColor(n: GNode, mode: "role" | "community"): string {
  if (mode === "community") {
    return n.community >= 0 && n.community < COMMUNITY_PALETTE.length
      ? COMMUNITY_PALETTE[n.community]
      : "#3f3f46";
  }
  if (n.type === "Person") return ROLE_COLORS[n.role ?? "Other"] ?? ROLE_COLORS.Other;
  return TYPE_COLORS[n.type] ?? "#71717a";
}

export function kindLabel(n: GNode): string {
  return n.type === "Person" ? ROLE_LABELS[n.role ?? "Other"] ?? "Person" : n.type;
}

/** Relation types grouped for the filter panel. */
export const RELATION_GROUPS: { id: string; label: string; types: string[] }[] = [
  { id: "info", label: "Information flow", types: ["INFORMED", "SENT", "RECEIVED", "FORWARDED_TO", "INSTRUCTED"] },
  { id: "response", label: "Official response", types: ["ACTED_ON", "FAILED_TO_ACT_ON", "INVESTIGATED", "ARRESTED", "ATTENDED"] },
  { id: "attack", label: "Attack & training", types: ["PLANNED", "CARRIED_OUT", "PARTICIPATED_IN", "TRAINED_AT", "FUNDED", "SUPPLIED"] },
  { id: "org", label: "Membership & roles", types: ["MEMBER_OF", "LEADER_OF", "FOUNDED", "HELD_POSITION"] },
  { id: "people", label: "Personal ties", types: ["FAMILY_OF", "ASSOCIATE_OF", "INFLUENCED_BY", "CONTACTED"] },
  { id: "place", label: "Places", types: ["OCCURRED_AT", "RESIDED_AT", "LOCATED_AT", "VISITED"] },
];

export const relationLabel = (t: string) => t.toLowerCase().replace(/_/g, " ");

const OFFICIAL_ROLES = new Set(["IntelligenceOfficer", "PoliceOfficer", "MilitaryOfficer", "Politician", "PublicOfficial"]);
const ATTACKER_ROLES = new Set(["Attacker", "Extremist", "Facilitator"]);

export interface Story {
  id: StoryId;
  label: string;
  blurb: string;
  edgeTypes: Set<string> | null;           // null = all types
  anchor: (n: GNode) => boolean;           // an edge is shown if at least one end is an anchor
}

export const STORIES: Story[] = [
  {
    id: "all",
    label: "Full network",
    blurb: "Every entity and relationship extracted from the report.",
    edgeTypes: null,
    anchor: () => true,
  },
  {
    id: "warnings",
    label: "Warning flow",
    blurb: "How information, reports and instructions moved between officials, and what was done with them.",
    edgeTypes: new Set(["INFORMED", "SENT", "RECEIVED", "FORWARDED_TO", "INSTRUCTED", "ACTED_ON", "FAILED_TO_ACT_ON", "ATTENDED"]),
    anchor: (n) => (n.type === "Person" && OFFICIAL_ROLES.has(n.role ?? "")) || n.type === "Communication" || n.type === "Meeting",
  },
  {
    id: "attackers",
    label: "Attacker network",
    blurb: "The attackers and extremists: their families, organizations, training camps and attacks.",
    edgeTypes: new Set(["FAMILY_OF", "ASSOCIATE_OF", "MEMBER_OF", "LEADER_OF", "FOUNDED", "PLANNED", "CARRIED_OUT",
      "PARTICIPATED_IN", "TRAINED_AT", "FUNDED", "SUPPLIED", "INFLUENCED_BY", "CONTACTED", "INSTRUCTED"]),
    anchor: (n) => n.type === "Person" && ATTACKER_ROLES.has(n.role ?? ""),
  },
];

export const STATUS_STYLES: Record<string, string> = {
  established: "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30",
  testimony: "bg-sky-500/10 text-sky-300 ring-sky-500/30",
  alleged: "bg-amber-500/10 text-amber-300 ring-amber-500/30",
};
