import { validOverlay, type OverlayState } from "./overlay";
export type TeamId = "a" | "b";
export interface Configuration {
  tournament: string;
  stage: string;
  format: "singles" | "doubles";
  names: Record<TeamId, string>;
  players: Record<TeamId, string[]>;
  pointsToWin: number;
  winBy: 1 | 2;
  bestOf: 1 | 3 | 5;
  scoring: "side-out" | "rally";
  firstServingTeam: TeamId;
  mode?: "manual" | "automatic";
}
export interface MockMatch extends Configuration {
  teams: Record<
    TeamId,
    { name: string; players: string[]; score: number; gamesWon: number }
  >;
  servingTeam: TeamId;
  serverNumber: 1 | 2;
  gameNumber: number;
  completed: { number: number; a: number; b: number; winner: TeamId }[];
  gameWinner: TeamId | null;
  matchWinner: TeamId | null;
}
export const defaults: Configuration = {
  tournament: "Pickleball Match",
  stage: "Court 1",
  format: "doubles",
  names: { a: "Team A", b: "Team B" },
  players: { a: ["Player A1", "Player A2"], b: ["Player B1", "Player B2"] },
  pointsToWin: 11,
  winBy: 2,
  bestOf: 3,
  scoring: "side-out",
  firstServingTeam: "a",
};
export function validateConfig(c: Configuration): boolean {
  return (
    !!c &&
    (c.mode === undefined || ["manual", "automatic"].includes(c.mode)) &&
    ["singles", "doubles"].includes(c.format) &&
    ["side-out", "rally"].includes(c.scoring) &&
    ["a", "b"].includes(c.firstServingTeam) &&
    [1, 2].includes(c.winBy) &&
    [1, 3, 5].includes(c.bestOf) &&
    Number.isSafeInteger(c.pointsToWin) &&
    c.pointsToWin > 0 &&
    c.pointsToWin <= 999 &&
    [c.tournament, c.stage, c.names?.a, c.names?.b].every(
      (v) => typeof v === "string" && v.trim().length > 0 && v.length <= 80,
    ) &&
    (["a", "b"] as const).every(
      (id) =>
        Array.isArray(c.players?.[id]) &&
        c.players[id].slice(0, c.format === "singles" ? 1 : 2).length ===
          (c.format === "singles" ? 1 : 2) &&
        c.players[id]
          .slice(0, c.format === "singles" ? 1 : 2)
          .every((v) => typeof v === "string" && !!v.trim() && v.length <= 60),
    )
  );
}
export function createMockMatch(config: Configuration = defaults): MockMatch {
  if (!validateConfig(config)) throw new Error("Invalid match configuration");
  const c = structuredClone(config);
  return {
    ...c,
    teams: {
      a: {
        name: c.names.a,
        players: c.players.a.slice(0, c.format === "singles" ? 1 : 2),
        score: 0,
        gamesWon: 0,
      },
      b: {
        name: c.names.b,
        players: c.players.b.slice(0, c.format === "singles" ? 1 : 2),
        score: 0,
        gamesWon: 0,
      },
    },
    servingTeam: c.firstServingTeam,
    serverNumber: c.format === "doubles" && c.scoring === "side-out" ? 2 : 1,
    gameNumber: 1,
    completed: [],
    gameWinner: null,
    matchWinner: null,
  };
}
export type Action =
  | { type: "score"; team: TeamId; delta: 1 | -1 }
  | { type: "next-server" }
  | { type: "serve"; team: TeamId; server: 1 | 2 }
  | { type: "next-game" }
  | { type: "rally"; team: TeamId }
  | { type: "mode"; mode: "manual" | "automatic" }
  | { type: "correct"; a: number; b: number };
