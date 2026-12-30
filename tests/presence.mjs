// Uses a local game database. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY
// on the local server and use a separate SESSION_SECRET for a test channel.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const port = process.env.PORT || "3000";
assert.match(port, /^\d+$/);
const root = "http://127.0.0.1:" + port;
assert.equal(new URL(process.env.DATABASE_URL).searchParams.get("host"), process.cwd() + "/.private");
const browser = await chromium.launch();
const errors = [];
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
async function sign(name, mobile = false) {
  const p = await browser.newPage(
    mobile
      ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1440, height: 900 } },
  );
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(root, { waitUntil: "networkidle" });
  for (const digit of process.env[name.toUpperCase() + "_CODE"]) await click(p, digit);
  await p.getByRole("button", { name: "Profile" }).waitFor();
  return p;
}
async function check(p, selector, player, status) {
  await p
    .locator(selector + " .avatar." + player + '[data-presence="' + status + '"]')
    .first()
    .waitFor();
  if (selector === ".choices") {
    const button = p.getByRole("button", { name: player, exact: true });
    assert.equal(await button.locator("small").textContent(), status);
  } else if (selector === ".seat") {
    const label = p.locator(".seat .board-status");
    assert.equal(await label.textContent(), status);
    assert.ok(await label.isVisible());
    assert.ok(await p.locator(".seat .turn-badge").isVisible());
  }
}
async function hide(p, hidden) {
  // Headless Chrome does not change visibility when switching tabs.
  await p.evaluate((value) => {
    Object.defineProperty(document, "hidden", { value, configurable: true });
    Object.defineProperty(document, "visibilityState", {
      value: value ? "hidden" : "visible",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}
try {
  const d = await sign("David");
  assert.ok(
    (await (await d.request.get(root + "/api/club")).json()).realtime,
    "Enable Realtime on the test server",
  );
  await check(d, ".choices", "Carlos", "Offline");
  const c = await sign("Carlos", true);
  await check(d, ".choices", "Carlos", "Online");
  await check(c, ".choices", "David", "Online");
  await check(c, ".choices", "Jason", "Offline");
  await check(d, ".mini", "Carlos", "Online");
  await check(d, ".profile-btn", "David", "Online");
  if (process.env.PRESENCE_SCREENSHOTS) {
    await d.locator(".new-game").screenshot({ path: ".private/presence-desktop.png" });
    await c.screenshot({ path: ".private/presence-mobile.png" });
  }
  console.log("Opponent cards, profile and standings updated");
  await hide(c, true);
  await check(d, ".choices", "Carlos", "Offline");
  await hide(c, false);
  await check(d, ".choices", "Carlos", "Online");
  const drop = Date.now();
  await c.context().setOffline(true);
  await c.locator(".choices .avatar[data-presence]").first().waitFor({ state: "detached" });
  // No leave event can be sent. Allow a few seconds beyond the 20s presence expiry.
  await d.locator('.choices .avatar.Carlos[data-presence="Offline"]').waitFor({ timeout: 24000 });
  console.log("Disconnected peer expired after", Math.round((Date.now() - drop) / 1000), "seconds");
  await c.context().setOffline(false);
  await check(d, ".choices", "Carlos", "Online");
  await check(c, ".choices", "David", "Online");
  console.log("Network loss and reconnect passed");
  const second = await sign("Carlos");
  await check(second, ".profile-btn", "Carlos", "Online");
  await hide(c, true);
  await second.waitForTimeout(600);
  await check(d, ".choices", "Carlos", "Online");
  await second.close();
  await check(d, ".choices", "Carlos", "Offline");
  await hide(c, false);
  await check(d, ".choices", "Carlos", "Online");
  await click(c, "Profile");
  await click(c, "Sign out");
  await check(d, ".choices", "Carlos", "Offline");
  console.log("Visibility, multiple devices, close and sign out passed");
  const j = await sign("Jason");
  await check(d, ".choices", "Jason", "Online");
  await click(d, "Challenge Carlos");
  await check(d, ".duel", "Carlos", "Offline");
  const player = await sign("Carlos", true);
  await check(d, ".duel", "Carlos", "Online");
  await click(player, "Accept challenge");
  await check(j, ".choices", "David", "In game");
  await check(j, ".choices", "Carlos", "In game");
  const challenge = j.getByRole("button", { name: "Challenge David", exact: true });
  assert.ok(await challenge.isEnabled(), "A player can accept another game while playing.");
  if (process.env.PRESENCE_SCREENSHOTS)
    await j.locator(".new-game").screenshot({ path: ".private/presence-playing.png" });
  await check(d, ".seat", "Carlos", "At board");
  await check(player, ".seat", "David", "At board");
  const { match } = await (await d.request.get(root + "/api/club")).json();
  if (process.env.PRESENCE_SCREENSHOTS) {
    await d.locator(".board-wrap").screenshot({ path: ".private/board-desktop.png" });
    await player.screenshot({ path: ".private/board-mobile.png" });
  }
  const resume = () => player.getByRole("button", { name: /^(Resume|Your move)$/ }).click();
  await click(player, "History");
  await check(d, ".seat", "Carlos", "Away");
  await check(j, ".choices", "Carlos", "In game");
  await resume();
  await check(d, ".seat", "Carlos", "At board");
  await click(player, "Profile");
  await check(d, ".seat", "Carlos", "Away");
  await click(player, "Close");
  await check(d, ".seat", "Carlos", "At board");
  await click(player, "Leaderboard");
  await check(d, ".seat", "Carlos", "Away");
  const otherBoard = await sign("Carlos");
  await check(d, ".seat", "Carlos", "At board");
  await hide(otherBoard, true);
  await check(d, ".seat", "Carlos", "Away");
  await otherBoard.close();
  await resume();
  await check(d, ".seat", "Carlos", "At board");
  await hide(player, true);
  await check(d, ".seat", "Carlos", "Offline");
  await hide(player, false);
  await check(d, ".seat", "Carlos", "At board");
  await click(d, "Flip board");
  await check(d, ".seat", "Carlos", "At board");
  console.log("On-screen game, switching views, profile, multiple devices and flipped board passed");
  await click(d, "Cancel game");
  await player.locator(".new-game").waitFor();
  const after = await (await d.request.get(root + "/api/club")).json();
  assert.equal(after.match, null);
  assert.ok(!after.history.some((game) => game.id === match.id));
  await check(j, ".choices", "David", "Online");
  await d.locator(".board-status").waitFor({ state: "detached" });
  assert.ok(await challenge.isEnabled());
  await click(j, "Leaderboard");
  await check(j, ".standings", "Carlos", "Online");
  await player.close();
  await check(j, ".standings", "Carlos", "Offline");
  assert.deepEqual(errors, []);
  console.log("Challenge, game availability, live board and leaderboard passed", match.id);
} finally {
  await browser.close();
}
