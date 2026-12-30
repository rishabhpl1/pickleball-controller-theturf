# Development plan

Only Phase 1 is implemented. Wait for explicit confirmation before starting Phase 2. Android lives in a separate sibling repository and must not be modified without approval.

| Phase                        | Deliverables and acceptance criteria                                                                                                                                                                                                                                                                                            | Status            |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| 1 — Interface                | Next.js App Router, strict TypeScript, Tailwind, shadcn-style Button, Lucide; five responsive dark pages; mock data; local +/- controls with zero and double-tap protection; mobile viewport checks; lint, types, build                                                                                                         | Implemented       |
| 2 — Setup and manual scoring | Validated tournament/stage, singles/doubles, teams/players, target, margin, best-of, scoring system and first serve; manual score/serve corrections; local lifecycle and reset confirmations                                                                                                                                    | Awaiting approval |
| 3 — Firebase transport       | Modular SDK service layer; existing Firebase project; emulator-first integration; Android-compatible snapshot adapter; onValue subscriptions and teardown; atomic revisioned actions, server timestamps, duplicate prevention; pending/synchronized/disconnected UI; disable remote scoring offline; refresh/reconnect recovery | Planned           |
| 4 — Secure pairing           | Anonymous controller auth; trusted backend consumes Android-issued six-digit codes with expiry, single use and rate limits; participant rules and one controller lease; Admin credentials server-only; emulator authorization tests                                                                                             | Planned           |
| 5 — Rules engine             | UI-independent manual/automatic modes; doubles opening server 2 and server transitions; singles; side-out and rally scoring; target/margin, game/match point and winners; completed games; atomic history and undo across transitions                                                                                           | Planned           |
| 6 — Match operations         | Overlay visibility, timeouts, end game/next game/end match, final summary; destructive confirmations; integration testing with Android overlay and reconnects                                                                                                                                                                   | Planned           |
| 7 — Shipping                 | Android-installable manifest/icons; standalone mode; wake lock; static-only caching; production performance/accessibility checks; deployment configuration and Vercel release                                                                                                                                                   | Planned           |

## Test gates for later phases

- Phase 2: validation, legal settings, manual corrections and local state lifecycle.
- Phase 3: two-client concurrent changes, transaction retries, duplicate action IDs, acknowledgement errors, listener disposal, connection loss/recovery and refresh using Firebase Emulator Suite.
- Phase 4: unauthenticated/nonparticipant writes denied, stale controller lease denied, code expiry/reuse denied, backend rate limits and concurrent code redemption.
- Phase 5: opening doubles serve, first-to-second-server loss, side-outs, singles transitions, rally scoring, win by two (including deuce), game and match completion, history and undo of every transition.
- Phase 6: Android schema fixtures, overlay behavior and end-to-end controller-to-video rendering. Device access is required; do not claim integration validation from browser mocks.
- Phase 7: actual Android installation, static caching without authoritative live data, wake-lock lifecycle and HTTPS deployment smoke tests.

## Integration constraint

Android's existing parser rejects unknown keys under `matches/{id}` and its team objects. New metadata/history must live elsewhere or use a coordinated, approved Android schema update. Resolve transaction boundaries before Phase 3. See FIREBASE_CONTRACT.md.
