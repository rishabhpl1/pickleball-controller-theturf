import { test, expect } from "@playwright/test";
import {
  applyAction,
  createMockMatch,
  defaults,
  pointStatus,
  serveSpheres,
  transition,
  restoreSession,
  type Session,
  type TeamId,
} from "../src/lib/mock-match";
import {
  reduceScoring,
  projectMatch,
  validAction,
  type ScoringRecord,
  type ScoringAction,
} from "../src/lib/firebase/scoring";
import { parseMatch, type WireMatch } from "../src/lib/firebase/contract";
const automatic = { ...defaults, mode: "automatic" as const };
const rally = (team: TeamId) => ({ type: "rally" as const, team });
const state = (m: ReturnType<typeof createMockMatch>) => [
  m.teams.a.score,
  m.teams.b.score,
  m.servingTeam,
  m.serverNumber,
];

test("automatic doubles opening exception and full two-server cycles", () => {
  let m = createMockMatch(automatic);
  expect(state(m)).toEqual([0, 0, "a", 2]);
  m = transition(m, rally("a"));
  expect(state(m)).toEqual([1, 0, "a", 2]);
  m = transition(m, rally("b"));
  expect(state(m)).toEqual([1, 0, "b", 1]);
  m = transition(m, rally("b"));
  expect(state(m)).toEqual([1, 1, "b", 1]);
  m = transition(m, rally("a"));
  expect(state(m)).toEqual([1, 1, "b", 2]);
  m = transition(m, rally("b"));
  expect(state(m)).toEqual([1, 2, "b", 2]);
  m = transition(m, rally("a"));
  expect(state(m)).toEqual([1, 2, "a", 1]);
});
for (const opener of ["a", "b"] as const)
  test(`singles side-out, opener ${opener}`, () => {
    let m = createMockMatch({
      ...automatic,
      format: "singles",
      firstServingTeam: opener,
    });
    const other = opener === "a" ? "b" : "a";
    expect(m.serverNumber).toBe(1);
    m = transition(m, rally(other));
    expect(m.teams[other].score).toBe(0);
    expect(m.servingTeam).toBe(other);
    m = transition(m, rally(other));
    expect(m.teams[other].score).toBe(1);
    m = transition(m, rally(opener));
    expect(m.servingTeam).toBe(opener);
    expect(m.serverNumber).toBe(1);
  });
for (const format of ["singles", "doubles"] as const)
  test(`rally scoring ${format} awards every rally and serves with winner`, () => {
    let m = createMockMatch({ ...automatic, format, scoring: "rally" });
    for (const team of ["b", "a", "b", "b"] as const) {
      const previous = m.teams[team].score;
      m = transition(m, rally(team));
      expect(m.teams[team].score).toBe(previous + 1);
      expect(m.servingTeam).toBe(team);
      expect(m.serverNumber).toBe(1);
    }
    expect(state(m)).toEqual([1, 3, "b", 1]);
  });
for (const format of ["singles", "doubles"] as const)
  for (const scoring of ["side-out", "rally"] as const)
    for (const winBy of [1, 2] as const)
      for (const bestOf of [1, 3, 5] as const)
        test(`winner ${format} ${scoring}, margin ${winBy}, best of ${bestOf}`, () => {
          let s: Session = {
            match: createMockMatch({
              ...automatic,
              format,
              scoring,
              winBy,
              bestOf,
              pointsToWin: 2,
            }),
            history: [],
          };
          for (let game = 1; game <= Math.ceil(bestOf / 2); game++) {
            s = applyAction(s, { type: "serve", team: "a", server: 1 });
            s = applyAction(s, { type: "correct", a: 1, b: 1 });
            expect(pointStatus(s.match, "a")).toBe(
              winBy === 1
                ? game === Math.ceil(bestOf / 2)
                  ? "match"
                  : "game"
                : null,
            );
            s = applyAction(s, rally("a"));
            if (winBy === 2) {
              expect(s.match.gameWinner).toBeNull();
              expect(pointStatus(s.match, "a")).toBe(
                game === Math.ceil(bestOf / 2) ? "match" : "game",
              );
              s = applyAction(s, rally("a"));
            }
            expect(s.match.gameWinner).toBe("a");
            expect(s.match.gameNumber).toBe(game);
            expect(s.match.completed).toHaveLength(game);
            expect(transition(s.match, rally("b"))).toBe(s.match);
            expect(pointStatus(s.match, "a")).toBeNull();
            expect(serveSpheres(s.match, "a")).toBe(0);
            if (game < Math.ceil(bestOf / 2)) {
              s = applyAction(s, { type: "next-game" });
              expect(s.match.servingTeam).toBe(game % 2 === 1 ? "b" : "a");
              expect(s.match.serverNumber).toBe(
                format === "doubles" && scoring === "side-out" ? 2 : 1,
              );
            }
          }
          expect(s.match.matchWinner).toBe("a");
          expect(applyAction(s, { type: "next-game" })).toBe(s);
          const beforeUndo = s;
          s = applyAction(s, { type: "undo" });
          expect(s.match.matchWinner).toBeNull();
          expect(s.match.gameWinner).toBeNull();
          expect(s.actions).toHaveLength(beforeUndo.actions!.length + 1);
        });
