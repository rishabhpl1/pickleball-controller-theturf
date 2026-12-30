import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { account, admin, access, callable } from "./emulator-utils";
import { defaults } from "../src/lib/mock-match";
import type { ScoringRecord, ScoringAction } from "../src/lib/firebase/scoring";
const controller = await account(),
  stranger = await account();
const fixture = JSON.parse(
  await readFile(
    new URL("../firebase/android-example.json", import.meta.url),
    "utf8",
  ),
).matches["match-101"];
const matchId = "phase5";
Object.assign(fixture, {
  matchId,
  currentGame: 1,
  status: "LIVE",
  revision: 0,
  updatedAt: Date.now(),
});
Object.assign(fixture.teamA, { score: 0, gamesWon: 0 });
Object.assign(fixture.teamB, { score: 0, gamesWon: 0 });
await admin(`matches/${matchId}`, fixture);
await admin(`matchAccess/${matchId}`, { editors: { [controller.uid]: true } });
let revision = 0,
  sequence = 0;
const send = (
  token: string | undefined,
  action: ScoringAction,
  id = String(++sequence),
  rev = revision,
) => callable(token, { matchId, revision: rev, id, action }, "scoring");
async function action(a: ScoringAction) {
  const r = await send(controller.token, a);
  assert.equal(r.error, undefined, JSON.stringify(r));
  revision = r.result.revision;
  return r;
}
async function record(): Promise<ScoringRecord> {
  const r = await (await access(`scoring/${matchId}`, controller.token)).json();
  assert.equal(r.revision, revision);
  return JSON.parse(r.data);
}
async function verify() {
  const r = await record();
  const wire = await (
    await access(`matches/${matchId}`, controller.token)
  ).json();
  assert.deepEqual(wire, r.current.wire);
  return r;
}
assert.equal(
  (await send(undefined, { type: "next-server" })).error.status,
  "UNAUTHENTICATED",
);
assert.equal(
  (await send(stranger.token, { type: "next-server" })).error.status,
  "PERMISSION_DENIED",
);
await action({
  type: "configure",
  config: { ...defaults, mode: "automatic", pointsToWin: 1, winBy: 1 },
});
assert.equal((await access(`scoring/${matchId}`, stranger.token)).status, 401);
assert.equal(
  (
    await access(`scoring/${matchId}`, controller.token, {
      revision: 99,
      data: "forged",
    })
  ).status,
  401,
);
assert.equal(
  (
    await access(`matches/${matchId}`, controller.token, {
      ...fixture,
      revision: 2,
      updatedAt: Date.now(),
    })
  ).status,
  401,
);
// Duplicate IDs are acknowledged once even at the old revision.
const rally = { type: "rally", team: "a" } as const;
const prior = revision;
const first = await send(controller.token, rally, "duplicate", prior);
assert.equal(first.error, undefined);
revision = first.result.revision;
const again = await send(controller.token, rally, "duplicate", prior);
assert.equal(again.error, undefined);
assert.equal(again.result.revision, revision);
assert.equal((await verify()).actions.length, 2);
assert.equal(
  (
    await send(
      controller.token,
      { type: "rally", team: "b" },
      "duplicate",
      prior,
    )
  ).error.status,
  "FAILED_PRECONDITION",
);
assert.equal(
  (await send(controller.token, { type: "next-game" }, "stale", prior)).error
    .status,
  "FAILED_PRECONDITION",
);
let r = await verify();
assert.equal(r.current.match!.gameWinner, "a");
assert.equal(r.current.wire.currentGame, 1);
await action({ type: "next-game" });
r = await verify();
assert.equal(r.current.wire.currentGame, 2);
assert.equal(r.current.match!.serverNumber, 2);
await action({ type: "undo" });
r = await verify();
assert.equal(r.current.wire.currentGame, 1);
assert.equal(r.current.match!.gameWinner, "a");
await action({ type: "undo" });
r = await verify();
assert.equal(r.current.match!.gameWinner, null);
assert.equal(r.current.wire.teamA.score, 0);
// Two requests against the same revision cannot both score.
const race = await Promise.all([
  send(controller.token, { type: "rally", team: "b" }, "race1"),
  send(controller.token, { type: "rally", team: "b" }, "race2"),
]);
assert.equal(race.filter((v) => v.result).length, 1);
revision = race.find((v) => v.result).result.revision;
r = await verify();
assert.equal(r.current.wire.servingTeam, "B");
assert.equal(r.current.wire.serverNumber, 1);
assert.equal(r.current.wire.teamB.score, 0);
await action({ type: "serve", team: "a", server: 1 });
await action(rally);
await action({ type: "next-game" });
await action({ type: "serve", team: "a", server: 1 });
await action(rally);
r = await verify();
assert.equal(r.current.match!.matchWinner, "a");
assert.equal(r.current.wire.status, "FINISHED");
await action({ type: "correct", a: 0, b: 0 });
r = await verify();
assert.equal(r.current.match!.matchWinner, null);
assert.equal(r.current.wire.status, "LIVE");
await action({ type: "undo" });
r = await verify();
assert.equal(r.current.wire.status, "FINISHED");
assert.equal(r.current.match!.completed.length, 2);
const length = r.actions.length;
await admin(`matchAccess/${matchId}/editors/${controller.uid}`, null);
assert.equal(
  (await send(controller.token, { type: "undo" })).error.status,
  "PERMISSION_DENIED",
);
await admin(`matchAccess/${matchId}/editors/${controller.uid}`, true);
assert.equal((await verify()).actions.length, length);
console.log(
  "PASS: Phase 5 atomic wire/history, authorization, direct-write denial, idempotency, concurrent rallies, stale revision, next-game confirmation, game/match undo, correction, revoked lease",
);
