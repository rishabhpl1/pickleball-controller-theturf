import { parseMatch } from "./generated/firebase/contract.js";
import { reduceScoring, validAction } from "./generated/firebase/scoring.js";
import { initializeApp } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";
import { onCall, HttpsError } from "firebase-functions/v2/https";
initializeApp({
  databaseURL:
    process.env.FIREBASE_DATABASE_URL ||
    "https://pickleball-live-75796-default-rtdb.asia-southeast1.firebasedatabase.app",
});
const fail = (code, message) => {
  throw new HttpsError(code, message);
};
export const activeSessions = onCall(
  { region: "asia-southeast1", maxInstances: 10 },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) fail("unauthenticated", "Sign in first.");
    const db = getDatabase();
    const access = (await db.ref("matchAccess").get()).val() || {};
    const ids = Object.keys(access).filter(
      (id) => access[id]?.editors?.[uid] === true,
    );
    const sessions = await Promise.all(
      ids.map(async (id) => {
        const match = (await db.ref("matches/" + id).get()).val();
        return match && ["LIVE", "FINISHED"].includes(match.status)
          ? { id, name: match.tournamentName || id }
          : null;
      }),
    );
    return sessions.filter(Boolean);
  },
);
export const scoring = onCall(
  { region: "asia-southeast1", maxInstances: 10 },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) fail("unauthenticated", "Sign in first.");
    const { matchId, revision, id, action } = request.data ?? {};
    if (
      typeof matchId !== "string" ||
      !/^[A-Za-z0-9_-]{1,80}$/.test(matchId) ||
      !Number.isSafeInteger(revision) ||
      revision < 0 ||
      typeof id !== "string" ||
      !/^[A-Za-z0-9_-]{1,80}$/.test(id) ||
      !validAction(action)
    )
      fail("invalid-argument", "Invalid scoring request.");
    let error;
    const result = await getDatabase()
      .ref()
      .transaction((root) => {
        error = undefined;
        if (root === null) {
          error = ["permission-denied", "Match is unavailable."];
          return root;
        }
        const permitted = root?.matchAccess?.[matchId]?.editors?.[uid] === true;
        if (!permitted) {
          error = ["permission-denied", "Controller access ended."];
          return;
        }
        try {
          const wire = parseMatch(matchId, root.matches?.[matchId]);
          const record = root.scoring?.[matchId]?.data
            ? JSON.parse(root.scoring[matchId].data)
            : null;
          const prior = record?.actions.find((entry) => entry.id === id);
          if (prior) {
            if (
              prior.uid !== uid ||
              JSON.stringify(prior.action) !== JSON.stringify(action)
            )
              throw new Error("Action ID already used");
            return root;
          }
          if (wire.revision !== revision)
            throw new Error("State changed. Review the current score.");
          const next = reduceScoring(wire, record, action, {
            id,
            uid,
            at: Date.now(),
          });
          root.matches[matchId] = next.current.wire;
          root.scoring ??= {};
          root.scoring[matchId] = {
            revision: next.revision,
            data: JSON.stringify(next),
          };
          root.overlays ??= {};
          root.overlays[matchId] = {
            ...next.current.overlay,
            revision: next.revision,
            completed: next.current.match?.completed ?? [],
            winner: next.current.match?.matchWinner ?? null,
          };
          return root;
        } catch (e) {
          error = ["failed-precondition", e.message];
          return;
        }
      });
    if (error) fail(...error);
    if (!result.committed) fail("aborted", "No change committed.");
    return {
      revision: result.snapshot.child(`matches/${matchId}/revision`).val(),
    };
  },
);
