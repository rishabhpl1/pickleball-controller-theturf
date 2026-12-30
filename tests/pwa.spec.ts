import { test, expect } from "@playwright/test";
test("installable manifest and static-only service worker", async ({
  page,
  request,
}) => {
  const manifest = await (await request.get("/manifest.json")).json();
  expect(manifest.display).toBe("standalone");
  for (const icon of manifest.icons)
    expect((await request.get(icon.src)).ok()).toBe(true);
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.evaluate(async () => {
    await fetch("/icon-192.png");
    await fetch("/connect");
  });
  const urls = await page.evaluate(async () => {
    const c = await caches.open("pickleball-static-v1");
    return (await c.keys()).map((r) => new URL(r.url).pathname);
  });
  expect(urls).toContain("/icon-192.png");
  expect(
    urls.every(
      (u) =>
        u.startsWith("/_next/static/") || /^\/icon-(192|512)\.png$/.test(u),
    ),
  ).toBe(true);
});
