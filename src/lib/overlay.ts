import type { Configuration, MockMatch } from "./mock-match";

export interface ServeIndicator {
  enabled: boolean;
  style: "dot" | "sphere" | "ring";
  color: string;
  size: number;
  spacing: number;
  position: "before" | "after";
  border: boolean;
  borderColor: string;
  borderThickness: number;
  glow: boolean;
  opacity: number;
  animation: "none" | "pulse" | "fade-in";
}
export interface OverlaySettings {
  serveIndicator: ServeIndicator;
  swapped: boolean;
  showPreviousGames: boolean;
}
export interface OverlayState {
  overlaySettings: OverlaySettings;
  visible: boolean;
  timeoutEndsAt: number;
  startedAt: number;
  endedAt: number;
}
export const defaultIndicator: ServeIndicator = {
  enabled: true,
  style: "sphere",
  color: "#DFFF00",
  size: 22,
  spacing: 6,
  position: "before",
  border: false,
  borderColor: "#FFFFFF",
  borderThickness: 1,
  glow: false,
  opacity: 100,
  animation: "none",
};
export function createOverlay(at = 0): OverlayState {
  return {
    overlaySettings: {
      serveIndicator: { ...defaultIndicator },
      swapped: false,
      showPreviousGames: true,
    },
    visible: true,
    timeoutEndsAt: 0,
    startedAt: at,
    endedAt: 0,
  };
}
export type OverlayAction =
  | { type: "indicator"; settings: ServeIndicator }
  | { type: "swap-display"; swapped: boolean }
  | { type: "previous-games"; visible: boolean }
  | { type: "timeout"; seconds: number }
  | {
      type: "names";
      names: Configuration["names"];
      players: Configuration["players"];
    }
  | { type: "rematch" }
  | { type: "new-match"; config: Configuration };
export function validIndicator(s: ServeIndicator): boolean {
  if (!s || typeof s !== "object") return false;
  const expected = Object.keys(defaultIndicator);
  return (
    Object.keys(s).length === expected.length &&
    expected.every((k) => Object.hasOwn(s, k)) &&
    [s.enabled, s.border, s.glow].every((v) => typeof v === "boolean") &&
    ["dot", "sphere", "ring"].includes(s.style) &&
    ["before", "after"].includes(s.position) &&
    ["none", "pulse", "fade-in"].includes(s.animation) &&
    [s.color, s.borderColor].every(
      (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c),
    ) &&
    [
      [s.size, 8, 40],
      [s.spacing, 2, 16],
      [s.borderThickness, 0, 4],
      [s.opacity, 20, 100],
    ].every(([n, min, max]) => Number.isInteger(n) && n >= min && n <= max)
  );
}
export function validOverlay(s: OverlayState): boolean {
  return (
    !!s &&
    typeof s === "object" &&
    !!s.overlaySettings &&
    validIndicator(s.overlaySettings.serveIndicator) &&
    [
      s.visible,
      s.overlaySettings.swapped,
      s.overlaySettings.showPreviousGames,
    ].every((v) => typeof v === "boolean") &&
    [s.startedAt, s.endedAt, s.timeoutEndsAt].every(
      (v) => Number.isSafeInteger(v) && v >= 0,
    )
  );
}
export function validNames(
  names: Configuration["names"],
  players: Configuration["players"],
): boolean {
  const text = (v: unknown, max: number) =>
    typeof v === "string" &&
    !!v.trim() &&
    v.length <= max &&
    !/[\u0000-\u001f]/.test(v);
  return (
    !!names &&
    !!players &&
    (["a", "b"] as const).every(
      (id) =>
        text(names[id], 40) &&
        Array.isArray(players[id]) &&
        players[id].length >= 1 &&
        players[id].length <= 2 &&
        players[id].every((p) => text(p, 60)),
    )
  );
}
export function updateOverlay(
  state: OverlayState,
  action: OverlayAction | { type: "overlay"; visible: boolean },
  at: number,
): OverlayState {
  const next = structuredClone(state);
  switch (action.type) {
    case "indicator":
      next.overlaySettings.serveIndicator = { ...action.settings };
      break;
    case "swap-display":
      next.overlaySettings.swapped = action.swapped;
      break;
    case "previous-games":
      next.overlaySettings.showPreviousGames = action.visible;
      break;
    case "timeout":
      next.timeoutEndsAt = action.seconds ? at + action.seconds * 1000 : 0;
      break;
    case "overlay":
      next.visible = action.visible;
      break;
    case "rematch":
    case "new-match":
      next.startedAt = at;
      next.endedAt = 0;
      next.timeoutEndsAt = 0;
      break;
  }
  return next;
}
export function renameMatch(
  match: MockMatch,
  action: Extract<OverlayAction, { type: "names" }>,
): MockMatch {
  const next = structuredClone(match);
  for (const id of ["a", "b"] as const) {
    if (action.players[id].length !== (match.format === "singles" ? 1 : 2))
      throw new Error("Supply all players for this format");
    next.names[id] = action.names[id];
    next.players[id] = [...action.players[id]];
    next.teams[id].name = action.names[id];
    next.teams[id].players = [...action.players[id]];
  }
  return next;
}