test("manual mode retained; mode switches and corrections are undoable", () => {
  let s: Session = { match: createMockMatch(), history: [] };
  expect(applyAction(s, rally("a"))).toBe(s);
  s = applyAction(s, { type: "score", team: "b", delta: 1 });
  expect(s.match.teams.b.score).toBe(1);
  s = applyAction(s, { type: "mode", mode: "automatic" });
  s = applyAction(s, rally("b"));
  expect(s.match.servingTeam).toBe("b");
  s = applyAction(s, { type: "undo" });
  expect(s.match.servingTeam).toBe("a");
  s = applyAction(s, { type: "undo" });
  expect(s.match.mode).toBeUndefined();
  expect(s.actions).toHaveLength(5);
  expect(restoreSession(JSON.stringify({ version: 2, session: s }))).toEqual(s);
});
test("completion correction reopens game, replaces winner, and undo restores entire result", () => {
  let s: Session = {
    match: createMockMatch({
      ...automatic,
      pointsToWin: 1,
      winBy: 1,
      bestOf: 1,
    }),
    history: [],
  };
  s = applyAction(s, rally("a"));
  const won = s.match;
  s = applyAction(s, { type: "correct", a: 0, b: 0 });
  expect(s.match.matchWinner).toBeNull();
  expect(s.match.completed).toEqual([]);
  expect(s.match.teams.a.gamesWon).toBe(0);
  s = applyAction(s, { type: "undo" });
  expect(s.match).toEqual(won);
  s = applyAction(s, { type: "correct", a: 0, b: 1 });
  expect(s.match.matchWinner).toBe("b");
  expect(s.match.teams.a.gamesWon).toBe(0);
  expect(s.match.completed).toEqual([{ number: 1, a: 0, b: 1, winner: "b" }]);
});
test("serve indicators are per team and point detection respects serving eligibility", () => {
  let m = createMockMatch(automatic);
  expect([serveSpheres(m, "a"), serveSpheres(m, "b")]).toEqual([2, 0]);
  m = transition(m, rally("b"));
  expect([serveSpheres(m, "a"), serveSpheres(m, "b")]).toEqual([0, 1]);
  m = transition(m, { type: "correct", a: 10, b: 10 });
  expect(pointStatus(m, "b")).toBeNull();
  m = transition(m, { type: "correct", a: 11, b: 10 });
  expect(pointStatus(m, "a")).toBeNull();
  m = transition(m, { type: "serve", team: "a", server: 2 });
  expect(pointStatus(m, "a")).toBe("game");
});
const wire = (): WireMatch => ({
  matchId: "test",
  tournamentName: "Test",
  matchType: "DOUBLES",
  teamA: { name: "A", player1: "A1", player2: "A2", score: 0, gamesWon: 0 },
  teamB: { name: "B", player1: "B1", player2: "B2", score: 0, gamesWon: 0 },
  servingTeam: "A",
  serverNumber: 2,
  currentGame: 1,
  scoreboardVisible: true,
  status: "LIVE",
  revision: 0,
  updatedAt: 1,
});
test("remote atomic reducer retains strict Android schema and complete history through game undo", () => {
  let w = wire();
  let record: ScoringRecord | null = null;
  let id = 0;
  const act = (action: ScoringAction) => {
    record = reduceScoring(w, record, action, {
      id: String(++id),
      uid: "controller",
      at: id,
    });
    w = record.current.wire;
    return record;
  };
  act({
    type: "configure",
    config: { ...automatic, pointsToWin: 1, winBy: 1 },
  });
  act(rally("a"));
  expect(w.teamA.gamesWon).toBe(1);
  const finished = w;
  act({ type: "next-game" });
  expect(w.currentGame).toBe(2);
  expect(w.setScores).toEqual({ 1: { teamA: 1, teamB: 0 } });
  expect(
    parseMatch("test", { ...w, setScores: [null, w.setScores?.[1]] })
      .currentGame,
  ).toBe(2);
  act({ type: "undo" });
  expect({
    ...w,
    revision: finished.revision,
    updatedAt: finished.updatedAt,
  }).toEqual(finished);
  const reopened = act({ type: "undo" });
  expect(w.teamA.score).toBe(0);
  expect(w.teamA.gamesWon).toBe(0);
  expect(reopened.actions).toHaveLength(5);
  expect(w.revision).toBe(5);
  expect(parseMatch("test", w)).toEqual(w);
  expect(Object.keys(w).sort()).toEqual(Object.keys(wire()).sort());
});
test("remote rejects invalid actions, unknown rules, missing past games and Android overflow", () => {
  const w = wire();
  const meta = { id: "1", uid: "u", at: 1 };
  for (const action of [
    { type: "rally", team: "x" },
    { type: "score", team: "a", delta: 2 },
    { type: "correct", a: -1, b: 0 },
    { type: "mode", mode: "bad" },
    { type: "configure", config: null },
    { type: "unknown" },
  ])
    expect(validAction(action as ScoringAction)).toBe(false);
  expect(() => reduceScoring(w, null, rally("a"), meta)).toThrow("Configure");
  expect(() =>
    reduceScoring(
      { ...w, currentGame: 2 },
      null,
      { type: "configure", config: automatic },
      meta,
    ),
  ).toThrow("earlier games");
  const record = reduceScoring(
    w,
    null,
    { type: "configure", config: automatic },
    meta,
  );
  expect(() => reduceScoring(w, record, rally("a"), meta)).toThrow("outside");
  expect(() =>
    reduceScoring(
      { ...w, teamA: { ...w.teamA, score: 99 } },
      null,
      { type: "score", team: "a", delta: 1 },
      meta,
    ),
  ).toThrow("99");
  expect(() =>
    parseMatch(
      "test",
      projectMatch(w, {
        ...createMockMatch(),
        teams: {
          ...createMockMatch().teams,
          a: { ...createMockMatch().teams.a, score: 100 },
        },
      }),
    ),
  ).toThrow();
});
test("fresh remote configuration uses the selected opening server", () => {
  const configured = reduceScoring(
    wire(),
    null,
    { type: "configure", config: { ...defaults, firstServingTeam: "b" } },
    { id: "1", uid: "u", at: 1 },
  );
  expect(configured.current.wire.servingTeam).toBe("B");
  expect(configured.current.wire.serverNumber).toBe(2);
});

