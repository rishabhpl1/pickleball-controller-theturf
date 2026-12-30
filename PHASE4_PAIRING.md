# Phase 4: device pairing and authorization

This replaces Phase 3 email/password controller sign-in and `matchAccess` editor/viewer permissions. Match scoring fields remain unchanged. No Android source or production deployment is changed by this implementation.

## Backend and authorization

`functions/index.js` exports the Firebase v2 callable `pairing` in `us-central1`. Firebase verifies the caller's ID token; the handler also requires a UID. It uses Admin SDK application default credentials supplied by the Functions runtime. Install backend dependencies with `npm ci --prefix functions`. Admin SDK is isolated in this package and never imported by the web app. No service account JSON or private key is needed in the repository or browser environment. Do not store YouTube stream keys in this app, match records, pairing records, or public environment variables; the match rules reject extra fields.

Enable Firebase Anonymous Authentication for the web remote. Firebase browser-local persistence retains the anonymous identity across refreshes. Only the server's session record restores authorization; no locally stored match ID grants access. Browser storage must be available. Clearing browser data loses the anonymous identity; the Android owner must revoke the previous controller and issue a new code.

The private RTDB subtree is:

```text
pairing/matches/{matchId}/ownerUid             trusted provisioning only
pairing/matches/{matchId}/activeUid            one active controller UID
pairing/matches/{matchId}/grants/{uid}         reconnect permission
pairing/sessions/{uid}                        paired match ID
pairing/codes/{sha256(code)}                  { matchId, expiresAt }
pairing/limits/{bucket}                       { count, until }
```

Clients cannot write any part of `pairing`. A device can read its own session and, while granted, its match's active UID. The Android owner can read the active UID. No client can list pairing codes, sessions, grants, limits or the whole matches collection. SHA-256 keys avoid plaintext codes in storage but are not a substitute for denying access to this low-entropy code space.

The backend transacts over `/pairing`, atomically checking code expiry, consuming the code, granting access and assigning the active slot. Concurrent redemption has one winner. Expiry uses server time, exactly five minutes after registration; client timestamps are ignored. Registration replaces the previous unused code for that match and rejects a code currently used by another match. Expired codes and expired rate buckets are removed opportunistically.

Registration/redemption share five-minute fixed-window budgets: 5 requests per UID, 30 per server-observed IP, 300 globally. All attempts count, including malformed and successful requests. UID rotation does not bypass the IP/global budgets. Exhaustion returns `resource-exhausted`; wait five minutes. These conservative caps limit guessing but can deny legitimate pairing on shared networks or during abuse. They are server-persisted and atomic across function instances. No client-supplied forwarded-IP header is read. The global transaction and global budget suit this initial deployment; measure contention before scaling to many venues. App Check is not enforced by this phase.

`firebase/database.rules.json` allows match reads to the owner and the current granted controller. Only that controller may write while active. Android owner writes are allowed when the slot is empty. Legacy editor/viewer entries grant nothing. Match schema, revision and timestamp validation still apply. Releasing/revoking access immediately blocks subsequent database operations; a write committed before revocation cannot be undone. Multiple tabs sharing the same anonymous identity are the same controller device, with existing revision conflict protection.

Disconnect is an acknowledged backend operation: it clears the active slot but retains the grant. Reconnect claims the slot only if it is free. A second device may pair after disconnect; the first cannot reconnect until control is released. Network loss alone does not release the slot, so the same device can recover without silently losing ownership. Android can revoke a lost device. Revocation clears **all** remote grants, sessions, the active slot and unused codes for that match; a new code is required afterward. A device pairs to one match at a time; revoke its old grant before switching matches.

## Required Android changes

