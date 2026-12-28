import assert from "node:assert/strict";
import { chromium } from "playwright";

// Use the real page and release ID. Simulate a deployment and club activity
// without creating a player session or sending a challenge.
const root = process.env.UPDATE_TEST_URL || "http://127.0.0.1:" + (process.env.PORT || "3000");
const browser = await chromium.launch();
async function test(mobile) {
  const page = await browser.newPage({
    serviceWorkers: "block",
    viewport: mobile ? { width: 375, height: 812 } : { width: 1440, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const tap = (el) => (mobile ? el.tap() : el.click());
  const prompt = page.getByRole("dialog", { name: "Update available" });
  const resume = () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      window.dispatchEvent(new Event("pageshow"));
    });
  const noPrompt = async () => {
    await page.waitForTimeout(2300);
    assert.equal(await prompt.count(), 0);
  };
  const response = await page.request.get(root + "/api/version");
  assert.match(response.headers()["cache-control"], /no-store/);
  const current = (await response.json()).version;
  assert.ok(current, "Start the server with KNIGHT_CLUB_BUILD_ID=local-v1");
  let latest = current,
    checks = 0,
    fail = false,
    hold,
    match = null;
  await page.route("**/api/club", (route) =>
    route.fulfill({
      json: { me: "David", match, playingElsewhere: [], history: [], now: Date.now() },
    }),
  );
  await page.route("**/api/version", async (route) => {
    checks++;
    if (hold) await hold;
    await route.fulfill({ status: fail ? 503 : 200, json: { version: latest } });
  });
  if (!mobile) await page.clock.install();
  await page.goto(root, { waitUntil: "networkidle" });
  let reloads = 0;
  page.on("load", () => reloads++);
  assert.equal(checks, 0);
  for (let i = 0; i < 4; i++) await tap(button("0"));
  await button("Profile").waitFor();
  await noPrompt();
  assert.ok(checks > 0);

  latest = "release-2";
  if (mobile) {
    for (const square of ["e2", "e4"]) await tap(page.locator('[data-square="' + square + '"]'));
    await resume();
    await noPrompt();
    await tap(button("Reset board"));
  } else {
    await resume();
  }
  await prompt.waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  if (process.env.UPDATE_SHOTS)
    await page.screenshot({ path: ".private/update-" + (mobile ? "phone" : "desktop") + ".png" });
  await tap(button("Later"));
  await resume();
  await noPrompt();

  if (mobile) {
    // A newer release is eligible immediately, even during the snooze.
    latest = "release-3";
    await resume();
    await prompt.waitFor();
    fail = true;
    await tap(button("Update"));
    await prompt.getByRole("alert").waitFor();
    fail = false;
    await Promise.all([page.waitForEvent("load"), tap(button("Update"))]);
    assert.equal(
      await page.evaluate(() => performance.getEntriesByType("navigation")[0].type),
      "reload",
    );
  } else {
    await page.clock.fastForward(31 * 60000);
    await prompt.waitFor();
    // A challenge arriving during the recheck takes priority over the reload.
    const gate = Promise.withResolvers();
    hold = gate.promise;
    await tap(button("Update"));
    await button("Checking…").waitFor();
    match = {
      id: "invite",
      creator: "Jason",
      w: "Jason",
      b: "David",
      status: "waiting",
      mode: "3+2",
      created: Date.now(),
      started: 0,
      since: 0,
      clock: { w: 180000, b: 180000 },
      moves: [],
      offer: null,
    };
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await button("Accept challenge").waitFor();
    gate.resolve();
    await noPrompt();
    match.status = "active";
    await tap(button("Accept challenge"));
    await button("Cancel game").waitFor();
    await noPrompt();
    match = null;
    await tap(button("Cancel game"));
    await prompt.waitFor();
    // A rollback between the prompt and the recheck should skip the reload.
    latest = current;
    await tap(button("Update"));
    await prompt.waitFor({ state: "hidden" });
    await button("Profile").waitFor();
  }
  assert.equal(reloads, mobile ? 1 : 0);
  assert.deepEqual(errors, []);
  await page.close();
}
try {
  await Promise.all([test(false), test(true)]);
  console.log("Desktop and mobile update checks passed.");
} finally {
  await browser.close();
}
