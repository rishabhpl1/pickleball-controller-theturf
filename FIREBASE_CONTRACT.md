# Firebase contract - Phases 3 and 4

See [Phase 4 pairing and required Android changes](PHASE4_PAIRING.md) for authentication, backend setup and migration.

## Scope and Android source of truth

Inspected `/home/rishabh/pickleball/pickleballscoreboard`:

- `app/src/main/java/com/picklestream/data/repository/RemoteMatchData.kt`: strict `RemoteMatchParser`.
- `app/src/main/java/com/picklestream/data/repository/FirebaseConnection.kt`: authenticated listeners at `matches/{id}` and `.info/connected`, email/password sign-in.
- `app/src/main/java/com/picklestream/data/model/Match.kt`: rendering model.
- `firebase/database.rules.json` and `firebase/example-data.json`: authorization and fixture.
- `app/google-services.json`: project ID and database URL only; no Android changes.

Shared Firebase project: `pickleball-live-75796`.
Shared database: `https://pickleball-live-75796-default-rtdb.asia-southeast1.firebasedatabase.app`.
Shared path: `/matches/{matchId}`. Phase 4 replaces editor/viewer ACLs with trusted owner provisioning and one active paired controller; see PHASE4_PAIRING.md. The web rules now require corresponding Android changes. No rules or data were deployed to production.

## Exact wire structure

```json
{
  "matchId": "match-101",
  "tournamentName": "The Turf Pickleball Open",
  "matchType": "DOUBLES",
  "teamA": {
    "name": "Team A",
    "player1": "Rishabh",
    "player2": "Deepak",
    "score": 8,
    "gamesWon": 1
  },
  "teamB": {
    "name": "Team B",
    "player1": "Rohit",
    "player2": "Aman",
    "score": 6,
    "gamesWon": 0
  },
  "servingTeam": "A",
  "serverNumber": 2,
  "currentGame": 2,
  "scoreboardVisible": true,
  "status": "LIVE",
  "revision": 15,
  "updatedAt": 1790000000000
}
```

The timestamp above is illustrative; writes use `serverTimestamp()`.

| Field             | Type and limits                                                           |
| ----------------- | ------------------------------------------------------------------------- |
| matchId           | String equal to path ID, `[A-Za-z0-9_-]{1,80}`                            |
| tournamentName    | Nonblank string, at most 80 characters                                    |
| matchType         | `SINGLES` / `DOUBLES`                                                     |
| teamA / teamB     | Objects, only the team fields shown above                                 |
| name              | Nonblank string, at most 40 characters                                    |
| player1           | Nonblank string, at most 60 characters                                    |
| player2           | Doubles: nonblank string <=60; singles: absent or empty string            |
| score             | Integer 0–99                                                              |
| gamesWon          | Integer 0–9                                                               |
| servingTeam       | `A` / `B` (uppercase on wire)                                             |
| serverNumber      | Integer 1 or 2; singles requires 1                                        |
| currentGame       | Integer 1–19                                                              |
| scoreboardVisible | Boolean                                                                   |
| status            | `SCHEDULED` / `LIVE` / `FINISHED`                                         |
| revision          | Safe nonnegative integer; every update increments exactly one             |
| updatedAt         | Server Unix timestamp in milliseconds; nondecreasing and near server time |

Android rejects control characters in text and any unknown keys in the match/team objects. The adapter validates these constraints without type coercion. It preserves all existing supported fields when updating one operation.

## Supported and blocked behavior

Supported remote behavior: live score and serve updates, traditional doubles/singles Next Server, manual serve corrections, games-won/current-game display, status changes, and `scoreboardVisible` controls. Read-only updates from other authorized writers are reflected live.

**Blocked by the existing Android schema, explicitly accepted by the user:** game-history synchronization and `overlaySettings.serveIndicator`. Android has no `overlaySettings` object, no serveIndicator field/type, no completed-game history, no scoring configuration, and rejects those additional fields. No invented sibling path is presented as Android-compatible. No unsupported fields are written.

