import { test, expect } from "@playwright/test";
import {
  applyAction,
  createMockMatch,
  defaults,
  restoreSession,
  transition,
  type Session,
} from "../src/lib/mock-match";
test("opening doubles serve, transitions and corrections never change scores", () => {
  let m = createMockMatch();
  expect([m.teams.a.score, m.teams.b.score, m.serverNumber]).toEqual([0, 0, 2]);
  m = transition(m, { type: "next-server" });
  expect([m.servingTeam, m.serverNumber]).toEqual(["b", 1]);
  m = transition(m, { type: "next-server" });
  expect([m.servingTeam, m.serverNumber]).toEqual(["b", 2]);
  m = transition(m, { type: "next-server" });
  expect([m.servingTeam, m.serverNumber]).toEqual(["a", 1]);
  m = transition(m, { type: "serve", team: "b", server: 2 });
  expect([
    m.servingTeam,
    m.serverNumber,
    m.teams.a.score,
    m.teams.b.score,
  ]).toEqual(["b", 2, 0, 0]);
});
test("singles and rally switch directly", () => {
  for (const c of [
    { ...defaults, format: "singles" as const },
    { ...defaults, scoring: "rally" as const },
  ]) {
    const m = transition(createMockMatch(c), { type: "next-server" });
    expect([m.servingTeam, m.serverNumber]).toEqual(["b", 1]);
  }
});
test("zero protection and win by two at deuce", () => {
  let m = createMockMatch({ ...defaults, pointsToWin: 2 });
  expect(transition(m, { type: "score", team: "a", delta: -1 })).toBe(m);
  for (const team of ["a", "b", "a", "b", "a"] as const)
    m = transition(m, { type: "score", team, delta: 1 });
  expect(m.gameWinner).toBeNull();
  m = transition(m, { type: "score", team: "a", delta: 1 });
  expect(m.gameWinner).toBe("a");
  expect(m.completed[0]).toEqual({ number: 1, a: 4, b: 2, winner: "a" });
  expect(transition(m, { type: "score", team: "b", delta: 1 })).toBe(m);
});
test("games alternate opener; explicit next game; match stops; undo restores all transitions", () => {
  let s: Session = {
    match: createMockMatch({
      ...defaults,
      pointsToWin: 1,
      winBy: 1,
      firstServingTeam: "b",
    }),
    history: [],
  };
  s = applyAction(s, { type: "score", team: "a", delta: 1 });
  expect(s.match.gameNumber).toBe(1);
  expect(s.match.teams.a.gamesWon).toBe(1);
  const completed = s.match;
  s = applyAction(s, { type: "next-game" });
  expect([
    s.match.gameNumber,
    s.match.servingTeam,
    s.match.serverNumber,
    s.match.teams.a.score,
  ]).toEqual([2, "a", 2, 0]);
  s = applyAction(s, { type: "undo" });
  expect(s.match).toEqual(completed);
  s = applyAction(s, { type: "undo" });
  expect(s.match.completed).toEqual([]);
  expect(s.match.teams.a.gamesWon).toBe(0);
  for (let i = 0; i < 2; i++) {
    s = applyAction(s, { type: "score", team: "a", delta: 1 });
    if (i === 0) s = applyAction(s, { type: "next-game" });
  }
  expect(s.match.matchWinner).toBe("a");
  expect(applyAction(s, { type: "next-game" })).toBe(s);
  s = applyAction(s, { type: "undo" });
  expect(s.match.matchWinner).toBeNull();
  expect(s.match.completed).toHaveLength(1);
});
test("best of one and five, score and serve undo, save roundtrip and malformed data", () => {
  for (const bestOf of [1, 5] as const) {
    let s: Session = {
      match: createMockMatch({ ...defaults, bestOf, pointsToWin: 1, winBy: 1 }),
      history: [],
    };
    s = applyAction(s, { type: "next-server" });
    s = applyAction(s, { type: "undo" });
    expect(s.match.servingTeam).toBe("a");
    for (let i = 0; i < Math.ceil(bestOf / 2); i++) {
      s = applyAction(s, { type: "score", team: "b", delta: 1 });
      if (!s.match.matchWinner) s = applyAction(s, { type: "next-game" });
    }
    expect(s.match.matchWinner).toBe("b");
    expect(restoreSession(JSON.stringify({ version: 2, session: s }))).toEqual(
      s,
    );
  }
  expect(() => restoreSession("{")).toThrow();
  expect(() => restoreSession('{"version":2,"session":{}}')).toThrow();
  expect(() => createMockMatch({ ...defaults, pointsToWin: 0 })).toThrow();
});
