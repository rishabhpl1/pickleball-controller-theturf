# Pickleball Score Remote

Mobile courtside scoring with manual and automatic scoring, server transitions, game/match completion, undo, overlay customization, and Firebase synchronization. Local matches persist in browser storage. New matches start at zero with neutral team/player labels; configure them before use.

## WSL Ubuntu development

Run Node 24 and npm inside WSL, not Windows npm against a UNC path:

```bash
cd /home/rishabh/pickleball/pickleballremote
source ~/.nvm/nvm.sh
nvm install
nvm use
npm ci
npm ci --prefix functions
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. For emulator tests install JDK 25+ and put its bin directory first in PATH. This workspace already has it:

```bash
export JAVA_HOME="$HOME/.local/share/pickleball-tools/jdk-25.0.5.1+2"
export PATH="$JAVA_HOME/bin:$PATH"
java -version
npm run emulators
```

In another terminal use `npm run seed:emulator` for test fixtures only. Never seed production.

## Environment variables

Copy `.env.example` to `.env.local` for local emulators. All NEXT_PUBLIC values are embedded at build time and visible to browsers. Rebuild after changing them.

| Variable                           | Purpose                                                                       |
| ---------------------------------- | ----------------------------------------------------------------------------- |
| NEXT_PUBLIC_FIREBASE_USE_EMULATORS | Explicit `true` locally; `false` in production. Unset defaults to production. |
| NEXT_PUBLIC_FIREBASE_EMULATOR_HOST | Emulator host, normally 127.0.0.1; ignored in production.                     |
| NEXT_PUBLIC_FIREBASE_PROJECT_ID    | Firebase project ID                                                           |
| NEXT_PUBLIC_FIREBASE_DATABASE_URL  | Exact regional Realtime Database URL                                          |
| NEXT_PUBLIC_FIREBASE_API_KEY       | Firebase web app API key                                                      |
| NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN   | Firebase web app auth domain                                                  |
| NEXT_PUBLIC_FIREBASE_APP_ID        | Firebase web app ID                                                           |

Use real Firebase web configuration in production, not emulator placeholders. Never put Admin credentials, service account keys, passwords, or stream keys in NEXT_PUBLIC variables. Functions use runtime credentials; `FIREBASE_DATABASE_URL` can override their database URL when deploying to a different project.

## Authentication and security

The current connection flow uses the Android account email/password and authorized active sessions. Enable Email/Password in Firebase Authentication. Trusted provisioning must assign `matchAccess/{matchId}/editors/{uid}=true`; browser clients cannot grant access. The older PHASE4_PAIRING.md describes a historical six-digit pairing implementation and is not the current deployment contract.

RTDB rules deny access by default, restrict reads to editors, and deny all direct client writes. The scoring callable verifies authentication and authorization, validates actions, checks revisions, and handles repeated request IDs transactionally. Admin SDK bypasses database validation rules, so callable validation and emulator tests are essential. Connection loss disables remote mutations; recovery reloads authoritative state. Do not relax rules to fix connection issues.

## PWA and mobile behavior

On HTTPS, Chrome can install the manifest with 192/512px PNG icons and standalone display. A service worker caches only same-origin Next.js static assets and application icons. It never caches pages, Firebase requests, credentials, or match data. Remote scoring requires a connection. Static routes are prerendered and assets are cached for repeat visits.

Screen wake lock is requested where supported and reacquired when the page becomes visible. Browsers may deny it on low battery. Optional vibration is controlled in Settings and depends on browser support. Storage failures and connection errors have user-visible messages; unexpected page errors offer a retry.

## Verification

```bash
npx playwright install --with-deps chromium
npm run lint
npm run typecheck
npm run build
npm test
npm run test:firebase
npm run test:overlay:firebase
```

Tests cover scoring, server transitions, completion, undo, duplicate input, persistence, mobile portrait/landscape, overlay customization, install manifest and static-only caching. Firebase suites cover authorized session connection, synchronization, recovery, permission denial and concurrent/idempotent scoring. Keep ports 3100, 3101, 5001, 9000 and 9099 available.

Validated in WSL: lint (zero warnings), TypeScript, production build, 53 Playwright/scoring tests, Firebase security/scoring/session tests, and Firebase overlay/recovery tests passed. Physical Android acceptance remains pending.

## Deployment

1. Select the Firebase project matching Android. Enable Email/Password authentication and provision real match records and editor grants through a trusted backend.
2. Authenticate the Firebase CLI and deploy backend rules/functions from WSL:

```bash
npx firebase login
npm ci --prefix functions
npx firebase deploy --only database:rules,functions --project YOUR_PROJECT_ID
```

The configured predeploy command generates the scoring backend. If using another project, configure its Functions database URL before deployment. Review Firebase billing and runtime configuration in your project. 3. Import this repository into Vercel, select Next.js and Node 24, and use `npm ci` / `npm run build`. `vercel.json` configures the framework and prevents stale service-worker responses. 4. Set all production web Firebase variables above in Vercel, explicitly setting emulator use to `false`. Deploy, add the resulting domain to Firebase Authentication authorized domains, and redeploy if build-time variables change. Keep preview deployments isolated from production data. 5. On the HTTPS deployment, sign in with an authorized account, connect to a real Android session, and perform the physical checks below before releasing to users.

## Physical Android acceptance checks

- Open the HTTPS URL in Chrome. Install from the browser menu; launch the icon and confirm standalone mode and correct icon.
- Test portrait and landscape: scoring buttons remain reachable, overlays fit, and no horizontal scrolling occurs.
- Score a full game/match in singles and doubles; verify server changes, win-by-two, next game, undo and the Android overlay.
- Rapidly double-tap scoring; verify only one action. Repeat from two controllers and verify revision conflict recovery.
- Disable Wi-Fi/mobile data while connected; verify remote scoring is blocked. Restore connectivity and confirm the authoritative score returns without replayed taps.
- Try an account without editor access; verify sessions/match data are denied. Revoke an active editor grant and verify further scoring fails.
- Customize overlay names, colors, visibility and timeout; verify Android output. Enable vibration and test feedback. Leave the screen visible past its normal timeout, background and reopen it, and check wake lock recovery.
- Close/reopen the app and check saved local match and authenticated session behavior. Check that offline navigation is not presented as live remote access.

Physical installation, vibration, wake lock and actual Android rendering must be verified on hardware; desktop automation does not certify them.

## Open from an Android phone on the same Wi-Fi

1. Run the WSL server above. In Windows PowerShell, run `ipconfig` and find the Wi-Fi adapter IPv4 address (for example `192.168.1.25`).
2. Open `http://192.168.1.25:3000` in Android Chrome, substituting your PC's address. The phone must share the same LAN; guest Wi-Fi/client isolation may block access.
3. If WSL uses its default NAT networking and this fails, configure forwarding from an **Administrator PowerShell** window. Replace the example PC IP with your Wi-Fi IPv4 address:

```powershell
$pcLanIp = '192.168.1.25'
$wslAppIp = ((wsl.exe -d Ubuntu hostname -I).Trim() -split '\s+')[0]
netsh interface portproxy add v4tov4 listenaddress=$pcLanIp listenport=3000 connectaddress=$wslAppIp connectport=3000
New-NetFirewallRule -DisplayName 'Pickleball dev 3000' -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private -RemoteAddress LocalSubnet
```

Use a trusted Wi-Fi network with the Windows network profile set to Private. Recreate the proxy when either IP changes. Remove it when finished:

```powershell
netsh interface portproxy delete v4tov4 listenaddress=$pcLanIp listenport=3000
Remove-NetFirewallRule -DisplayName 'Pickleball dev 3000'
```

WSL mirrored networking can allow direct LAN access without portproxy, but may require a Hyper-V firewall inbound rule. See [Microsoft's WSL networking guide](https://learn.microsoft.com/en-us/windows/wsl/networking). This project's setup does not change your Windows firewall or networking automatically. HTTP LAN preview supports scoring; vibration depends on browser/security context. Installation and wake lock require HTTPS; use the deployed HTTPS site for these checks.
