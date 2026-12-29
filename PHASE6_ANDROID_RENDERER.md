# Phase 6: livestream scoreboard customization

Implemented in this web repository only. The Android repository was not changed. Deploy the updated Functions bundle and database rules with the web release. An Android renderer update is required for customization to appear in video; actual Android/video parity has **not** been tested here.

## Firebase contract

The existing strict `matches/{matchId}` object is unchanged. Visibility remains `matches/{matchId}/scoreboardVisible`; names continue to use the existing team fields. New data lives at:

```text
overlays/{matchId}
  revision
  overlaySettings
    serveIndicator
      enabled: true
      style: "sphere"          // "dot" | "sphere" | "ring"
      color: "#DFFF00"
      size: 22                 // integer 8–40, pixels at 1080p
      spacing: 6               // integer 2–16, pixels at 1080p
      position: "before"       // "before" | "after"
      border: false
      borderColor: "#FFFFFF"
      borderThickness: 1       // integer 0–4, pixels at 1080p
      glow: false
      opacity: 100             // integer 20–100, percent
      animation: "none"        // "none" | "pulse" | "fade-in"
    swapped: false
    showPreviousGames: true
  visible: true
  timeoutEndsAt: 0             // server Unix milliseconds; zero cancels
  startedAt: 0                 // zero means unknown for legacy sessions
  endedAt: 0                   // zero while match is running
  completed: [{number, a, b, winner: "a" | "b"}]
  winner: "a" | "b" | null
```

Realtime Database omits empty arrays and null children. Treat missing `completed` as `[]` and missing `winner` as null. A missing overlay record uses the defaults in `src/lib/overlay.ts`. The web's authoritative copy is also included in `scoring/{id}/data` under `current.overlay`; Android can read the normalized `overlays/{id}` projection without parsing the audit history JSON.

The authenticated `scoring` callable validates and commits match, scoring history and overlay projection together in one transaction. It accepts `indicator`, `swap-display`, `previous-games`, `timeout`, `names`, `rematch` and `new-match` actions alongside the existing actions. Expected revision and action ID protect against stale edits and duplicate retries. Direct client writes are denied. Android's authenticated UID must have the same existing `matchAccess/{id}/editors/{uid}` grant as the controller; do not make the overlay node public.

## Required Android changes

1. Add a lifecycle-scoped realtime listener for `overlays/{id}` alongside the existing match listener. Cache both and display a new pair only when revisions agree. Retain the last coherent frame while callbacks catch up; unsubscribe when changing sessions. Missing overlays support legacy defaults. The web service uses this same coherent-frame behavior.
2. Update the existing overlay texture/view on its renderer thread when a coherent snapshot arrives. Do not recreate the encoder, camera, streaming connection, or livestream. Changes remain applicable to finished matches so summaries and rematches work in the same stream session.
3. Implement the drawing specification below and use stable team IDs. `swapped` changes row order only; scores, serving team, winners and history retain their original IDs. Show/hide only the video scoreboard, not controller controls.
4. Render countdowns from `max(0, ceil((timeoutEndsAt - serverNow) / 1000))`, with Firebase server time offset. Redraw locally; do not write every tick. Format as `m:ss`, remove at zero, and recompute after reconnect. Finishing a match does not restart the stream.
5. Display completed scores in chronological order when enabled. Resolve the winner's name from its stable team ID and show duration from `endedAt - startedAt` (running duration uses server now). Do not infer missing legacy start times or winners. A new match/rematch resets scores, completed games, timer, duration and scoring undo history while retaining overlay preferences and the streaming session ID. Rematch keeps teams/rules; new match uses the setup form. The audit log retains prior actions.

## Rendering specification shared with the preview

Reference implementation: `src/components/scoreboard-preview.tsx` and the Phase 6 block in `src/app/globals.css`. All dimensions below are output pixels at 1920×1080; multiply them by **output video height / 1080**, not Android display density. The browser shows a 640×300 crop of this design, scaling the entire crop uniformly to fit the preview container.

- The scoreboard is 592 pixels wide, background `#101820`, corner radius 8. Header padding is 12 vertical / 16 horizontal; text is 16px. Rows have 12px vertical / 16px horizontal padding, 12px gaps between identity/history/score, and minimum height 72. Team name is 22px bold, players 12px `#B9C2C8`, current score 32px bold with minimum width 42. Names/players ellipsize to a single line. History is 16px with 8px gaps. Footer is 14px with 8/16 padding. Reference font is Arial; use the same licensed font metrics on Android or an approved shared font in both renderers before pixel comparison.
- Reserve **two slots per team**, even for singles, receiving teams, disabled indicators, and finished games. Group width is `2 * size + spacing`, height `size`. Both slots remain in layout when empty. Gap from the group to the name is also `spacing`. `before`/`after` places that group before/after the flexible identity block. Marker size includes border; border draws inward, never grows the slot.
- A serving singles team gets one marker; doubles uses the wire server number. Receiving teams and completed games get zero. Do not reinterpret rally scoring's server number; the rules engine supplies it.
- **Dot:** solid fill `color`, circular radius `size/2`.
- **Sphere:** base fill `color`, overlaid with a radial gradient centered at 30%/30%, ending at the farthest corner: white at alpha 0.85 at 0%, transparent white at 45%, black at alpha 0.5 at 100%. Clip to the circular marker. Match CSS sRGB compositing.
- **Ring:** transparent center, a 2px stroke in `color` drawn inside the content box. Optional border surrounds that content box in `borderColor`, with `borderThickness`. Thickness zero draws nothing. Dot and sphere use the same optional outer border.
- **Glow:** centered outer shadow in `color`, zero offset/spread, blur radius `size/2`; preserve clip space around the marker. Apply `opacity / 100` to the entire marker, including border and glow.
- **Pulse:** 1.2s looping ease-in-out opacity multiplier `1 → 0.45 → 1`. **Fade-in:** 300ms ease-out multiplier `0 → 1` when a marker becomes visible. Neither changes geometry. **None:** constant opacity. The web disables animation for reduced-motion preferences; compare Android with the same motion setting.

## Verification and remaining device checks

Run `npm run build`, `npx playwright test tests/overlay.spec.ts tests/automatic-scoring.spec.ts tests/controller.spec.ts`, and `npm run test:overlay:firebase` (Java and Firebase emulators required). These cover settings bounds/defaults, drafts/apply/reset, persistence, fixed slots, mobile layout, scoring regressions, atomic writes, unauthorized/direct-write rejection, concurrent stale requests, second-client listeners, reconnect, timers, names, winners and rematches.

On the Android device, compare captured overlay frames against the browser reference at 1080p and 720p for each marker style, both positions, disabled/one/two markers, minimum/maximum sizes, border/glow/opacity, long names and all animation modes. While streaming, apply changes, hide/show, swap, edit names, run/expire/cancel a timeout, finish games, reconnect, and start a rematch/new match. Confirm no name movement when the serve changes, matching score/history/summary, and uninterrupted encoder/stream operation. This device acceptance remains outstanding until the Android changes are implemented.
