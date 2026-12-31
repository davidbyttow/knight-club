// The real Stockfish worker and game UI, with club calls isolated from player data.
import assert from "node:assert/strict";
import { chromium, devices, webkit } from "playwright";

const root = process.env.BOT_TEST_URL || "http://127.0.0.1:" + (process.env.PORT || 3000);

async function run(engine, phone) {
  const browser = await engine.launch();
  try {
    const errors = [];
    const page = await browser.newPage({
      ...(phone ? devices["iPhone 13"] : { viewport: { width: 1440, height: 920 } }),
      deviceScaleFactor: 1,
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    let searches = 0;
    page.on("worker", (w) => {
      if (w.url().includes("stockfish")) searches++;
    });
    let me = "Jason";
    await page.route("**/api/club", (route) =>
      route.fulfill({
        json: { me, match: null, history: [], playingElsewhere: [], now: Date.now() },
      }),
    );
    const button = (name) => page.getByRole("button", { name, exact: true });
    const click = async (name) => (phone ? button(name).tap() : button(name).click());
    const sign = async () => {
      await page.goto(root, { waitUntil: "networkidle" });
      for (let i = 0; i < 4; i++) await click("0");
      await button("Profile").waitFor();
    };
    const shot = async (name) => {
      if (process.env.HINT_SHOTS)
        await page.screenshot({
          path: ".private/hint-" + (phone ? "phone" : "desktop") + "-" + name + ".png",
        });
    };
    const counters = page.locator(".seat .hint-count");
    const hint = page.locator("button.hint-count");
    const count = async () => (await counters.allTextContents()).map((t) => Number(t.trim().slice(-1)));
    const choices = page.locator(".hint-arrows .choice");
    const visibleMoves = async () => {
      await choices.first().waitFor();
      const moves = await choices.evaluateAll((els) => els.map((el) => el.dataset.move));
      assert.ok(moves.length >= 1 && moves.length <= 3);
      assert.deepEqual(moves, [...new Set(moves)].sort());
      const labels = page.locator(".hint-line b");
      assert.equal(await labels.count(), moves.length);
      for (const elements of [choices, labels]) {
        const styles = await elements.evaluateAll((els) =>
          els.map((el) => {
            const style = getComputedStyle(el);
            return [style.color, style.opacity, style.backgroundColor, style.fontWeight].join(" ");
          }),
        );
        assert.equal(new Set(styles).size, 1);
      }
      return moves;
    };
    const trace = page.locator(".hint-arrows .played");
    const square = (sq) => page.locator('[data-square="' + sq + '"]');
    const picker = page.getByRole("group", { name: "Hints per player" });
    await sign();
    await click("Bots");
    await button("Play Pip").waitFor();
    assert.ok(await picker.isVisible());
    me = "David";
    await sign();
    await picker.waitFor();
    assert.equal(await button("Off").getAttribute("aria-pressed"), "true");
    await click("Bots");
    assert.equal(await button("Off").getAttribute("aria-pressed"), "true");
    assert.equal(await picker.locator("button").count(), 4);
    await click("2");
    if (phone) await click("3 + 2");
    assert.equal(await button("2").getAttribute("aria-pressed"), "true");
    if (process.env.HINT_SHOTS) await page.waitForTimeout(200);
    await shot("picker");
    await click("Play Pip");
    await hint.waitFor();
    assert.deepEqual(await count(), [2, 2]);
    assert.equal(searches, 0);
    await hint.click();
    assert.ok(await hint.isDisabled());
    assert.equal(await page.locator(".board").getAttribute("aria-disabled"), "true");
    for (const sq of ["e2", "e4"]) {
      if (phone) await square(sq).tap({ force: true });
      else await square(sq).click({ force: true });
    }
    assert.equal(await square("e2").getAttribute("aria-label"), "e2 White pawn");
    const options = await visibleMoves();
    assert.equal(await page.locator(".board").getAttribute("aria-disabled"), "false");
    const selected = options.at(-1);
    assert.match(selected, /^[a-h][12][a-h][34]$/);
    assert.deepEqual(await count(), [2, 1]);
    assert.ok(await hint.isDisabled());
    await shot("choices");
    await click("Flip board");
    assert.ok(await page.locator(".hint-arrows > g").getAttribute("transform"));
    await click("Flip board");
    await sign();
    assert.deepEqual(await visibleMoves(), options);
    assert.deepEqual(await count(), [2, 1]);
    if (phone) {
      await square(selected.slice(0, 2)).tap();
      await square(selected.slice(2)).tap();
    } else {
      await square(selected.slice(0, 2)).dragTo(square(selected.slice(2)));
    }
    await trace.waitFor();
    assert.equal(await trace.getAttribute("data-move"), selected);
    assert.ok(await hint.isDisabled());
    const replies = await visibleMoves();
    assert.deepEqual(await count(), [1, 1]);
    await shot("bot");
    await page.locator(".turn-badge.mine").waitFor();
    assert.ok(replies.includes(await trace.getAttribute("data-move")));
    assert.equal(await choices.count(), 0);
    assert.ok(await hint.isEnabled());
    await shot("trace");
    await click("Previous");
    assert.ok(await hint.isDisabled());
    assert.deepEqual(await visibleMoves(), replies);
    await click("Back to live");
    await hint.click();
    await visibleMoves();
    assert.deepEqual(await count(), [1, 0]);
    assert.ok(await hint.isDisabled());
    if (!phone) {
      await click("Undo");
      assert.deepEqual(await visibleMoves(), options);
      assert.deepEqual(await count(), [1, 0]);
    }
    await click("Resign");
    await page.locator("dialog .primary").click();
    assert.equal(
      await page.locator(".game-panel .result-hints").innerText(),
      "Hints used · David 2 · Pip 1",
    );
    assert.equal(await counters.count(), 0);
    await shot("recap");
    await click("Rematch");
    await page.locator(".turn-badge.mine").waitFor();
    assert.deepEqual(await count(), [2, 2]);
    assert.ok(await hint.isEnabled());
    assert.equal(await trace.count(), 0);
    assert.equal(searches, 3);
    if (!phone) {
      // Simulate a missing engine and a move while the next search is pending.
      await page.evaluate(() => {
        const Native = window.Worker;
        let failed = false;
        window.Worker = class {
          constructor(url, options) {
            if (!String(url).includes("stockfish")) return new Native(url, options);
            if (!failed) {
              failed = true;
              throw new Error("Offline");
            }
            window.failSearch = () => this.onerror();
          }
          postMessage() {}
          terminate() {
            window.cancelled = true;
          }
        };
      });
      await hint.click();
      await page.getByText(/No hint spent/).waitFor();
      assert.equal(await page.locator(".board").getAttribute("aria-disabled"), "false");
      assert.deepEqual(await count(), [2, 2]);
      await hint.click();
      await page.getByText("Finding moves…").waitFor();
      await square("e7").dragTo(square("e5"), { force: true });
      await square("e7").press("Enter");
      await square("e5").press("Enter");
      assert.equal(await square("e7").getAttribute("aria-label"), "e7 Black pawn");
      assert.equal(await page.evaluate(() => !!window.cancelled), false);
      await page.evaluate(() => window.failSearch());
      await page.waitForFunction(() => window.cancelled);
      await page.getByText(/No hint spent/).waitFor();
      assert.deepEqual(await count(), [2, 2]);
      assert.equal(await page.locator(".hint-arrows").count(), 0);
      await square("e7").click();
      await square("e5").click();
      await page.locator('[aria-label="e5 Black pawn"]').waitFor();
    }
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      "passed real hint searches, both counters, shared arrows, flip, refresh, replay and rematch",
    );
  } finally {
    await browser.close();
  }
}

await run(chromium, false);
await run(webkit, true);
