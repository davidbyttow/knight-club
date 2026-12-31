// Recreate two opposite bishop moves and a knight sharing one destination.
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { chromium, devices, webkit } from "playwright";
import { startBot } from "../lib/bots.ts";
import { revealHints } from "../lib/hints.ts";

const root = process.env.BOT_TEST_URL || "http://127.0.0.1:" + (process.env.PORT || 3000);
const line =
  "e4 d5 d3 dxe4 dxe4 Qxd1+ Kxd1 Nf6 Nf3 Bg4 h3 Bxf3 gxf3 e6 a4 Bd6 a5 O-O Be2 c6 c3 Nh5 Nd2 Rd8 Nc4";
const board = new Chess();
const moves = line.split(" ").map((san) => {
  const { from, to } = board.move(san);
  return { from, to, san };
});
const distance = ([x, y], [u, v]) => Math.hypot(x - u, y - v);

// Measure the rendered paths in square widths, including all SVG transforms.
async function geometry(arrow) {
  return arrow.evaluate((el) => {
    const [shaft, head] = el.querySelectorAll("path");
    const square = (name) =>
      document.querySelector('[data-square="' + name + '"]').getBoundingClientRect();
    const relative = (path, rect) => {
      const p = path.getPointAtLength(0).matrixTransform(path.getScreenCTM());
      return [(p.x - rect.left) / rect.width - 0.5, (p.y - rect.top) / rect.height - 0.5];
    };
    return {
      start: relative(shaft, square(el.dataset.move.slice(0, 2))),
      tip: relative(head, square(el.dataset.move.slice(2, 4))),
    };
  });
}

for (const engine of [webkit, chromium]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      ...(engine === webkit ? devices["iPhone 13"] : { viewport: { width: 1440, height: 920 } }),
      deviceScaleFactor: 1,
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(8000);
    await page.route("**/api/club*", (route) =>
      route.fulfill({
        json: { me: "David", match: null, history: [], playingElsewhere: [], now: Date.now() },
      }),
    );
    const arrow = (move) => page.locator('.hint-arrows [data-move="' + move + '"]');
    const display = async (choices) => {
      await page.goto(root, { waitUntil: "networkidle" });
      const now = Date.now();
      const game = { ...startBot("David", "IM", "b", "3+2", now, 2), moves };
      await page.evaluate(
        (g) => sessionStorage.setItem("bot-game-v1-David", JSON.stringify(g)),
        revealHints(game, choices, now),
      );
      for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "0", exact: true }).click();
      await arrow(choices[0]).waitFor();
    };
    const measure = (...choices) => Promise.all(choices.map((move) => geometry(arrow(move))));
    await display(["h5f4", "h5f6", "h5g3"]);
    const [up, down] = await measure("h5f4", "h5f6");
    assert.ok(distance(up.start, down.start) > 0.25, "separate knight paths before the turn");
    await display(["d6c7", "d6f4", "h5f4"]);
    assert.deepEqual(await page.locator(".hint-line b").allTextContents(), ["Bc7+", "Bf4+", "Nf4"]);
    for (const side of ["black", "white"]) {
      if (process.env.HINT_SHOTS)
        await page.locator(".board").screenshot({
          animations: "disabled",
          path: ".private/arrows-" + engine.name() + "-" + side + ".png",
        });
      const arrows = await measure("d6c7", "d6f4", "h5f4");
      for (const { start, tip } of arrows) {
        assert.ok(Math.hypot(...start) > 0.3 && Math.hypot(...start) < 0.5, "start clear of piece");
        assert.ok(Math.hypot(...tip) < 0.4, "head inside destination");
      }
      const [back, forward, knight] = arrows;
      assert.ok(distance(back.start, forward.start) > 0.7, "separate opposite bishop paths");
      assert.ok(distance(forward.tip, knight.tip) > 0.35, "separate bishop and knight heads on f4");
      await page.getByRole("button", { name: "Flip board" }).click();
    }
    const before = await geometry(arrow("d6f4"));
    for (const sq of ["d6", "f4"]) await page.locator('[data-square="' + sq + '"]').click();
    const trace = page.locator('.hint-arrows .played[data-move="d6f4"]');
    await trace.waitFor();
    assert.deepEqual(await geometry(trace), before);
    console.log(engine.name(), "passed opposing and converging arrows, flip and played hint");
  } finally {
    await browser.close();
  }
}
