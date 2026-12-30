import { test, expect } from "@playwright/test";
test("manual score and touch serve persist without removed controls", async ({
  page,
}) => {
  await page.goto("/");
  for (const name of ["Next Server", "Undo"])
    await expect(page.getByRole("button", { name, exact: true })).toHaveCount(
      0,
    );
  for (const name of ["Serving team", "Server number", "Scoring mode"])
    await expect(page.getByLabel(name, { exact: true })).toHaveCount(0);
  await expect(
    page.getByText("Correct current game scores", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText(/Action history/)).toHaveCount(0);
  await expect(page.getByText("Your local match", { exact: true })).toHaveCount(
    0,
  );
  await expect(
    page.getByText("Keep your eyes on the game", { exact: true }),
  ).toHaveCount(0);
  const add = page.getByRole("button", {
    name: "Add one point to Player B1 & Player B2",
  });
  await add.dblclick();
  await expect(
    page.getByLabel("Player B1 & Player B2 score 1", { exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(310);
  await page
    .getByRole("button", {
      name: "Select Player B1 & Player B2 serve",
      exact: true,
    })
    .click();
  await expect(page.locator(".server-caption")).toHaveText(
    /Team B .* Server 1/,
  );
  await page.waitForTimeout(310);
  await page
    .getByRole("button", {
      name: "Select Player B1 & Player B2 serve",
      exact: true,
    })
    .click();
  await expect(page.locator(".server-caption")).toHaveText(
    /Team B .* Server 2/,
  );
  await page.reload();
  await expect(
    page.getByLabel("Player B1 & Player B2 score 1", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".server-caption")).toHaveText(
    /Team B .* Server 2/,
  );
});
test("game completion and next game survive refresh", async ({ page }) => {
  await page.goto("/setup");
  page.on("dialog", (dialog) => dialog.accept());
  await page
    .getByLabel("Points to win", { exact: true })
    .selectOption("custom");
  await page.getByLabel("Custom target").fill("1");
  await page.getByLabel("Win by", { exact: true }).selectOption("1");
  await page.getByRole("button", { name: "Start new match" }).click();
  await page
    .getByRole("button", { name: "Add one point to Player A1 & Player A2" })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Start Next Game" }).click();
  await expect(page.locator(".game-counter")).toHaveText("GAME 2 OF 3");
  await expect(
    page.getByLabel("Player A1 & Player A2 score 0", { exact: true }),
  ).toBeVisible();
});
for (const viewport of [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1440, height: 1000 },
])
  test(`responsive scoring ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(
      page.getByRole("button", {
        name: "Select Player A1 & Player A2 serve",
        exact: true,
      }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    for (const name of [
      "Add one point to Player A1 & Player A2",
      "Add one point to Player B1 & Player B2",
    ]) {
      const box = await page.getByRole("button", { name }).boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(48);
      expect(box!.height).toBeGreaterThanOrEqual(48);
      expect(box!.y + box!.height).toBeLessThan(viewport.height);
    }
  });

test("completed match has inline results, winning-point undo and restart actions", async ({
  page,
}) => {
  await page.goto("/setup");
  page.on("dialog", (d) => d.accept());
  await page.getByLabel("Best of").selectOption("1");
  await page
    .getByLabel("Points to win", { exact: true })
    .selectOption("custom");
  await page.getByLabel("Custom target").fill("1");
  await page.getByLabel("Win by", { exact: true }).selectOption("1");
  await page.getByRole("button", { name: "Start new match" }).click();
  const add = page.getByRole("button", {
    name: "Add one point to Player A1 & Player A2",
  });
  await add.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".completed-results")).toContainText(
    "won the match",
  );
  await page.waitForTimeout(310);
  await page.getByRole("button", { name: "Undo winning point" }).click();
  await expect(page.locator(".completed-results")).toHaveCount(0);
  await expect(page.locator(".team-a .score")).toHaveText("00");
  await expect(add).toBeEnabled();
  await page.waitForTimeout(310);
  await add.click();
  await page.getByRole("button", { name: "Restart with same team" }).click();
  await expect(page.locator(".team-a .score")).toHaveText("00");
  await expect(page.locator(".team-a .players")).toHaveText(
    "Player A1 & Player A2",
  );
  await page.waitForTimeout(310);
  await add.click();
  await page.getByRole("link", { name: "New match", exact: true }).click();
  await expect(page).toHaveURL(/setup\?new=1/);
});
