import { test, expect } from "@playwright/test";
import { admin } from "../scripts/emulator-utils";
import { readFile } from "node:fs/promises";
test("account connection, scoring, refresh, disconnect and revocation", async ({
  page,
}) => {
  await page.goto("/connect");
  await page
    .getByLabel("Email", { exact: true })
    .fill("controller@example.test");
  await page.getByLabel("Password", { exact: true }).fill("EmulatorOnly123!");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Synchronized");
  await page.getByRole("link", { name: "Open controller" }).click();
  const add = page.getByRole("button", { name: /Add one point to/ }).first();
  await add.click();
  await expect(page.locator(".team-a .score")).toHaveText("09");
  await page.reload();
  await expect(page.locator(".team-a .score")).toHaveText("09");
  await page.goto("/connect");
  await page.getByRole("button", { name: "Disconnect from session" }).click();
  await page.getByRole("button", { name: "Connect to session" }).click();
  await expect(page.getByRole("status")).toContainText("Synchronized");
  // Adopt an Android match already in progress, then finish and advance it.
  const fixture = JSON.parse(
    await readFile(
      new URL("../firebase/android-example.json", import.meta.url),
      "utf8",
    ),
  );
  const firstGame = fixture.matches["match-101"];
  Object.assign(firstGame, {
    currentGame: 1,
    revision: 100,
    updatedAt: Date.now(),
  });
  Object.assign(firstGame.teamA, { score: 10, gamesWon: 0 });
  Object.assign(firstGame.teamB, { score: 8, gamesWon: 0 });
  await admin("scoring/match-101", null);
  await admin("matches/match-101", firstGame);
  await page.getByRole("link", { name: "Open controller" }).click();
  await expect(page.locator(".team-a .score")).toHaveText("10");
  await page.getByRole("link", { name: "Set up game completion" }).click();
  await page.getByRole("button", { name: "Apply scoring rules" }).click();
  await expect(page.locator(".controller-tools")).toContainText("First to 11");
  await expect(page.locator(".team-a .score")).toHaveText("10");
  await page
    .getByRole("button", { name: /Add one point to/ })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Start Next Game" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Add one point to/ }).first(),
  ).toBeDisabled();
  await page.reload();
  await page.getByRole("button", { name: "Start Next Game" }).click();
  await expect(page.locator(".game-counter")).toHaveText("GAME 2");
  await expect(page.locator(".team-a .score")).toHaveText("00");
  await expect(page.locator(".team-b .score")).toHaveText("00");
  await page.goto("/connect");
  await expect(page.getByRole("status")).toContainText("Synchronized");
  await admin("matchAccess/match-101", null);
  await expect(page.getByRole("status")).toContainText(
    /denied|permission|access/i,
  );
});
