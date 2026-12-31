// All writes go to a private local database, including cleanup of just these games.
import { chromium } from "playwright";
import postgres from "postgres";
import assert from "node:assert/strict";

const port = process.env.PORT ?? "3000";
assert.match(port, /^\d+$/);
assert.equal(new URL(process.env.DATABASE_URL).searchParams.get("host"), process.cwd() + "/.private");
const root = "http://127.0.0.1:" + port;
const url = root + "/api/club";
const db = postgres({
  path: process.cwd() + "/.private/.s.PGSQL.55473",
  database: "postgres",
  username: process.env.USER,
});
const browser = await chromium.launch();
const button = (page, name) => page.getByRole("button", { name, exact: true }).first();
const errors = [];
const created = [];
const botIds = [];
const get = async (p) => (await p.request.get(url)).json();
const post = async (p, data, status = 200) => {
  const response = await p.request.post(url, { data });
  assert.equal(response.status(), status);
  return response.json();
};
async function sign(me, mobile = false) {
  const p = await browser.newPage({
    viewport: mobile ? { width: 375, height: 812 } : { width: 1440, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errors.push(e.message));
  const data = await post(p, { action: "login", code: process.env[me.toUpperCase() + "_CODE"] });
  assert.equal(data.me, me);
  assert.equal(data.matches.length, 0, "Use an idle local test database");
  await p.goto(root);
  await button(p, "Profile").waitFor();
  return p;
}
const refresh = async (p) => p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
const shot = async (p, name) => p.screenshot({ path: ".private/" + name + ".png" });
let initial;
let david;
try {
  const d = (david = await sign("David", true));
  const c = await sign("Carlos");
  const j = await sign("Jason");
  const first = await get(d);
  initial = first.avatars.David ?? "Fox";
  const icon = initial === "Knight" ? "Rocket" : "Knight";
  await post(d, { action: "avatar", avatar: "__proto__" }, 400);
  await button(d, "Profile").tap();
  await button(d, "Change avatar").tap();
  assert.equal(await d.locator(".avatar-grid button").count(), 25);
  await button(d, icon).tap();
  await shot(d, "avatar-picker");
  await button(d, "Save avatar").tap();
  await d.locator('.profile [data-avatar="' + icon + '"]').waitFor();
  await button(d, "Change avatar").tap();
  await button(d, "Bear").tap();
  await button(d, "Close").tap();
  await d.reload();
  await d.locator('.profile-btn [data-avatar="' + icon + '"]').waitFor();
  await refresh(c);
  await c.locator('.friends .David[data-avatar="' + icon + '"]').waitFor();
  assert.equal((await get(c)).avatars.Carlos, first.avatars.Carlos);
  console.log("25 avatars, cancel, persistence and cross-player sync passed");

  await button(c, "Bots").click();
  await button(c, "2").click();
  await button(c, "Play Pip").click();
  await c.locator("button.hint-count").click();
  await c.locator(".hint-arrows .choice").first().waitFor();
  if (first.realtime) await d.locator('.friends .Carlos[data-presence="Playing Pip"]').waitFor();
  const sent = c.waitForRequest(
    (r) => r.url() === url && r.method() === "POST" && r.postDataJSON().action === "bot-result",
  );
  await button(c, "Resign").click();
  await c.locator("dialog .primary").click();
  const reported = (await sent).postDataJSON();
  botIds.push(reported.id);
  assert.deepEqual(reported.hintsUsed, { w: 1, b: 0 });
  await post(c, reported);
  await post(d, reported, 400);
  const won = {
    ...reported,
    id: crypto.randomUUID(),
    bot: "Nova",
    white: false,
    hintsUsed: { w: 1, b: 2 },
    reason: "Checkmate",
    moves: "f2f3 e7e5 g2g4 d8h4",
  };
  botIds.push(won.id);
  await post(c, won);
  const im = { ...won, id: crypto.randomUUID(), bot: "IM", white: true, hintsUsed: null };
  botIds.push(im.id);
  await post(c, im);
  const latest = await get(d);
  assert.equal(latest.botResults.length, first.botResults.length + 3);
  assert.equal(latest.botResults.find((g) => g.id === im.id).winner, "IM");
  assert.equal(latest.history.length, first.history.length);
  await refresh(d);
  await button(d, "Leaderboard").tap();
  const stats = button(d, "View Carlos bot stats");
  await stats.waitFor();
  await stats.locator(":scope > span:last-child", { hasText: /\d+–\d+–\d+/ }).waitFor();
  assert.doesNotMatch(await d.locator(".bot-stats").innerText(), /hint/i);
  await stats.tap();
  await d.locator(".player-result", { hasText: "Nova · Hard" }).first().waitFor();
  await d.locator(".player-result", { hasText: "IM · Extra hard" }).first().waitFor();
  assert.match(await d.locator(".player-results").innerText(), /Win · 1–0/);
  assert.match(await d.locator(".player-results").innerText(), /Loss · 0–1/);
  assert.match(await d.locator(".player-results").innerText(), /Hints used · Carlos 2 · Nova 1/);
  assert.equal(await d.locator(".stats-totals strong").count(), 3);
  await shot(d, "bot-stats");
  await d.locator("dialog [aria-label=Close]").tap();
  await d.locator(".bot-stats").screenshot({ path: ".private/bot-stats-table.png" });
  await d.locator(".standings .Carlos").tap();
  await d.locator(".stats-tabs").getByText("Friends").tap();
  assert.equal(await d.locator(".player-result .robot").count(), 0);
  await shot(d, "friends-stats");
  await d.locator("dialog [aria-label=Close]").tap();
  await button(d, "Play").tap();
  await button(c, "New game").click();
  console.log(
    "Bot presence, result validation, deduplication, player filters and separate rankings passed",
  );

  await d.getByRole("button", { name: /24h.*per move/ }).tap();
  await button(d, "Challenge Carlos").tap();
  await button(d, "Share link").waitFor();
  const a = (await get(d)).match;
  assert.equal(a.mode, "24h");
  created.push(a.id);
  await button(d, "Games").tap();
  await button(d, "New game").tap();
  await button(d, "Jason").tap();
  await button(d, "Challenge Jason").tap();
  await button(d, "Share link").waitFor();
  const b = (await get(d)).matches.find((g) => g.mode === "3+2");
  created.push(b.id);
  await post(c, { action: "accept", id: a.id });
  assert.equal((await get(c)).match.status, "active");
  await post(j, { action: "move", id: a.id, step: { from: "e2", to: "e4" }, ply: 0 }, 409);
  await post(j, { action: "accept", id: b.id });
  await refresh(d);
  await d.locator(".game-panel h1", { hasText: "Blitz" }).waitFor();
  const second = (await post(c, { action: "challenge", opponent: "David", mode: "24h" })).match;
  created.push(second.id);
  assert.notEqual(second.w, a.w);
  await refresh(d);
  await d.locator(".games-count", { hasText: "3" }).waitFor();
  await d.locator(".game-panel h1", { hasText: "Blitz" }).waitFor();
  await button(d, "Games").tap();
  await d.locator(".game-row", { hasText: "Challenge" }).tap();
  await button(d, "Accept challenge").tap();
  await d.locator(".game-panel h1", { hasText: "24h per move" }).waitFor();
  const current = await get(d);
  assert.equal(current.matches.length, 3);
  assert.equal((await get(c)).matches.length, 2);
  assert.equal((await get(j)).matches.length, 1);
  const white = [a, second].find((g) => g.w === "David");
  const black = [a, second].find((g) => g.w === "Carlos");
  await post(c, { action: "move", id: black.id, ply: 0, step: { from: "d2", to: "d4" } });
  await d.goto(root + "/?match=" + white.id);
  await d.locator(".turn-badge.mine").waitFor();
  assert.equal(await d.locator(".notation button").count(), 0);
  assert.equal(await d.locator(".bell-count").textContent(), String(2 + Number(b.w === "David")));
  await d.locator('[data-square="e2"]').tap();
  await d.locator('[data-square="e4"].target').tap();
  await d.locator(".clock.running").waitFor();
  const after = await get(d);
  assert.equal(after.matches.find((g) => g.id === black.id).moves[0].san, "d4");
  assert.equal(after.matches.find((g) => g.id === white.id).moves[0].san, "e4");
  assert.equal(after.matches.find((g) => g.id === b.id).moves.length, 0);
  await shot(d, "daily-board");
  await button(d, "Games").tap();
  assert.equal(await d.locator(".game-row").count(), 3);
  assert.equal(await d.locator(".game-row").first().getAttribute("data-attention"), "true");
  await shot(d, "ongoing");
  await d.locator(".game-row", { hasText: "d4" }).tap();
  await d.locator('[aria-label="d4 White pawn"]').waitFor();
  await d.evaluate(
    (id) =>
      navigator.serviceWorker.dispatchEvent(
        new MessageEvent("message", { data: { type: "open-game", id } }),
      ),
    white.id,
  );
  await d.locator('[aria-label="e4 White pawn"]').waitFor();
  await post(c, { action: "resign", id: white.id });
  await refresh(d);
  await button(d, "Rematch").waitFor();
  assert.equal((await get(d)).matches.length, 2);
  await button(d, "Games").tap();
  await d.locator(".game-row", { hasText: "Jason" }).tap();
  await button(d, "Cancel game").tap();
  await d.locator(".new-game").waitFor();
  assert.equal((await get(d)).matches[0].id, black.id);
  assert.deepEqual(errors, []);
  console.log(
    "Concurrent daily boards, blitz, action counts, links, alert taps and isolated results passed",
  );
} finally {
  if (initial) await post(david, { action: "avatar", avatar: initial });
  await browser.close();
  for (const id of created) await db`delete from knight_club.matches where id=${id}`;
  for (const id of botIds)
    await db`delete from knight_club.bot_results where player='Carlos' and id=${id}`;
  await db.end();
}
