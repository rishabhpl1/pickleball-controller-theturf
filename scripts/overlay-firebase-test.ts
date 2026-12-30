import assert from "node:assert/strict";
import { account, admin, access, callable } from "./emulator-utils";
import { defaults } from "../src/lib/mock-match";
import { defaultIndicator } from "../src/lib/overlay";
import type { ScoringAction } from "../src/lib/firebase/scoring";
import { initializeApp, deleteApp } from "firebase/app";
import { getAuth, connectAuthEmulator, signInAnonymously } from "firebase/auth";
import {
  getDatabase,
  connectDatabaseEmulator,
  goOffline,
  goOnline,
} from "firebase/database";
import {
  MatchService,
  type RemoteView,
} from "../src/lib/firebase/match-service";
const editor = await account(),
  stranger = await account();
const matchId = "phase6";
await admin(`matches/${matchId}`, {
  matchId,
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
  updatedAt: Date.now(),
});
await admin(`scoring/${matchId}`, null);
await admin(`overlays/${matchId}`, null);
await admin(`matchAccess/${matchId}`, { editors: { [editor.uid]: true } });
// A second SDK client exercises the same realtime subscription as the browser.
const app = initializeApp(
  {
    projectId: "pickleball-live-75796",
    apiKey: "fake",
    databaseURL: "https://pickleball-live-75796-default-rtdb.firebaseio.com",
  },
  "overlay-test",
);
const auth = getAuth(app);
connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
const viewer = await signInAnonymously(auth);
await admin(`matchAccess/${matchId}/editors/${viewer.user.uid}`, true);
const database = getDatabase(app);
connectDatabaseEmulator(database, "127.0.0.1", 9000);
let view: RemoteView = { state: "disconnected", match: null, message: "" };
const service = new MatchService(database, auth, matchId, (v) => {
  view = v;
});
async function until(check: () => boolean) {
  const deadline = Date.now() + 10000;
  while (!check()) {
    if (Date.now() > deadline)
      throw new Error("Timed out: " + JSON.stringify(view));
    await new Promise((r) => setTimeout(r, 25));
  }
}
await until(() => view.state === "connected");
let revision = 0,
  sequence = 0;
const send = (
  action: ScoringAction,
  id = String(++sequence),
  rev = revision,
  token = editor.token,
) => callable(token, { matchId, revision: rev, id, action }, "scoring");
async function act(action: ScoringAction) {
  const result = await send(action);
  assert.equal(result.error, undefined, JSON.stringify(result));
  revision = result.result.revision;
  return result;
}
async function overlay() {
  const response = await access(`overlays/${matchId}`, editor.token);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.revision, revision);
  return result;
}
await act({
  type: "configure",
  config: { ...defaults, bestOf: 1, pointsToWin: 1, winBy: 1 },
});
const action = {
  type: "indicator",
  settings: { ...defaultIndicator, style: "ring", glow: true },
} as const;
const before = revision;
let result = await send(action, "retry", before);
assert.equal(result.error, undefined);
revision = result.result.revision;
result = await send(action, "retry", before);
assert.equal(result.result.revision, revision);
assert.deepEqual(
  (await overlay()).overlaySettings.serveIndicator,
  action.settings,
);
await until(
  () =>
    view.scoring?.current.overlay?.overlaySettings.serveIndicator.style ===
    "ring",
);
goOffline(database);
await until(() => view.state === "disconnected");
await assert.rejects(
  service.dispatch({ type: "timeout", seconds: 60 }),
  /unavailable/,
);
await act({ type: "previous-games", visible: false });
goOnline(database);
await until(
  () => view.state === "connected" && view.match?.revision === revision,
);
assert.equal(
  view.scoring?.current.overlay?.overlaySettings.showPreviousGames,
  false,
);
assert.equal((await access(`overlays/${matchId}`, stranger.token)).status, 401);
assert.equal(
  (await access(`overlays/${matchId}`, editor.token, { forged: true })).status,
  401,
);
assert.equal(
  (await send(action, "unauthorized", revision, stranger.token)).error.status,
  "PERMISSION_DENIED",
);
const race = await Promise.all([
  send({ type: "swap-display", swapped: true }),
  send({ type: "previous-games", visible: true }),
]);
assert.equal(race.filter((r) => r.result).length, 1);
revision = race.find((r) => r.result).result.revision;
await act({ type: "timeout", seconds: 60 });
assert.ok((await overlay()).timeoutEndsAt > Date.now());
await act({
  type: "names",
  names: { a: "Renamed A", b: "Renamed B" },
  players: defaults.players,
});
await act({ type: "score", team: "a", delta: 1 });
let state = await overlay();
assert.equal(state.winner, "a");
assert.equal(state.completed.length, 1);
assert.ok(state.endedAt >= state.startedAt);
await until(
  () => view.state === "connected" && view.match?.status === "FINISHED",
);
await act({ type: "indicator", settings: defaultIndicator }); // Finished sessions remain editable.
await act({ type: "rematch" });
state = await overlay();
assert.equal(state.timeoutEndsAt, 0);
assert.equal(state.endedAt, 0);
assert.equal(state.winner ?? null, null);
const wire = await (await access(`matches/${matchId}`, editor.token)).json();
assert.equal(wire.teamA.name, "Renamed A");
assert.equal(wire.teamA.score, 0);
assert.equal(wire.status, "LIVE");
await admin(`matchAccess/${matchId}/editors/${editor.uid}`, null);
assert.equal((await send(action)).error.status, "PERMISSION_DENIED");
await admin(`matchAccess/${matchId}/editors/${viewer.user.uid}`, null);
await until(() => view.state === "error");
service.close();
goOffline(database);
await deleteApp(app);
console.log(
  "PASS: Phase 6 Firebase atomic overlay sync, realtime second client, reconnect, authorization, duplicate/stale requests, timeout, names, result and rematch",
);

// Firebase SDK refresh timers can keep the standalone emulator runner alive.
process.exit(0);