test("configuring game one preserves scores and serve and detects an existing winner", () => {
  const w = wire();
  w.teamA.score = 11;
  w.teamB.score = 8;
  w.servingTeam = "B";
  w.serverNumber = 1;
  const configured = reduceScoring(
    w,
    null,
    { type: "configure", config: defaults },
    { id: "1", uid: "u", at: 1 },
  );
  expect(configured.current.wire.teamA.score).toBe(11);
  expect(configured.current.wire.teamB.score).toBe(8);
  expect(configured.current.wire.servingTeam).toBe("B");
  expect(configured.current.wire.serverNumber).toBe(1);
  expect(configured.current.match?.gameWinner).toBe("a");
  expect(configured.current.wire.teamA.gamesWon).toBe(1);
  expect(() =>
    reduceScoring(
      configured.current.wire,
      configured,
      { type: "score", team: "a", delta: 1 },
      { id: "2", uid: "u", at: 2 },
    ),
  ).toThrow("no effect");
  const next = reduceScoring(
    configured.current.wire,
    configured,
    { type: "next-game" },
    { id: "3", uid: "u", at: 3 },
  );
  expect(next.current.wire.currentGame).toBe(2);
  expect(next.current.wire.setScores).toEqual({ 1: { teamA: 11, teamB: 8 } });
  const final = reduceScoring(
    next.current.wire,
    next,
    { type: "correct", a: 13, b: 11 },
    { id: "final", at: 10, uid: "controller" },
  );
  expect(final.current.wire.status).toBe("FINISHED");
  expect(final.current.wire.setScores).toEqual(next.current.wire.setScores);
  expect(next.current.wire.teamA.score).toBe(0);
  expect(next.current.wire.teamB.score).toBe(0);
  expect(next.current.wire.teamA.gamesWon).toBe(1);
});

test("adopted remote game respects win by two and best of one", () => {
  const w = wire();
  w.teamA.score = 11;
  w.teamB.score = 10;
  const configured = reduceScoring(
    w,
    null,
    { type: "configure", config: { ...defaults, bestOf: 1 } },
    { id: "1", uid: "u", at: 1 },
  );
  expect(configured.current.match?.gameWinner).toBeNull();
  const won = reduceScoring(
    configured.current.wire,
    configured,
    { type: "score", team: "a", delta: 1 },
    { id: "2", uid: "u", at: 2 },
  );
  expect(won.current.match?.matchWinner).toBe("a");
  expect(won.current.wire.status).toBe("FINISHED");
  expect(() =>
    reduceScoring(
      won.current.wire,
      won,
      { type: "next-game" },
      { id: "3", uid: "u", at: 3 },
    ),
  ).toThrow("no effect");
});

test("legacy manual actions and overlay undo preserve audit and monotonic revisions", () => {
  const w = wire();
  const r = reduceScoring(
    w,
    null,
    { type: "score", team: "b", delta: 1 },
    { id: "1", uid: "u", at: 1 },
  );
  const over = reduceScoring(
    r.current.wire,
    r,
    { type: "overlay", visible: false },
    { id: "2", uid: "u", at: 2 },
  );
  const undone = reduceScoring(
    over.current.wire,
    over,
    { type: "undo" },
    { id: "3", uid: "u", at: 3 },
  );
  expect(undone.current.wire.scoreboardVisible).toBe(true);
  expect(undone.current.wire.teamB.score).toBe(1);
  expect(undone.current.wire.revision).toBe(3);
  expect(undone.actions).toHaveLength(3);
});
