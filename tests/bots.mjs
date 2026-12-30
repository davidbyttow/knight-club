// Run the built UI against an isolated club response. No real user signs in or gets a push.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const root = process.env.BOT_TEST_URL || "http://127.0.0.1:" + (process.env.PORT || 3000);
const browser = await chromium.launch();
const errors = [],
  actions = [];
let pending = null;
async function play(mobile) {
  const reports = new Set();
  const p = await browser.newPage({
    serviceWorkers: "block",
    viewport: mobile ? { width: 375, height: 812 } : { width: 1440, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.botReplies = [];
    window.fanfares = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.duration > 1) window.fanfares++;
      return start.apply(this, args);
    };
    const Native = window.Worker;
    window.Worker = class extends Native {
      constructor(...args) {
        super(...args);
        this.addEventListener("message", (e) => window.botReplies.push(e.data));
        this.addEventListener("error", () => window.botReplies.push(null));
      }
    };
  });
  await p.route("**/api/club", (route) => {
    if (route.request().method() === "POST") {
      const { action } = route.request().postDataJSON();
      if (action === "bot-result") {
        const report = route.request().postDataJSON();
        assert.equal(report.me, "David");
        assert.ok(report.reason);
        reports.add(report.id);
      } else actions.push(action);
      if (action === "cancel") pending = null;
    }
    return route.fulfill({
      json: { me: "David", match: pending, history: [], playingElsewhere: [], now: Date.now() },
    });
  });
  const button = (name) => p.getByRole("button", { name, exact: typeof name === "string" });
  const click = (name) => (mobile ? button(name).tap() : button(name).click());
  const sign = async () => {
    await p.goto(root, { waitUntil: "networkidle" });
    for (let i = 0; i < 4; i++) await click("0");
    await button("Profile").waitFor();
  };
  const move = async (a, b) => {
    for (const sq of [a, b]) {
      const square = p.locator('[data-square="' + sq + '"]');
      if (mobile) await square.tap();
      else await square.click();
    }
  };
  const finish = async () => {
    await click("Resign");
    await p.locator("dialog .primary").click();
    await button("Rematch").waitFor();
    assert.equal(await p.locator(".board.enabled").count(), 0);
  };
  const myTurn = () => p.locator(".turn-badge.mine").waitFor();
  await sign();
  assert.equal(await p.evaluate(() => window.botReplies.length), 0);
  await click("Bots");
  assert.equal(await p.locator(".robots button").count(), 3);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await click("Play Pip");
  await myTurn();
  assert.equal(await p.locator(".clock").count(), 0);
  await move("e2", "e4");
  await click("Undo");
  await p.waitForTimeout(750);
  assert.equal(await p.locator(".notation button").count(), 0);
  await move("d2", "d4");
  await p.locator(".notation button").nth(1).waitFor();
  await myTurn();
  assert.equal(await p.locator(".seat .robot[data-presence]").count(), 0);
  const san = await p.locator(".notation").innerText();
  await click("Previous");
  assert.ok(await button("Undo").isDisabled());
  assert.equal(await p.locator(".notation .current").textContent(), "d4");
  await click("Back to live");
  assert.ok(await button("Undo").isEnabled());
  assert.equal(await p.locator(".notation").innerText(), san);
  await sign();
  await myTurn();
  assert.equal(await p.locator(".notation").innerText(), san);
  pending = {
    id: "local-invite",
    status: "waiting",
    creator: "Jason",
    w: "Jason",
    b: "David",
    mode: "3+2",
    moves: [],
  };
  await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await click("Decline");
  await myTurn();
  assert.equal(await p.locator(".notation").innerText(), san);
  await click("Undo");
  await p.locator('[aria-label="d2 White pawn"]').waitFor();
  await finish();
  await click("Rematch");
  await p.locator(".notation .current").waitFor();
  await myTurn();
  assert.equal(await p.locator("[data-square]").first().getAttribute("data-square"), "h1");
  assert.ok(await button("Undo").isDisabled());
  await move("e7", "e5");
  await move("g8", "f6");
  await button("Cancel premove").waitFor();
  await p.locator(".notation button").nth(4).waitFor();
  await myTurn();
  assert.equal(await p.locator(".notation button").nth(3).textContent(), "Nf6");
  await finish();
  await click("New game");
  for (const [name, mode] of [
    ["Bolt", "3 + 2"],
    ["Nova", "5 + 3"],
  ]) {
    await click(new RegExp(name));
    await click("Black");
    await click(mode);
    await click("Play " + name);
    await myTurn();
    assert.equal(await p.locator(".clock").count(), 2);
    await p.locator(".seat:has(.turn-badge.mine) .clock.running").waitFor();
    assert.equal(await p.locator(".clock").first().textContent(), name === "Bolt" ? "3:02" : "5:03");
    assert.equal(await p.locator(".game-panel h1").textContent(), mode + " Blitz");
    assert.equal(await button("Undo").count(), 0);
    await move("e7", "e5");
    await p.locator(".notation button").nth(2).waitFor();
    await myTurn();
    await click("Flip board");
    await finish();
    await click("Previous");
    if (name === "Bolt") {
      await click("Rematch");
      await myTurn();
      await p.waitForTimeout(1250);
      assert.equal(await p.locator(".clock.running").count(), 0);
      assert.deepEqual(await p.locator(".clock").allTextContents(), ["3:00", "3:00"]);
      await move("d2", "d4");
      await p.locator(".seat:has(.turn-badge:not(.mine)) .clock.running").waitFor();
      assert.equal(await p.locator(".clock").last().textContent(), "3:02");
      await myTurn();
      await finish();
    }
    await click("New game");
  }
  const replies = await p.evaluate(() => window.botReplies);
  assert.equal(replies.length, 8);
  assert.equal(await p.evaluate(() => window.fanfares), 0, "no victory sound for losses");
  assert.ok(replies.every((s) => s?.from && s.to));
  await click("Friends");
  await button("Challenge Carlos").waitFor();

  // Restore a mate in one and play the winning move through the board.
  await p.evaluate(() => {
    sessionStorage.setItem(
      "bot-game-v1-David",
      JSON.stringify({
        id: "mate-in-one",
        bot: "Nova",
        me: "David",
        w: "Nova",
        b: "David",
        mode: "Untimed",
        status: "active",
        clock: { w: 0, b: 0 },
        since: Date.now(),
        winner: null,
        reason: null,
        moves: [
          { from: "f2", to: "f3", san: "f3" },
          { from: "e7", to: "e5", san: "e5" },
          { from: "g2", to: "g4", san: "g4" },
        ],
      }),
    );
  });
  await sign();
  await myTurn();
  if (!mobile) {
    await p.emulateMedia({ reducedMotion: "reduce" });
    await click("Mute sounds");
  }
  await move("d8", "h4");
  const win = p.locator(".victory");
  await win.waitFor();
  await p.waitForTimeout(600);
  assert.match(await win.innerText(), /You won!\s*Checkmate/);
  assert.equal(await p.evaluate(() => window.fanfares), mobile ? 1 : 0);
  assert.equal(await win.evaluate((el) => el.getAnimations({ subtree: true }).length > 0), mobile);
  if (process.env.VICTORY_SHOTS)
    await p.screenshot({ path: ".private/victory-" + (mobile ? "phone" : "reduced") + ".png" });
  if (mobile) await win.waitFor({ state: "detached" });
  await click("Previous");
  await win.waitFor({ state: "detached" });
  await click("End");
  await p.waitForTimeout(350);
  assert.equal(await win.count(), 0);
  assert.equal(await p.evaluate(() => window.fanfares), mobile ? 1 : 0);
  assert.equal(reports.size, 6);
  await p.close();
  console.log(
    (mobile ? "Phone" : "Desktop") +
      " passed bots, clocks, undo, refresh, interruptions, replay, rematch and victory",
  );
}
try {
  await play(false);
  await play(true);
  assert.deepEqual(errors, []);
  const run = ["login", "login", "cancel", "login"];
  assert.deepEqual(actions, [...run, ...run]);
} finally {
  await browser.close();
}