1. Keep an authenticated Android owner identity. A trusted administrator/provisioning service must set `pairing/matches/{matchId}/ownerUid` to that UID alongside the existing match. Never let Android nominate itself as owner through a client database write. Existing `matchAccess` entries must be migrated explicitly; do not infer ownership from an untrusted client request.
2. Add Firebase Functions SDK for the same project and use region `us-central1`. Generate a six-digit string with `SecureRandom().nextInt(1_000_000).toString().padStart(6, '0')`. Call `pairing` with `{ action: "register", matchId, code }`. Display the code only after success, with the returned server `expiresAt` countdown. Never log codes. On `already-exists`, generate a different code; honor `resource-exhausted`. The server sets the expiry, so a client cannot extend it. Request a new code after expiry.
3. Observe `pairing/matches/{matchId}/activeUid` for connection status. Continue listening to `matches/{matchId}` for overlay rendering. Disable Android scoring writes while a remote controller is active; RTDB rules enforce this too. Owner access does not imply controller scoring permission while the slot is occupied.
4. Add a “Revoke remote access” action calling `{ action: "revoke", matchId }`. This invalidates every paired remote and pending code for the match. Show a fresh pairing code only after a subsequent successful registration. Do not write ACLs or code nodes directly from Android.
5. For Android emulator testing use `10.0.2.2` for host access: Auth 9099, RTDB 9000, Functions 5001. A physical phone needs an explicitly configured reachable development host. Never enable emulator connections in production.

Callable request/response summary (use SDK `getHttpsCallable("pairing")`):

| Action     | Request fields | Caller                    | Successful result |
| ---------- | -------------- | ------------------------- | ----------------- |
| register   | matchId, code  | owner                     | `{ expiresAt }`   |
| redeem     | code           | authenticated remote      | `{ matchId }`     |
| disconnect | matchId        | granted remote            | `{ matchId }`     |
| reconnect  | matchId        | granted remote, free slot | `{ matchId }`     |
| revoke     | matchId        | owner                     | `{ matchId }`     |

Missing authentication returns `unauthenticated`; invalid/expired/reused codes return `permission-denied`; an occupied controller slot returns `failed-precondition`. A lost redemption response can be recovered by refreshing: the server session records the successful grant. Persist the Android owner account independently of the browser identity.

## Local verification and deployment preparation

With Node 24 and JDK 25+ in PATH:

```bash
npm ci
npm ci --prefix functions
cp .env.example .env.local
npm run test:firebase
npm run lint
npm run typecheck
npm test
```

`test:firebase` starts Auth, RTDB and Functions emulators; tests denied reads/writes, malformed auth, expired/reused codes, concurrent redemption, UID/IP/global throttling, scoring, exclusive ownership, offline recovery, disconnect/reconnect and revocation. It then builds Next.js and runs a browser test for anonymous pairing, scoring, refresh persistence, disconnect/reconnect and live revocation. Emulator Auth does not validate production token signatures; production token verification is provided by Firebase's callable runtime. Physical Android integration remains a separate validation step.

For manual development, run `npm run emulators`, then `npm run seed:emulator` in another terminal and `npm run dev`. Use code `123456` within five minutes. Reseeding resets the emulator fixture's pairing state; never use the seed in a shared test session. Seed/test helpers use literal loopback emulator URLs only.

Before production, enable Anonymous Authentication, provision owner UIDs, install Functions dependencies and deploy the callable and these RTDB rules to the same Firebase project. Coordinate the Android ownership migration with the rules rollout: legacy editor/viewer clients immediately lose access. Use the real public web Firebase configuration and `NEXT_PUBLIC_FIREBASE_USE_EMULATORS=false`. Functions defaults to this project's observed Asia Southeast RTDB URL; set server-only `PAIRING_DATABASE_URL` if deploying against another database. Functions uses runtime credentials; never prefix credentials with `NEXT_PUBLIC_`. Cloud Functions deployment requires an appropriately configured billing/IAM project. No deployment is performed by this task.

References: [Firebase callable authentication](https://firebase.google.com/docs/functions/callable), [Firebase security checklist and runtime credentials](https://firebase.google.com/support/guides/security-checklist).
