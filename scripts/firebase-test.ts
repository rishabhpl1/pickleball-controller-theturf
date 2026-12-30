import assert from "node:assert/strict";
import { account, admin, access, callable } from "./emulator-utils";
const editor = await account(),
  stranger = await account();
await admin("matches/security", {
  matchId: "security",
  tournamentName: "Security",
  status: "LIVE",
});
await admin("matchAccess/security", { editors: { [editor.uid]: true } });
for (const token of [undefined, stranger.token]) {
  for (const path of [
    "matches",
    "matches/security",
    "matchAccess",
    "pairing",
    "scoring/security",
    "overlays/security",
  ])
    assert.equal((await access(path, token)).status, 401, path);
}
for (const token of [undefined, stranger.token, editor.token]) {
  for (const path of [
    "matches/security",
    "matchAccess/security",
    "scoring/security",
    "overlays/security",
  ])
    assert.equal(
      (await access(path, token, { forged: true })).status,
      401,
      path,
    );
}
assert.equal((await access("matches/security", editor.token)).status, 200);
assert.equal(
  (await callable(undefined, {}, "activeSessions")).error.status,
  "UNAUTHENTICATED",
);
assert.equal(
  (await callable("forged-token", {}, "activeSessions")).error.status,
  "UNAUTHENTICATED",
);
assert.deepEqual(
  (await callable(stranger.token, {}, "activeSessions")).result,
  [],
);
assert.equal(
  (await callable(editor.token, {}, "activeSessions")).result[0].id,
  "security",
);
await admin("matchAccess/security", null);
assert.equal((await access("matches/security", editor.token)).status, 401);
console.log(
  "PASS: default deny, authenticated session discovery, direct-write denial, forged tokens and revoked access",
);
