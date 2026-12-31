// Run the shipped worker without signing into a live account or reporting games.
import assert from "node:assert/strict";
import { chromium, devices, webkit } from "playwright";
const root = process.env.BOT_TEST_URL || "http://127.0.0.1:" + (process.env.PORT || 3000);

async function play(browserType, phone) {
  const browser = await browserType.launch();
  try {
    const page = await browser.newPage({
      ...(phone ? devices["iPhone 13"] : { viewport: { width: 1440, height: 920 } }),
      deviceScaleFactor: 1,
      serviceWorkers: "block",
    });
    const errors = [],
      reports = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.setDefaultTimeout(15000);
    await page.route("**/api/club*", (route) => {
      const req = route.request();
      if (req.method() === "POST" && req.postDataJSON().action === "bot-result")
        reports.push(req.postDataJSON());
      return route.fulfill({
        json: { me: "David", match: null, history: [], playingElsewhere: [], now: Date.now() },
      });
    });
    await page.addInitScript(() => {
      const WorkerBase = window.Worker;
      window.engineLog = [];
      window.Worker = class extends WorkerBase {
        constructor(url, options) {
          if (window.breakEngine) throw new Error("Engine unavailable");
          super(url, options);
          this.addEventListener("message", (e) => {
            if (typeof e.data === "string" && e.data.startsWith("bestmove "))
              window.engineLog.push(e.data);
          });
        }
        postMessage(command) {
          window.engineLog.push(command);
          super.postMessage(command);
        }
      };
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const tap = (el) => (phone ? el.tap() : el.click());
    const click = (name) => tap(button(name));
    const move = async (a, b) => {
      for (const sq of [a, b]) await tap(page.locator('[data-square="' + sq + '"]'));
    };
    const shot = async (el, mode) => {
      if (process.env.IM_SHOTS)
        await el.screenshot({ path: ".private/im-" + browserType.name() + "-" + mode + ".png" });
    };
    const myTurn = () => page.locator(".turn-badge.mine").waitFor();
    const resign = async () => {
      await click("Resign");
      await tap(page.locator("dialog .primary"));
      await button("Rematch").waitFor();
    };
    await page.goto(root, { waitUntil: "networkidle" });
    for (let i = 0; i < 4; i++) await click("0");
    await click("Bots");
    await tap(page.locator(".robots button:has(.IM)"));
    assert.match(await page.locator(".im-rating").innerText(), /International Master.*2000 Elo/);
    await click("1");
    if (phone) await click("3 + 2");
    if (process.env.IM_SHOTS) await page.waitForTimeout(250);
    await shot(page.locator(".new-game"), "picker");
    if (phone) {
      await page.setViewportSize({ width: 320, height: 720 });
      await shot(page.locator(".new-game"), "small");
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.setViewportSize({ width: 390, height: 844 });
    }
    await click("Play IM");
    await myTurn();
    if (!phone) {
      await page.evaluate(() => (window.breakEngine = true));
      await move("d2", "d4");
      await button("Retry").waitFor();
      await page.evaluate(() => (window.breakEngine = false));
      await click("Retry");
      await click("Undo");
      await myTurn();
      await page.waitForTimeout(1250);
      assert.equal(await page.locator(".notation button").count(), 0);
      await page.evaluate(() => (window.engineLog = []));
    }
    await move("e2", "e4");
    await page.locator(".notation button").nth(1).waitFor();
    await myTurn();
    await move("g1", "f3");
    await page.locator(".notation button").nth(3).waitFor();
    await myTurn();
    const { log, game } = await page.evaluate(() => ({
      log: window.engineLog,
      game: JSON.parse(sessionStorage.getItem("bot-game-v1-David")),
    }));
    assert.equal(game.b, "IM");
    assert.equal(log.filter((c) => c === "uci").length, 1);
    assert.ok(log.includes("setoption name UCI_LimitStrength value true"));
    assert.ok(log.includes("setoption name UCI_Elo value 2000"));
    assert.ok(!log.some((c) => c.includes("MultiPV")));
    const played = game.moves.map((m) => m.from + m.to + (m.promotion ?? ""));
    assert.deepEqual(
      log.filter((c) => c.startsWith("bestmove ")).map((c) => c.split(" ")[1]),
      [played[1], played[3]],
    );
    assert.ok(log.includes("position startpos moves " + played.slice(0, 3).join(" ")));
    await tap(page.locator("button.hint-count"));
    await page.locator(".hint-arrows .choice").first().waitFor();
    const hintLog = await page.evaluate((start) => window.engineLog.slice(start), log.length);
    assert.ok(hintLog.includes("setoption name MultiPV value 3"));
    assert.ok(!hintLog.some((cmd) => cmd.includes("UCI_Elo") || cmd.includes("LimitStrength")));
    await resign();
    await click("Rematch");
    await myTurn();
    assert.equal(await page.locator(".notation button").count(), 1);
    await resign();
    await page.waitForFunction(
      () => !Object.keys(localStorage).some((k) => k.startsWith("bot-result-")),
    );
    assert.deepEqual(
      reports.map((r) => [r.bot, r.white]),
      [
        ["IM", true],
        ["IM", false],
      ],
    );
    assert.deepEqual(
      reports.map((r) => r.hintsUsed),
      [
        { w: 1, b: 0 },
        { w: 0, b: 0 },
      ],
    );
    assert.deepEqual(errors, []);
    console.log(
      browserType.name(),
      "passed IM Elo configuration, legal engine replies, reuse, rematches and result reporting",
    );
  } finally {
    await browser.close();
  }
}
await play(chromium, false);
await play(webkit, true);