Consequently remote automatic winner detection, next-game transitions, match configuration and undo history are disabled rather than inferring missing match rules. These features remain available in local Phase 2 mode. In remote mode, doubles uses traditional two-server progression; rally configuration is not available on the wire. Settings can manually set match status, including a confirmation before FINISHED. Scores cannot be incremented on FINISHED matches. The Android parser validates status but its current rendering model does not expose all status fields to the overlay.

## Transactions, duplicates and connection state

`src/lib/firebase/match-service.ts` is the transport boundary; scoring components never call Firebase directly. It uses `onValue` subscriptions with cancellation handlers and `.info/connected`, plus auth state monitoring. It removes listeners on match change/unmount/sign-out and reinstalls subscriptions on reconnect. Remote controls wait for a valid received match and a connected transport. UI states include connecting, connected/synchronized, disconnected, pending and error. `applyLocally:false` avoids optimistic score presentation; pending lasts until acknowledgement or failure.

Every operation uses one `runTransaction` at `matches/{id}`. It captures the displayed expected revision before starting and never updates that expectation during retries. The callback validates the current snapshot, applies one change, increments revision and attaches a server timestamp. If another write wins, this operation aborts and the operator must review the new score before trying again. No score is silently rebased onto a different game.

Duplicate protection is revision-based compare-and-swap, plus a single-flight guard and a 300ms UI guard. Replaying the same expected revision cannot commit twice. There is no action-ID history field in the Android schema, so this is not an action-ID ledger: no persistent automatic retry is attempted. If a network interruption occurs after transmission, a server commit may already have happened; reconnect and inspect the authoritative snapshot. Offline clicks are blocked and queued operations abort on stale listener generation when retried. Transactions cannot retract writes already committed by the server.

Firebase's persisted anonymous identity and its server-authorized pairing session are restored after refresh. Remote scores are never stored in localStorage as authoritative state; the app subscribes afresh and keeps controls disabled until data arrives. Local Phase 2 match storage remains independent. Phase 4 enforces a single active controller through backend pairing state and database rules.

## Emulator-first setup (WSL)

Requires Node 24 and JDK 25+ for the installed Firebase CLI. A local JDK was downloaded under `/home/rishabh/.local/share/pickleball-tools/` during verification; use your own JDK 25 installation or set JAVA_HOME/PATH to that extracted JDK.

```bash
cd /home/rishabh/pickleball/pickleballremote
source ~/.nvm/nvm.sh
nvm use
cp .env.example .env.local
npm ci
npm ci --prefix functions
# If using the JDK installed during this task:
export JAVA_HOME=/home/rishabh/.local/share/pickleball-tools/jdk-25.0.5.1+2
export PATH="$JAVA_HOME/bin:$PATH"
npm run emulators
```

In another WSL terminal:

```bash
npm run seed:emulator
npm run dev
```

Open Connect and enter pairing code `123456` within five minutes after seeding. The code is single-use. Emulator services bind to loopback by default. The seed resets the fixture match and pairing state. See [Phase 4 setup and Android migration](PHASE4_PAIRING.md) for production requirements and credential boundaries.

## Verification

```bash
npm run test:firebase  # starts Auth/RTDB/Functions, tests security and browser pairing, stops them
npm run lint
npm run typecheck
npm run build
npm test              # existing local scoring and browser regression tests
```

The Phase 4 emulator suite tests unauthorized database access, pairing expiry/reuse/races, rate limits, controller exclusivity, disconnect/reconnect and revocation. The production browser test verifies anonymous pairing, scoring, refresh persistence and live revocation. Existing local scoring tests retain Phase 2 coverage. Actual Android overlay rendering requires a physical integration session.

Reference: [Firebase web transactions and listeners](https://firebase.google.com/docs/database/web/read-and-write), [Realtime Database emulator](https://firebase.google.com/docs/emulator-suite/connect_rtdb).
