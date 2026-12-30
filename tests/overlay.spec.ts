import { test, expect } from "@playwright/test";
import { defaultIndicator, validIndicator } from "../src/lib/overlay";
import { defaults } from "../src/lib/mock-match";
import {
  reduceScoring,
  validAction,
  type ScoringAction,
  type ScoringRecord,
} from "../src/lib/firebase/scoring";
import { parseMatch, type WireMatch } from "../src/lib/firebase/contract";

test("overlay validation rejects invalid values and unknown fields", () => {
  expect(validIndicator(defaultIndicator)).toBe(true);
  for (const [key, value] of Object.entries({
    size: 41,
    spacing: 1,
    opacity: 19,
    borderThickness: 5,
    color: "red",
    style: "bad",
    enabled: 1,
    animation: "bounce",
    position: "above",
    glow: null,
  }))
    expect(validIndicator({ ...defaultIndicator, [key]: value })).toBe(false);
  expect(
    validIndicator({
      ...defaultIndicator,
      extra: true,
    } as typeof defaultIndicator),
  ).toBe(false);
  expect(validAction({ type: "timeout", seconds: 601 })).toBe(false);
});
test("settings, names, timeout, summary and rematch retain the strict wire contract", () => {
  let wire: WireMatch = {
    matchId: "phase6",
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
    updatedAt: 1,
  };
  let record: ScoringRecord | null = null;
  let at = 1000;
  const act = (action: ScoringAction) => {
    record = reduceScoring(wire, record, action, {
      id: String(at),
      uid: "u",
      at,
    });
    wire = record.current.wire;
    at += 1000;
    expect(parseMatch("phase6", wire)).toEqual(wire);
    return record;
  };
  act({
    type: "configure",
    config: { ...defaults, bestOf: 1, pointsToWin: 1, winBy: 1 },
  });
  act({
    type: "indicator",
    settings: { ...defaultIndicator, style: "ring", size: 40 },
  });
  act({ type: "swap-display", swapped: true });
  act({ type: "timeout", seconds: 60 });
  act({
    type: "names",
    names: { a: "New A", b: "New B" },
    players: defaults.players,
  });
  const won = act({ type: "score", team: "a", delta: 1 });
  expect(won.current.overlay?.startedAt).toBe(1000);
  expect(won.current.overlay?.endedAt).toBe(6000);
  expect(won.current.match?.matchWinner).toBe("a");
  expect(won.current.match?.completed).toHaveLength(1);
  const undone = act({ type: "undo" });
  expect(undone.current.wire.teamA.name).toBe("New A");
  expect(undone.current.overlay?.overlaySettings.serveIndicator.style).toBe(
    "ring",
  );
  expect(undone.current.overlay?.endedAt).toBe(0);
  act({ type: "score", team: "a", delta: 1 });
  const rematch = act({ type: "rematch" });
  expect(rematch.history).toEqual([]);
  expect(rematch.current.match?.completed).toEqual([]);
  expect(wire.status).toBe("LIVE");
  expect(wire.teamA.name).toBe("New A");
  expect(wire.teamA.score).toBe(0);
  expect(rematch.current.overlay?.timeoutEndsAt).toBe(0);
  expect(rematch.current.overlay?.overlaySettings.swapped).toBe(true);
  expect(() => act({ type: "undo" })).toThrow("Nothing to undo");
  const fresh = act({
    type: "new-match",
    config: { ...defaults, format: "singles" },
  });
  expect(fresh.current.wire.matchType).toBe("SINGLES");
  expect(fresh.current.overlay?.overlaySettings.serveIndicator.size).toBe(40);
});
test("preview drafts apply, reset, persist and reserve two slots per team", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "Scoreboard Settings" }),
  ).toBeVisible();
  const preview = page.getByLabel("Livestream preview");
  await expect(page.getByLabel("Style", { exact: true })).toHaveValue("sphere");
  await expect(preview.getByTestId("indicator-slot")).toHaveCount(4);
  await page.getByLabel("Style", { exact: true }).selectOption("ring");
  await expect(preview.locator(".marker-ring")).toHaveCount(2);
  await page.reload();
  await expect(page.getByLabel("Style", { exact: true })).toHaveValue("sphere");
  await page.getByLabel("Style", { exact: true }).selectOption("dot");
  await page
    .getByRole("button", { name: "Apply Changes", exact: true })
    .click();
  await page.reload();
  await expect(page.getByLabel("Style", { exact: true })).toHaveValue("dot");
  await page.getByLabel("Enable serve indicator").uncheck();
  await expect(preview.getByTestId("indicator-slot")).toHaveCount(4);
  await expect(preview.locator(".serve-marker")).toHaveCount(0);
  await page.getByRole("button", { name: "Reset to Defaults" }).click();
  await page.getByRole("button", { name: "Apply Changes" }).click();
  await page.reload();
  await expect(page.getByLabel("Style", { exact: true })).toHaveValue("sphere");
  await page.getByLabel("Swap team display positions").check();
  await expect(preview.locator(".broadcast-row").first()).toHaveAttribute(
    "data-team",
    "b",
  );
  await page.getByLabel("Show livestream scoreboard").uncheck();
  await expect(preview.getByText("Scoreboard hidden")).toBeVisible();
  await page.getByLabel("Show livestream scoreboard").check();
  await page.getByLabel("Timeout seconds").fill("60");
  await page
    .getByRole("button", { name: "Start timeout", exact: true })
    .click();
  await page.reload();
  await expect(preview.getByRole("timer")).toContainText("Timeout");
  await page.getByRole("button", { name: "Cancel timeout" }).click();
  await expect(preview.getByRole("timer")).toHaveCount(0);
  await page.getByLabel("Team A player 1", { exact: true }).fill("Court Kings");
  await page.getByRole("button", { name: "Save names" }).click();
  await expect(
    preview.getByText("Court Kings & Player A2", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Team A player 1", { exact: true })).toHaveValue(
    "Court Kings",
  );
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Rematch", exact: true }).click();
  await expect(page.getByLabel("Team A player 1", { exact: true })).toHaveValue(
    "Court Kings",
  );
});
for (const width of [360, 1440])
  test(`settings preview fits ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/settings");
    await expect(page.getByLabel("Style", { exact: true })).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
