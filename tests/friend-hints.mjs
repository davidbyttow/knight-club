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
  await w.locator('[data-square="e2"]').click();
  await hint(w).click();
  const board = w.locator(".board");
  assert.equal(await board.getAttribute("aria-disabled"), "true");
  assert.equal(await board.locator(".target").count(), 0);
  await board
    .locator('[data-square="e2"]')
    .dragTo(board.locator('[data-square="e4"]'), { force: true });
  await board.locator('[data-square="d2"]').click({ force: true });
  await board.locator('[data-square="d4"]').click({ force: true });
  assert.equal((await get(w)).match.moves.length, 0);
  await post(w, request);
  const first = await choices(w);
  assert.equal(await board.getAttribute("aria-disabled"), "false");
  await refresh(b);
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
  assert.deepEqual((await get(w)).history.find((g) => g.id === id).hintsUsed, { w: 1, b: 1 });
  await refresh(d);
  assert.equal(
    await d.locator(".game-panel .result-hints").innerText(),
    "Hints used · " + game.w + " 1 · " + game.b + " 1",
  );
  assert.equal(await d.locator(".seat .hint-count").count(), 0);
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
  // Try to bypass the board from another tab during analysis.
  const search = white.request.post(url, { data: { action: "hint", id: daily.id, ply: 0 } });
  for (let i = 0; i < 40 && !(await get(white)).match.hintStarted; i++) await white.waitForTimeout(25);
  const move = { action: "move", id: daily.id, ply: 0, step: { from: "e2", to: "e4" } };
  await post(white, move, 409);
  await post(players[daily.b], { action: "give-time", id: daily.id });
  assert.equal((await search).status(), 200);
  const done = (await get(white)).match;
  assert.equal(done.hintStarted, undefined);
  assert.equal(done.moves.length, 0);
  assert.equal(done.hints.uses.length, 1);
  assert.equal(done.clock.w, 86410000);
  await post(white, move);
  await post(white, { action: "resign", id: daily.id });
  const history = (await get(white)).history;
  assert.deepEqual(history.find((g) => g.id === daily.id).hintsUsed, { w: 1, b: 0 });
  const recap = "Hints used · " + daily.w + " 1 · " + daily.b + " 0";
  for (const p of [d, j]) {
    await p.goto(root);
    await p.locator(".standings.mini").waitFor();
    assert.doesNotMatch(await p.locator(".standings.mini").innerText(), /hint/i);
    await button(p, "Leaderboard").click();
    const row = (name) =>
      p.locator(".standings .table-row").filter({ has: p.locator(".avatar." + name) });
    assert.doesNotMatch(await p.locator("main.stats").innerText(), /hint/i);
    await shot(p, p === d ? "hint-leaderboard" : "hint-leaderboard-small");
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.getByLabel("Leaderboard time control").selectOption("24h");
    await p.getByLabel("Rank players by").selectOption("time");
    assert.doesNotMatch(await p.locator(".ranked-time").innerText(), /hint/i);
    await row(daily.w).click();
    await p.locator(".stats-tabs").getByText("Friends").click();
    assert.doesNotMatch(await p.locator(".stats-totals").innerText(), /hint/i);
    assert.equal(await p.locator(".player-result .result-hints").first().innerText(), recap);
    if (p === j) await shot(p, "hint-profile");
    await p.locator("dialog [aria-label=Close]").click();
    await button(p, "History").click();
    const latest = p.locator(".record").first();
    assert.equal(await latest.locator(".result-hints").innerText(), recap);
    if (p === j) await shot(p, "history-recaps");
    await latest.click();
    assert.equal(await p.locator(".game-panel .result-hints").innerText(), recap);
    await button(p, "Previous").click();
    await p.locator(".hint-arrows .choice").first().waitFor();
    assert.ok((await p.locator(".hint-line").innerText()).startsWith(daily.w + " saw"));
    assert.equal(await p.locator(".game-panel .result-hints").innerText(), recap);
    if (p === j) await shot(p, "review-recap");
  }
  assert.deepEqual(errors, []);
  console.log(
    "Hint lock, non-move actions, per-player game counts, leaderboard filters and profile passed",
  );
} finally {
  await browser.close();
  for (const id of created) await db`delete from knight_club.matches where id=${id}`;
  await db.end();
}