export function transition(match: MockMatch, action: Action): MockMatch {
  if (action.type === "correct") {
    if (![action.a, action.b].every((n) => Number.isSafeInteger(n) && n >= 0))
      throw new Error("Invalid correction");
    if (match.teams.a.score === action.a && match.teams.b.score === action.b)
      return match;
    const m = structuredClone(match);
    if (m.gameWinner) {
      m.teams[m.gameWinner].gamesWon--;
      m.completed.pop();
      m.gameWinner = null;
      m.matchWinner = null;
    }
    m.teams.a.score = action.a;
    m.teams.b.score = action.b;
    return detectWinner(m);
  }
  if (action.type === "mode")
    return (match.mode ?? "manual") === action.mode
      ? match
      : { ...match, mode: action.mode };
  if (action.type === "rally") {
    if (match.mode !== "automatic" || match.gameWinner) return match;
    if (match.scoring === "side-out")
      return transition(
        match,
        action.team === match.servingTeam
          ? { type: "score", team: action.team, delta: 1 }
          : { type: "next-server" },
      );
    const next = transition(match, {
      type: "score",
      team: action.team,
      delta: 1,
    });
    return { ...next, servingTeam: action.team, serverNumber: 1 };
  }
  if (action.type === "next-game") {
    if (!match.gameWinner || match.matchWinner) return match;
    const m = structuredClone(match);
    m.gameNumber++;
    m.gameWinner = null;
    m.servingTeam =
      m.gameNumber % 2 === 1
        ? m.firstServingTeam
        : opposite(m.firstServingTeam);
    m.serverNumber = m.format === "doubles" && m.scoring === "side-out" ? 2 : 1;
    m.teams.a.score = 0;
    m.teams.b.score = 0;
    return m;
  }
  if (match.gameWinner) return match;
  const m = structuredClone(match);
  if (action.type === "serve") {
    m.servingTeam = action.team;
    m.serverNumber =
      m.format === "doubles" && m.scoring === "side-out" ? action.server : 1;
  }
  if (action.type === "next-server") {
    if (
      m.format === "doubles" &&
      m.scoring === "side-out" &&
      m.serverNumber === 1
    )
      m.serverNumber = 2;
    else {
      m.servingTeam = opposite(m.servingTeam);
      m.serverNumber = 1;
    }
  }
  if (action.type === "score") {
    const score = Math.max(0, m.teams[action.team].score + action.delta);
    if (score === m.teams[action.team].score) return match;
    m.teams[action.team].score = score;
    return detectWinner(m);
  }
  return m;
}
function detectWinner(m: MockMatch): MockMatch {
  for (const id of ["a", "b"] as const)
    if (
      m.teams[id].score >= m.pointsToWin &&
      m.teams[id].score - m.teams[opposite(id)].score >= m.winBy
    ) {
      m.gameWinner = id;
      m.teams[id].gamesWon++;
      m.completed.push({
        number: m.gameNumber,
        a: m.teams.a.score,
        b: m.teams.b.score,
        winner: id,
      });
      if (m.teams[id].gamesWon >= Math.ceil(m.bestOf / 2)) m.matchWinner = id;
    }
  return m;
}
export function pointStatus(
  m: MockMatch,
  team: TeamId,
): "game" | "match" | null {
  if (m.gameWinner || (m.scoring === "side-out" && m.servingTeam !== team))
    return null;
  if (
    m.teams[team].score + 1 < m.pointsToWin ||
    m.teams[team].score + 1 - m.teams[opposite(team)].score < m.winBy
  )
    return null;
  return m.teams[team].gamesWon + 1 >= Math.ceil(m.bestOf / 2)
    ? "match"
    : "game";
}
export function serveSpheres(m: MockMatch, team: TeamId): number {
  return m.gameWinner || m.servingTeam !== team
    ? 0
    : m.format === "singles"
      ? 1
      : m.serverNumber;
}
export function opposite(id: TeamId): TeamId {
  return id === "a" ? "b" : "a";
}
export interface Session {
  overlay?: OverlayState;
  match: MockMatch;
  history: MockMatch[];
  actions?: {
    action: Action | { type: "undo" };
    before: MockMatch;
    after: MockMatch;
  }[];
}
export function applyAction(
  s: Session,
  action: Action | { type: "undo" },
): Session {
  const match =
    action.type === "undo"
      ? (s.history.at(-1) ?? s.match)
      : transition(s.match, action);
  return match === s.match
    ? s
    : {
        ...s,
        match,
        history:
          action.type === "undo"
            ? s.history.slice(0, -1)
            : [...s.history, s.match],
        actions: [
          ...(s.actions ?? []),
          { action, before: s.match, after: match },
        ],
      };
}
export function restoreSession(raw: string): Session {
  const value: unknown = JSON.parse(raw);
  if (
    !value ||
    typeof value !== "object" ||
    !("version" in value) ||
    value.version !== 2 ||
    !("session" in value)
  )
    throw new Error("Invalid save");
  const session = value.session as Session;
  if (!session || !Array.isArray(session.history))
    throw new Error("Invalid save");
  if (session.overlay !== undefined && !validOverlay(session.overlay))
    throw new Error("Invalid saved overlay");
  for (const m of [session.match, ...session.history]) {
    if (
      !validateConfig(m) ||
      !m.teams ||
      !["a", "b"].includes(m.servingTeam) ||
      ![1, 2].includes(m.serverNumber) ||
      !Number.isSafeInteger(m.gameNumber) ||
      m.gameNumber < 1 ||
      !Array.isArray(m.completed) ||
      ![null, "a", "b"].includes(m.gameWinner) ||
      ![null, "a", "b"].includes(m.matchWinner)
    )
      throw new Error("Invalid save");
    for (const id of ["a", "b"] as const)
      if (
        !m.teams[id] ||
        typeof m.teams[id].name !== "string" ||
        !Array.isArray(m.teams[id].players) ||
        !m.teams[id].players.every((p) => typeof p === "string") ||
        !Number.isSafeInteger(m.teams[id].score) ||
        m.teams[id].score < 0 ||
        !Number.isSafeInteger(m.teams[id].gamesWon) ||
        m.teams[id].gamesWon < 0
      )
        throw new Error("Invalid save");
    for (const g of m.completed)
      if (
        !g ||
        !["a", "b"].includes(g.winner) ||
        ![g.number, g.a, g.b].every(Number.isSafeInteger) ||
        g.number < 1 ||
        g.a < 0 ||
        g.b < 0
      )
        throw new Error("Invalid save");
  }
  return session;
}
