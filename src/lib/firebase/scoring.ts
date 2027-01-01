import {
  applyAction,
  createMockMatch,
  validateConfig,
  type Action,
  type Configuration,
  type MockMatch,
} from "../mock-match";
import {
  createOverlay,
  updateOverlay,
  validIndicator,
  validNames,
  renameMatch,
  type OverlayAction,
  type OverlayState,
} from "../overlay";
import {
  parseMatch,
  reduceRemote,
  type WireMatch,
  type RemoteAction,
} from "./contract";

export type ScoringAction =
  | OverlayAction
  | Action
  | RemoteAction
  | { type: "undo" }
  | { type: "configure"; config: Configuration };
export interface ScoringSnapshot {
  wire: WireMatch;
  match: MockMatch | null;
  overlay?: OverlayState;
}
export interface ScoringRecord {
  revision: number;
  current: ScoringSnapshot;
  history: ScoringSnapshot[];
  actions: {
    id: string;
    uid: string;
    at: number;
    action: ScoringAction;
    before: ScoringSnapshot;
    after: ScoringSnapshot;
  }[];
}
export function projectMatch(w: WireMatch, m: MockMatch): WireMatch {
  const team = (id: "a" | "b") => ({
    name: m.teams[id].name,
    player1: m.teams[id].players[0],
    ...(m.format === "doubles" ? { player2: m.teams[id].players[1] } : {}),
    score: m.teams[id].score,
    gamesWon: m.teams[id].gamesWon,
  });
  const wire = { ...w };
  delete wire.setScores;
  const previous = m.completed.filter((game) => game.number < m.gameNumber);
  if (previous.length)
    wire.setScores = Object.fromEntries(
      previous.map(({ number, a, b }) => [number, { teamA: a, teamB: b }]),
    );
  return {
    ...wire,
    tournamentName: m.tournament,
    matchType: m.format === "singles" ? "SINGLES" : "DOUBLES",
    teamA: team("a"),
    teamB: team("b"),
    servingTeam: m.servingTeam === "a" ? "A" : "B",
    serverNumber: m.serverNumber,
    currentGame: m.gameNumber,
    status: m.matchWinner ? "FINISHED" : "LIVE",
  };
}
export function validAction(a: ScoringAction): boolean {
  if (!a || typeof a !== "object") return false;
  switch (a.type) {
    case "indicator":
      return validIndicator(a.settings);
    case "swap-display":
      return typeof a.swapped === "boolean";
    case "previous-games":
      return typeof a.visible === "boolean";
    case "timeout":
      return Number.isInteger(a.seconds) && a.seconds >= 0 && a.seconds <= 600;
    case "names":
      return validNames(a.names, a.players);
    case "rematch":
      return true;
    case "new-match":
      return (
        validateConfig(a.config) &&
        a.config.pointsToWin <= 99 &&
        validNames(a.config.names, a.config.players)
      );
    case "score":
      return ["a", "b"].includes(a.team) && [1, -1].includes(a.delta);
    case "rally":
      return ["a", "b"].includes(a.team);
    case "serve":
      return ["a", "b"].includes(a.team) && [1, 2].includes(a.server);
    case "mode":
      return ["manual", "automatic"].includes(a.mode);
    case "correct":
      return [a.a, a.b].every(
        (n) => Number.isSafeInteger(n) && n >= 0 && n <= 99,
      );
    case "configure":
      return (
        validateConfig(a.config) &&
        a.config.pointsToWin <= 99 &&
        (!a.config.mode || ["manual", "automatic"].includes(a.config.mode))
      );
    case "overlay":
      return typeof a.visible === "boolean";
    case "status":
      return ["SCHEDULED", "LIVE", "FINISHED"].includes(a.status);
    case "next-server":
    case "next-game":
    case "undo":
      return true;
    default:
      return false;
  }
}
// Pure transaction reducer, shared by the browser tests and trusted callable.
export function reduceScoring(
  w: WireMatch,
  record: ScoringRecord | null,
  action: ScoringAction,
  meta: { id: string; uid: string; at: number },
): ScoringRecord {
  if (!validAction(action)) throw new Error("Invalid scoring action");
  if (record && record.revision !== w.revision)
    throw new Error(
      "Match changed outside scoring. Reconcile the match before continuing.",
    );
  const before = record?.current ?? { wire: w, match: null };
  let after: ScoringSnapshot;
  let history = record?.history ?? [];
  const overlay = before.overlay ?? {
    ...createOverlay(),
    visible: w.scoreboardVisible,
  };
  const presentation = [
    "indicator",
    "swap-display",
    "previous-games",
    "timeout",
    "names",
    "overlay",
  ].includes(action.type);
  if (action.type === "undo") {
    if (!history.length) throw new Error("Nothing to undo");
    after = structuredClone(history.at(-1)!);
    history = history.slice(0, -1);
    // Undo scoring without reverting the current broadcast styling or edited names.
    after.overlay = {
      ...overlay,
      visible: after.wire.scoreboardVisible,
      endedAt:
        after.wire.status === "FINISHED"
          ? after.overlay?.endedAt || overlay.endedAt
          : 0,
    };
    for (const key of ["teamA", "teamB"] as const) {
      after.wire[key] = {
        ...after.wire[key],
        name: w[key].name,
        player1: w[key].player1,
        ...(w[key].player2 ? { player2: w[key].player2 } : {}),
      };
    }
    if (after.match && before.match)
      after.match = renameMatch(after.match, {
        type: "names",
        names: before.match.names,
        players: before.match.players,
      });
  } else {
    if (presentation) {
      after = {
        wire: structuredClone(w),
        match: before.match,
        overlay: updateOverlay(
          overlay,
          action as OverlayAction | { type: "overlay"; visible: boolean },
          meta.at,
        ),
      };
      if (action.type === "overlay")
        after.wire.scoreboardVisible = action.visible;
      if (action.type === "names") {
        for (const [id, key] of [
          ["a", "teamA"],
          ["b", "teamB"],
        ] as const) {
          if (action.players[id].length !== (w.matchType === "SINGLES" ? 1 : 2))
            throw new Error("Supply all players for this format");
          after.wire[key] = {
            ...w[key],
            name: action.names[id],
            player1: action.players[id][0],
            ...(w.matchType === "DOUBLES"
              ? { player2: action.players[id][1] }
              : {}),
          };
        }
        if (before.match) after.match = renameMatch(before.match, action);
      }
    } else if (action.type === "new-match" || action.type === "rematch") {
      const config = action.type === "new-match" ? action.config : before.match;
      if (!config) throw new Error("Configure scoring rules before a rematch");
      const match = createMockMatch(config);
      after = {
        wire: projectMatch(w, match),
        match,
        overlay: updateOverlay(overlay, action, meta.at),
      };
      history = [];
    } else if (action.type === "configure") {
      if (record?.current.match) throw new Error("Rules already configured");
      // Adopt game one without resetting its score or inventing past games.
      if (
        w.currentGame !== 1 ||
        w.teamA.gamesWon ||
        w.teamB.gamesWon ||
        w.status === "FINISHED"
      )
        throw new Error(
          "Start a new match to configure rules when earlier games are missing or the match is finished.",
        );
      if (
        (w.teamA.score || w.teamB.score) &&
        action.config.format !==
          (w.matchType === "SINGLES" ? "singles" : "doubles")
      )
        throw new Error(
          "Keep the current format when configuring a game in progress.",
        );
      const match = applyAction(
        { match: createMockMatch(action.config), history: [] },
        { type: "correct", a: w.teamA.score, b: w.teamB.score },
      ).match;
      if (w.teamA.score || w.teamB.score) {
        match.servingTeam = w.servingTeam === "A" ? "a" : "b";
        match.serverNumber =
          match.format === "doubles" && match.scoring === "side-out"
            ? w.serverNumber
            : 1;
      }
      after = { wire: projectMatch(w, match), match };
    } else if (action.type === "status") {
      after = { wire: reduceRemote(w, action), match: before.match };
    } else if (before.match) {
      if (
        w.status === "FINISHED" &&
        !before.match.matchWinner &&
        action.type !== "correct"
      )
        throw new Error("Match is finished");
      const next = applyAction(
        { match: before.match, history: [] },
        action as Action,
      );
      if (next.match === before.match) throw new Error("Action has no effect");
      after = { wire: projectMatch(w, next.match), match: next.match };
    } else {
      if (!["score", "serve", "next-server"].includes(action.type))
        throw new Error("Configure scoring rules first");
      after = { wire: reduceRemote(w, action as RemoteAction), match: null };
    }
    if (JSON.stringify(after) === JSON.stringify(before))
      throw new Error("Action has no effect");
    if (
      (!presentation || action.type === "overlay") &&
      action.type !== "new-match" &&
      action.type !== "rematch"
    )
      history = [...history, before];
  }
  after.overlay ??= structuredClone(overlay);
  if (
    !after.overlay.startedAt &&
    after.wire.status === "LIVE" &&
    (action.type === "configure" ||
      (!w.teamA.score &&
        !w.teamB.score &&
        !w.teamA.gamesWon &&
        !w.teamB.gamesWon &&
        w.currentGame === 1))
  )
    after.overlay.startedAt = meta.at;
  if (after.wire.status === "FINISHED" && !after.overlay.endedAt)
    after.overlay.endedAt = meta.at;
  if (after.wire.status !== "FINISHED") after.overlay.endedAt = 0;
  after.wire = { ...after.wire, revision: w.revision + 1, updatedAt: meta.at };
  parseMatch(w.matchId, after.wire);
  return {
    revision: after.wire.revision,
    current: after,
    history,
    actions: [...(record?.actions ?? []), { ...meta, action, before, after }],
  };
}
