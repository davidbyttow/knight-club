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
const hint = (p) => p.locator("button.hint-count");
const arrow = (p) => p.locator(".hint-arrows .choice");
const trace = (p) => p.locator(".hint-arrows .played");
const count = async (p) =>
  (await p.locator(".seat .hint-count").allTextContents()).map((t) => Number(t.trim().slice(-1)));
const choices = async (p) => {
  await arrow(p).first().waitFor();
  const moves = await arrow(p).evaluateAll((els) => els.map((e) => e.dataset.move));
  assert.ok(moves.length >= 1 && moves.length <= 3);
  assert.deepEqual(moves, [...new Set(moves)].sort());
  const labels = await p.locator(".hint-line b").allTextContents();
  assert.equal(labels.length, moves.length);
  return { moves, labels };
};
try {
  const d = await sign("David");
  const j = await sign("Jason", true);
  const players = { David: d, Jason: j };
  for (const hints of [-1, 4, null, "2"]) {
    await post(d, { action: "challenge", opponent: "Jason", mode: "3+2", hints }, 400);
  }
  assert.equal(await button(d, "Off").getAttribute("aria-pressed"), "true");
  await button(d, "Jason").click();
  await button(d, "2").click();
  await button(d, "Challenge Jason").click();
  await button(d, "Share link").waitFor();
  const game = (await get(d)).match;
  const { id } = game;
  created.push(id);
  assert.deepEqual(game.hints, { limit: 2, uses: [] });
  await refresh(j);
  await button(j, "Accept challenge").waitFor();
  for (const p of [d, j]) assert.match(await p.locator(".invite-hints").innerText(), /2 hints each/);
  await shot(j, "pvp-invite");
  await button(j, "Accept challenge").tap();
  await refresh(d);
  const w = players[game.w],
    b = players[game.b];
  for (const p of [w, b]) {
    await hint(p).waitFor();
    assert.deepEqual(await count(p), [2, 2]);
    assert.equal(await hint(p).isEnabled(), p === w);
  }
  const request = { action: "hint", id, ply: 0 };
  await post(b, request, 409);
  await post(w, { ...request, ply: 1 }, 409);
  await hint(w).click();
  await post(w, request);
  await refresh(b);
  const first = await choices(w);
  assert.deepEqual(await choices(b), first);
  assert.deepEqual(await count(w), [2, 1]);
  assert.deepEqual(await count(b), [1, 2]);
  assert.ok(await hint(w).isDisabled());
  const saved = (await get(w)).match;
  assert.equal(saved.hints.uses.length, 1);
  assert.equal(saved.since, 0);
  await shot(j, "pvp-mobile");
  await shot(d, "pvp-desktop");
  const selected = first.moves[0];
  for (const sq of [selected.slice(0, 2), selected.slice(2, 4)])
    await w.locator('[data-square="' + sq + '"]').click();
  await trace(w).waitFor();
  await refresh(b);
  await trace(b).waitFor();
  for (const p of [w, b]) {
    assert.equal(await trace(p).count(), 1);
    assert.equal(await arrow(p).count(), 0);
  }
  await hint(b).click();
  const second = await choices(b);
  await refresh(w);
  assert.deepEqual(await choices(w), second);
  assert.deepEqual(await count(w), [1, 1]);
  await j.reload();
  assert.deepEqual(await choices(j), second);
  await j.setViewportSize({ width: 320, height: 750 });
  await shot(j, "pvp-small");
  assert.equal(await j.evaluate(() => document.documentElement.scrollWidth), 320);
  await button(d, "Previous").click();
  assert.deepEqual(await choices(d), first);
  assert.ok(await hint(d).isDisabled());
  await button(d, "Back to live").click();
  assert.deepEqual(await choices(d), second);
  await post(w, { action: "resign", id });
  await refresh(d);
  await button(d, "Rematch").click();
  await button(d, "Share link").waitFor();
  const next = (await get(d)).match;
  created.push(next.id);
  assert.notEqual(next.id, id);
  assert.deepEqual(next.hints, { limit: 2, uses: [] });
  await post(d, { action: "cancel", id: next.id });
  console.log(
    "Two live boards share Stockfish choices, counters, played arrows, review and fresh rematches",
  );
  const daily = (await post(d, { action: "challenge", opponent: "Jason", mode: "24h", hints: 1 }))
    .match;
  created.push(daily.id);
  await post(j, { action: "accept", id: daily.id });
  const white = players[daily.w];
  // Submit a move while the search is still running. Only the move should commit.
  const stale = white.request.post(url, { data: { action: "hint", id: daily.id, ply: 0 } });
  await new Promise((resolve) => setTimeout(resolve, 250));
  await post(white, { action: "move", id: daily.id, ply: 0, step: { from: "e2", to: "e4" } });
  assert.equal((await stale).status(), 409);
  assert.deepEqual((await get(white)).match.hints.uses, []);
  assert.deepEqual(errors, []);
  console.log("Daily moves stay responsive during analysis and never pay for stale hints");
} finally {
  await browser.close();
  for (const id of created) await db`delete from knight_club.matches where id=${id}`;
  await db.end();
}
