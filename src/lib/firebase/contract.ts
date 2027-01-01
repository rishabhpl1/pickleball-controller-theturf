import { type MockMatch, defaults, createMockMatch } from "../mock-match";
export interface WireTeam {
  name: string;
  player1: string;
  player2?: string;
  score: number;
  gamesWon: number;
}
type SetScore = { teamA: number; teamB: number };
export interface WireMatch {
  matchId: string;
  tournamentName: string;
  matchType: "SINGLES" | "DOUBLES";
  teamA: WireTeam;
  teamB: WireTeam;
  servingTeam: "A" | "B";
  serverNumber: 1 | 2;
  currentGame: number;
  setScores?: Record<number, SetScore> | (SetScore | null)[];
  scoreboardVisible: boolean;
  status: "SCHEDULED" | "LIVE" | "FINISHED";
  revision: number;
  updatedAt: number;
}
export function validId(id: string) {
  return /^[A-Za-z0-9_-]{1,80}$/.test(id);
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid Android match object");
  return value as Record<string, unknown>;
}
function keys(o: Record<string, unknown>, allowed: string[]) {
  if (Object.keys(o).some((k) => !allowed.includes(k)))
    throw new Error("Unsupported Android match fields");
}
function text(v: unknown, max: number) {
  if (
    typeof v !== "string" ||
    !v.trim() ||
    v.length > max ||
    /[\u0000-\u001f]/.test(v)
  )
    throw new Error("Invalid match text");
}
function integer(v: unknown, min: number, max: number) {
  if (!Number.isSafeInteger(v) || Number(v) < min || Number(v) > max)
    throw new Error("Invalid match number");
}
export function parseMatch(id: string, raw: unknown): WireMatch {
  const d = object(raw);
  keys(d, [
    "matchId",
    "tournamentName",
    "matchType",
    "teamA",
    "teamB",
    "servingTeam",
    "serverNumber",
    "currentGame",
    "setScores",
    "scoreboardVisible",
    "status",
    "revision",
    "updatedAt",
  ]);
  if (!validId(id) || d.matchId !== id) throw new Error("Invalid match ID");
  text(d.tournamentName, 80);
  if (
    !["SINGLES", "DOUBLES"].includes(String(d.matchType)) ||
    !["SCHEDULED", "LIVE", "FINISHED"].includes(String(d.status)) ||
    !["A", "B"].includes(String(d.servingTeam)) ||
    typeof d.scoreboardVisible !== "boolean"
  )
    throw new Error("Invalid match fields");
  integer(d.serverNumber, 1, 2);
  if (d.matchType === "SINGLES" && d.serverNumber !== 1)
    throw new Error("Singles requires server 1");
  integer(d.currentGame, 1, 19);
  if (d.setScores !== undefined) {
    // Firebase may return one-based numeric keys as a sparse array.
    const scores = d.setScores;
    if (!Array.isArray(scores)) object(scores);
    for (const [key, value] of Object.entries(scores as object)) {
      if (Array.isArray(scores) && value === null) continue;
      if (!/^(?:[1-9]|1[0-8])$/.test(key))
        throw new Error("Invalid set number");
      const score = object(value);
      keys(score, ["teamA", "teamB"]);
      integer(score.teamA, 0, 99);
      integer(score.teamB, 0, 99);
    }
  }
  integer(d.revision, 0, Number.MAX_SAFE_INTEGER);
  integer(d.updatedAt, 1, Number.MAX_SAFE_INTEGER);
  for (const key of ["teamA", "teamB"]) {
    const t = object(d[key]);
    keys(t, ["name", "player1", "player2", "score", "gamesWon"]);
    text(t.name, 40);
    text(t.player1, 60);
    if (d.matchType === "DOUBLES") text(t.player2, 60);
    else if (t.player2 !== undefined && t.player2 !== "")
      throw new Error("Invalid singles player");
    integer(t.score, 0, 99);
    integer(t.gamesWon, 0, 9);
  }
  return d as unknown as WireMatch;
}
export function toLocal(w: WireMatch): MockMatch {
  const m = createMockMatch({
    ...defaults,
    tournament: w.tournamentName,
    format: w.matchType === "SINGLES" ? "singles" : "doubles",
  });
  m.stage = "Remote match · scoring rules unavailable";
  m.gameNumber = w.currentGame;
  m.servingTeam = w.servingTeam === "A" ? "a" : "b";
  m.serverNumber = w.serverNumber;
  for (const [id, t] of [
    ["a", w.teamA],
    ["b", w.teamB],
  ] as const) {
    m.teams[id] = {
      name: t.name,
      players: [t.player1, ...(t.player2 ? [t.player2] : [])],
      score: t.score,
      gamesWon: t.gamesWon,
    };
    m.names[id] = t.name;
    m.players[id] = m.teams[id].players;
  }
  return m;
}
export type RemoteAction =
  | { type: "score"; team: "a" | "b"; delta: 1 | -1 }
  | { type: "next-server" }
  | { type: "serve"; team: "a" | "b"; server: 1 | 2 }
  | { type: "overlay"; visible: boolean }
  | { type: "status"; status: WireMatch["status"] };
export function reduceRemote(w: WireMatch, a: RemoteAction): WireMatch {
  const n = structuredClone(w);
  if (a.type === "score") {
    if (w.status === "FINISHED") throw new Error("Match is finished");
    const t = a.team === "a" ? n.teamA : n.teamB;
    t.score = Math.max(0, t.score + a.delta);
    if (t.score > 99) throw new Error("Android supports scores up to 99");
  }
  if (a.type === "serve") {
    n.servingTeam = a.team === "a" ? "A" : "B";
    n.serverNumber = w.matchType === "SINGLES" ? 1 : a.server;
  }
  if (a.type === "next-server") {
    if (w.matchType === "DOUBLES" && w.serverNumber === 1) n.serverNumber = 2;
    else {
      n.servingTeam = w.servingTeam === "A" ? "B" : "A";
      n.serverNumber = 1;
    }
  }
  if (a.type === "overlay") n.scoreboardVisible = a.visible;
  if (a.type === "status") n.status = a.status;
  return n;
}
