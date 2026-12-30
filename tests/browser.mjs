import { chromium } from "playwright";
import assert from "node:assert/strict";
// Only run against the local database. The test plays a real game.
const url = "http://127.0.0.1:" + (process.env.PORT || "3000");
assert.match(process.env.PORT || "3000", /^\d+$/);
assert.equal(new URL(process.env.DATABASE_URL).searchParams.get("host"), process.cwd() + "/.private");
const browser = await chromium.launch();
const pages = [],
  errors = [];
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const button = (p, name) => p.getByRole("button", { name, exact: true }).first();
async function shot(page, name) {
  await page.screenshot({ path: ".private/" + name + ".png", fullPage: true });
}
async function sign(player, link = url, mobile = false) {
  const ctx = await browser.newContext({
    viewport: mobile ? { width: 393, height: 852 } : { width: 1440, height: 900 },
    hasTouch: mobile,
    isMobile: mobile,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(13000);
  p.on("pageerror", (e) => {
    console.log("ERROR", e.message);
    errors.push(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") console.log("console", m.text().slice(0, 160));
  });
  p.on("response", async (r) => {
    if (r.url().includes("/api/club") && r.status() !== 200)
      console.log("API", r.status(), (await r.text()).slice(0, 145));
  });
  p.on("websocket", (ws) => {
    ws.on("framereceived", (m) => {
      if (String(m.payload).includes('"refresh"')) console.log(player, "realtime");
    });
  });
  await p.addInitScript(() => {
    window.played = [];
    window.fanfares = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.duration > 1) window.fanfares++;
      else if (this.buffer)
        window.played.push(Math.max(...this.buffer.getChannelData(0).map(Math.abs)));
      return start.apply(this, args);
    };
  });
  pages.push(p);
  await p.goto(link);
  await p.waitForTimeout(650);
  for (const n of process.env[player + "_CODE"]) await button(p, n)[mobile ? "tap" : "click"]();
  await button(p, "Profile").waitFor();
  return p;
}
async function move(p, a, b, drag = false) {
  const from = p.locator('[data-square="' + a + '"]'),
    dest = p.locator('[data-square="' + b + '"]');
  const name = await from.getAttribute("aria-label");
  if (drag) {
    const s = await from.boundingBox(),
      e = await dest.boundingBox();
    await p.mouse.move(s.x + s.width / 2, s.y + s.height / 2);
    await p.mouse.down();
    await p.mouse.move(e.x + e.width / 2, e.y + e.height / 2, { steps: 8 });
    await shot(p, "drag");
    await p.mouse.up();
  } else {
    await from.click();
    await p.locator('[data-square="' + b + '"].target, [data-square="' + b + '"].capture').waitFor();
    await dest.click();
  }
  await p.locator('[aria-label="' + b + " " + name.slice(3) + '"]').waitFor();
  await pause(300);
  console.log(a, b, "ok");
}
try {
  const d = await sign("DAVID");
  await button(d, "Challenge Carlos").waitFor();
  await move(d, "e2", "e4", true);
  await move(d, "a7", "a6");
  await move(d, "e4", "e5");
  await move(d, "d7", "d5");
  await move(d, "e5", "d6"); // En passant lands on an empty square.
  const practice = await d.evaluate(() => window.played);
  assert.equal(practice.length, 5);
  assert.ok(practice[4] > 2 * practice[0] && practice[4] < 1);
  await button(d, "Mute sounds").click();
  await move(d, "e7", "e6");
  assert.equal(await d.evaluate(() => window.played.length), 5);
  await button(d, "Enable sounds").click();
  await d.evaluate(() => {
    window.played = [];
  });
  await button(d, "Reset board").click();
  await d.getByRole("button", { name: /5 min/ }).click();
  await button(d, "Challenge Carlos").click();
  await button(d, "Copy link").click();
  const link = await d.evaluate(() => navigator.clipboard.readText());
  assert.ok(link.startsWith(url + "/?match="));
  await shot(d, "invite");
  const c = await sign("CARLOS", link, true);
  await shot(c, "join");
  await button(c, "Accept challenge").tap();
  await Promise.all([button(c, "Cancel game").waitFor(), button(d, "Cancel game").waitFor()]);
  const state = await (await d.request.get(url + "/api/club")).json();
  assert.equal(state.match.started, 0);
  assert.equal(state.match.since, 0);
  console.log("active", state.match.status, state.match.mode, state.match.w);

  const [white, black] = state.match.w === "David" ? [d, c] : [c, d];
  const assertTurn = async (active, other) => {
    await active.locator(".turn-badge.mine").waitFor();
    await other.locator(".turn-badge:not(.mine)").waitFor();
    await active.waitForFunction(() => document.title.startsWith("Your move"));
    assert.match(await other.title(), /to move · Knight Club/);
  };
  await assertTurn(white, black);
  await pause(1300);
  for (const p of [white, black]) {
    assert.deepEqual(await p.locator(".clock").allTextContents(), ["5:00", "5:00"]);
    assert.equal(await p.locator(".clock.running").count(), 0);
    assert.equal(await button(p, "Resign").count(), 0);
  }
  await shot(c, "firstmove");
  await button(black, "History").click();
  await move(white, "e2", "e4");
  await button(black, "Your move").click();
  await assertTurn(black, white);
  const opened = (await (await d.request.get(url + "/api/club")).json()).match;
  assert.ok(opened.started >= state.now + 1000);
  assert.equal(opened.started, opened.since);
  assert.equal(opened.clock.w, 303000);
  await button(white, "Offer draw").waitFor();
  await black.locator(".seat:has(.turn-badge.mine) .clock.running").waitFor();
  assert.equal(await button(black, "Request takeback").count(), 0);
  await button(white, "Request takeback").click();
  await button(black, "Decline takeback").waitFor();
  await button(white, "Quick chat").click();
  await button(white, "Mistap").click();
  await black.locator(".chat-bubble", { hasText: "Mistap" }).waitFor();
  await shot(c, "takeback");
  await shot(d, "takeback-desktop");
  await button(black, "Quick chat").click();
  await shot(black, "quick-chat");
  await button(black, "Lmao").click();
  await white.locator(".chat-bubble", { hasText: "Lmao" }).waitFor();
  await button(black, "Decline takeback").click();
  await white.getByText("Takeback declined").waitFor();
  await button(white, "Request takeback").click();
  await button(black, "Accept takeback").waitFor();
  await button(white, "Withdraw").click();
  await button(black, "Accept takeback").waitFor({ state: "detached" });
  await button(white, "Request takeback").click();
  await button(black, "Accept takeback").waitFor();
  // A burst of taps must count even when the first write hasn't returned.
  await button(black, "Give " + state.match.w + " 10 seconds").evaluate((el) => {
    el.click();
    el.click();
    el.click();
  });
  await white.locator(".clock", { hasText: "5:33" }).waitFor();
  await white.locator(".gift-flash", { hasText: "+30s" }).waitFor();
  await black.locator(".clock", { hasText: "5:33" }).waitFor();
  await shot(c, "time-gift");
  await button(black, "Accept takeback").click();
  await assertTurn(white, black);
  for (const p of [white, black]) {
    await p.locator('[aria-label="e2 White pawn"]').waitFor();
    assert.equal(await p.locator(".notation button, .clock.running").count(), 0);
    assert.deepEqual((await p.locator(".clock").allTextContents()).sort(), ["5:00", "5:30"]);
    await p.evaluate(() => {
      window.played = [];
    });
  }
  await move(white, "e2", "e4");
  await assertTurn(black, white);
  await button(white, "Request takeback").click();
  await button(black, "Accept takeback").waitFor();
  console.log("Live chat, three clock gifts, decline, withdrawal and approved takeback passed");
  await white.evaluate(() =>
    Object.defineProperty(document, "hidden", { value: true, configurable: true }),
  );
  await move(black, "e7", "e5", true);
  await assertTurn(white, black);
  for (const p of [white, black]) assert.equal(await p.locator(".takeback").count(), 0);
  await white.evaluate(() => delete document.hidden);
  await white.locator(".seat:has(.turn-badge.mine) .clock.running").waitFor();
  await button(white, "Previous").click();
  await white.locator('[aria-label="e7 Black pawn"]').waitFor();
  await black.locator('[aria-label="e5 Black pawn"]').waitFor();
  await assertTurn(white, black);
  await button(white, "Back to live").click();
  await white.locator('[aria-label="e5 Black pawn"]').waitFor();
  await shot(d, "playing");
  await shot(c, "mobileplay");
  await black.locator('[data-square="b8"]').click();
  await black.locator('[data-square="c6"]').click();
  await button(black, "Cancel premove").waitFor();
  assert.equal(await black.evaluate(() => window.played.length), 2, "queuing is silent");
  await move(white, "d1", "h5");
  await white.locator('[aria-label="c6 Black knight"]').waitFor();
  await assertTurn(white, black);
  await move(white, "f1", "c4");
  await assertTurn(black, white);
  await white.locator('[data-square="h5"]').click();
  await white.locator('[data-square="f7"]').click();
  await button(white, "Cancel premove").waitFor();
  await move(black, "g8", "f6");
  // White's queued Qxf7# should end the game on both devices.
  await Promise.all([button(d, "Rematch").waitFor(), button(c, "Rematch").waitFor()]);
  await white.getByText("You won!", { exact: true }).waitFor();
  await white.waitForFunction(() => window.fanfares === 1);
  await pause(550);
  await shot(white, "victory");
  assert.equal(await black.locator(".victory").count(), 0);
  assert.equal(await black.evaluate(() => window.fanfares), 0);
  for (const p of [d, c]) {
    assert.equal(await p.locator(".give-time, .chat-trigger, .request-takeback").count(), 0);
    assert.match(await p.locator(".seat:has(.winner-badge)").innerText(), new RegExp(state.match.w));
    assert.equal(await p.locator(".turn-badge").count(), 0);
    assert.equal(await p.title(), "Knight Club");
    const sounds = await p.evaluate(() => window.played);
    assert.equal(sounds.length, 7, "exactly one sound per move");
    assert.ok(sounds[6] > 2 * sounds[0], "checkmating capture clicks on both boards");
  }
  await shot(c, "end");
  await button(c, "Previous").tap();
  await c.locator('[aria-label="h5 White queen"]').waitFor();
  await button(d, "Leaderboard").click();
  assert.equal(await d.locator(".standings .table-row:not(.labels)").count(), 5);
  assert.equal(await d.locator(".pair").count(), 10);
  assert.equal(await d.locator(".pair .avatar.Keagan").count(), 4);
  await d.getByLabel("Rank players by").selectOption("time");
  await d.getByText("Fastest win", { exact: true }).last().waitFor();
  await shot(d, "scores");
  await button(d, "History").click();
  await shot(d, "history");
  await d.locator(".record").first().click();
  await button(d, "Back to history").waitFor();
  assert.equal(await d.locator(".victory").count(), 0);
  await button(d, "Back to history").click();
  await button(c, "Rematch").tap();
  await button(d, "Decline").waitFor();
  await button(c, "Cancel challenge").tap();
  await button(d, "Challenge Carlos").waitFor();
  await button(d, "Jason").click();
  await button(d, "Challenge Jason").click();
  const j = await sign("JASON", url, true);
  await button(j, "Decline").tap();
  await button(d, "Challenge Carlos").waitFor();
  const b = await sign("BRIAN", url, true);
  await b.locator(".profile-btn .avatar.Brian").waitFor();
  const k = await sign("KEAGAN", url, true);
  await k.locator(".profile-btn .avatar.Keagan").waitFor();
  const fullName = (id) => [id, process.env[id.toUpperCase() + "_SURNAME"]].filter(Boolean).join(" ");
  for (const id of ["David", "Jason", "Carlos", "Brian", "Keagan"]) {
    const row = k.locator(".standings .table-row").filter({ has: k.locator(".avatar." + id) });
    assert.equal(await row.locator(".player-name").textContent(), fullName(id));
  }
  await shot(k, "keagan-lobby");
  for (const page of [b, d, j, c, k]) {
    await page.locator(".friends").waitFor();
    const choices = await page
      .locator(".friends button")
      .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().top));
    assert.equal(choices.length, 4);
    assert.equal(new Set(choices).size, 2);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await shot(b, "brian-lobby");
  await button(d, "Brian").click();
  await shot(d, "brian-challenge");
  await button(d, "Challenge Brian").click();
  await button(b, "Accept challenge").tap();
  await button(b, "Cancel game").waitFor();
  await j.locator('.friends .avatar.Brian[data-presence="In game"]').waitFor();
  await button(j, "Carlos").tap();
  await button(j, "Challenge Carlos").tap();
  await button(c, "Accept challenge").tap();
  await button(c, "Cancel game").waitFor();
  // Two pairs can play simultaneously. Neither pair gets the other's board.
  for (const [page, opponent, others] of [
    [b, "David", ["Carlos", "Jason"]],
    [d, "Brian", ["Carlos", "Jason"]],
    [c, "Jason", ["Brian", "David"]],
    [j, "Carlos", ["Brian", "David"]],
  ]) {
    await page.locator(".seat .avatar." + opponent).waitFor();
    const state = await (await page.request.get(url + "/api/club")).json();
    assert.deepEqual(state.playingElsewhere.sort(), others);
    assert.ok([state.match.w, state.match.b].includes(opponent));
  }
  await button(b, "Cancel game").tap();
  await button(c, "Cancel game").tap();
  await button(b, "Challenge David").tap();
  await button(d, "Decline").click();
  await button(b, "Challenge David").waitFor();
  await button(k, "Jason").tap();
  await button(k, "Challenge Jason").tap();
  await button(j, "Accept challenge").tap();
  await k.locator(".seat .avatar.Jason").waitFor();
  await button(k, "Cancel game").tap();
  await button(j, "Keagan").tap();
  await button(j, "Challenge Keagan").tap();
  await button(k, "Decline").tap();
  await button(j, "Challenge David").waitFor();
  console.log("Five-player lobby, display names, ten pairings and simultaneous games passed");
  await button(j, "Profile").tap();
  await button(j, "Sign out").tap();
  await button(j, "0").waitFor();
  assert.equal(errors.length, 0);
  console.log("all browser scenarios passed");
} catch (e) {
  console.log(e.message.slice(0, 950));
  for (let i = 0; i < pages.length; i++) await shot(pages[i], "err" + i);
  process.exitCode = 1;
} finally {
  await browser.close();
}
