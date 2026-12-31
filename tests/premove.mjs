// Only the browser and chessboard are real here. Feed the app controlled
// replies so tests never sign in, start a live match or send notifications.
import { chromium } from "playwright";
import { Chess } from "chess.js";
import assert from "node:assert/strict";
const root = process.env.PREMOVE_TEST_URL || "http://127.0.0.1:" + (process.env.PORT || "3000");
const browser = await chromium.launch();
const errors = [];
async function test(mobile) {
  const page = await browser.newPage({
    serviceWorkers: "block",
    viewport: mobile ? { width: 375, height: 812 } : { width: 1440, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const square = (sq) => page.locator('[data-square="' + sq + '"]');
  const tap = async (el) => (mobile ? el.tap() : el.click());
  const move = async (from, to) => {
    await tap(square(from));
    await tap(square(to));
  };
  const cancel = button("Cancel premove");
  const at = async (sq) => {
    const { x, y, width, height } = await square(sq).boundingBox();
    return [x + width / 2, y + height / 2];
  };
  const refresh = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const waitMine = () => page.locator(".turn-badge.mine").waitFor();
  const waitRival = () => page.locator(".turn-badge:not(.mine)").waitFor();
  const posted = [];
  let board, game, hold;
  function play(step) {
    const { from, to, san, promotion } = board.move(step);
    game.moves.push({ from, to, san, promotion });
    game.since = Date.now();
    if (game.moves.length === 1) game.started = game.since;
  }
  function start(id, white, ...moves) {
    board = new Chess();
    game = {
      id,
      creator: "David",
      w: white ? "David" : "Carlos",
      b: white ? "Carlos" : "David",
      status: "active",
      mode: "3+2",
      created: Date.now(),
      started: 0,
      since: 0,
      clock: { w: 180000, b: 180000 },
      moves: [],
      offer: null,
    };
    moves.forEach(play);
  }
  await page.route("**/api/club", async (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const cmd = req.postDataJSON();
      if (cmd.action === "move") {
        posted.push(cmd);
        if (hold) await hold;
        assert.equal(cmd.id, game.id);
        assert.equal(cmd.ply, game.moves.length);
        assert.equal(game[board.turn()], "David");
        play(cmd.step);
      } else assert.ok(["login", "seen-turn"].includes(cmd.action));
    }
    await route.fulfill({
      json: { me: "David", match: game, playingElsewhere: [], history: [], now: Date.now() },
    });
  });
  start("opening", false);
  await page.goto(root, { waitUntil: "networkidle" });
  for (let i = 0; i < 4; i++) await tap(button("0"));
  await waitRival();
  assert.equal(await page.locator(".clock.running").count(), 0);
  await button("Cancel game").waitFor();
  await move("e7", "e5");
  await cancel.waitFor();
  assert.equal(await page.locator(".premove").count(), 2);
  assert.equal(await page.locator(".notation button").count(), 0);
  assert.deepEqual(await page.locator(".clock").allTextContents(), ["3:00", "3:00"]);
  assert.equal(posted.length, 0);
  if (process.env.PREMOVE_SHOTS)
    await page.screenshot({ path: ".private/premove-" + (mobile ? "phone" : "desktop") + ".png" });
  await tap(cancel);
  await move("b8", "c6");
  await cancel.waitFor();
  await tap(square("a4"));
  await cancel.waitFor({ state: "detached" });
  if (!mobile) {
    await move("e7", "e5");
    await page.keyboard.press("Escape");
    await cancel.waitFor({ state: "detached" });
    await move("e7", "e5");
    await square("g8").click({ button: "right" });
    await cancel.waitFor({ state: "detached" });
    await page.mouse.move(...(await at("g8")));
    await page.mouse.down();
    await page.mouse.move(...(await at("f6")), { steps: 8 });
    await page.mouse.up();
  } else await move("g8", "f6");
  await cancel.waitFor();
  await tap(button("Flip board"));
  await refresh();
  assert.equal(await page.locator(".premove").count(), 2);
  play("e4");
  await refresh();
  await page.locator('[aria-label="f6 Black knight"]').waitFor();
  await page.locator(".notation button").nth(1).waitFor();
  await page.locator(".clock.running").waitFor();
  assert.equal(await button("Cancel game").count(), 0);
  assert.equal(posted.length, 1);
  assert.deepEqual(posted[0].step, { from: "g8", to: "f6" });
  await cancel.waitFor({ state: "detached" });
  await move("f6", "e4");
  await cancel.waitFor();
  await move("e7", "e6");
  assert.match(await cancel.innerText(), /e7.*e6/);
  play("e5");
  await refresh();
  await page.locator(".notation button").nth(3).waitFor();
  assert.equal(posted.length, 2);
  assert.equal(board.history().at(-1), "e6");
  start("recapture", true, "e4", "d5", "Nc3");
  await refresh();
  await page.locator('[aria-label="c3 White knight"]').waitFor();
  await move("c3", "e4");
  await cancel.waitFor();
  play("Nf6");
  await refresh();
  await waitMine();
  await cancel.waitFor({ state: "detached" });
  assert.equal(posted.length, 2);
  start("legal-recapture", true, "e4", "d5", "Nc3");
  await refresh();
  await waitRival();
  await move("c3", "e4");
  await cancel.waitFor();
  play("dxe4");
  await refresh();
  await page.locator(".notation button").nth(4).waitFor();
  assert.equal(board.history().at(-1), "Nxe4");
  start("slow-save", true);
  await refresh();
  await waitMine();
  let save;
  hold = new Promise((resolve) => (save = resolve));
  await move("e2", "e4");
  await page.locator('[aria-label="e4 White pawn"]').waitFor();
  await move("g1", "f3");
  await cancel.waitFor();
  save();
  hold = null;
  await waitRival();
  play("e5");
  await refresh();
  await page.locator(".notation button").nth(2).waitFor();
  assert.equal(board.history().at(-1), "Nf3");
  assert.equal(posted.length, 5);
  // A reply between pointer-down and release should complete as a normal move.
  if (!mobile) {
    await page.mouse.move(...(await at("b1")));
    await page.mouse.down();
    await page.mouse.move(...(await at("c3")), { steps: 6 });
    play("Nc6");
    await refresh();
    await waitMine();
    await page.mouse.up();
    await page.locator(".notation button").nth(4).waitFor();
    assert.equal(board.history().at(-1), "Nc3");
    assert.equal(posted.length, 6);
  }
  const count = posted.length;
  start("other-device", false);
  await refresh();
  await page.locator(".notation .empty").waitFor();
  await move("g8", "f6");
  await cancel.waitFor();
  for (const step of ["e4", "e5", "d4"]) play(step);
  await refresh();
  await waitMine();
  await cancel.waitFor({ state: "detached" });
  assert.equal(posted.length, count);
  start("promotion", true, "a4", "h5", "a5", "h4", "a6", "h3", "axb7");
  await refresh();
  await page.locator('[aria-label="b7 White pawn"]').waitFor();
  await move("b7", "a8");
  await tap(button("knight"));
  await cancel.waitFor();
  play("hxg2");
  await refresh();
  await page.locator(".notation button").nth(8).waitFor();
  assert.equal(board.history().at(-1), "bxa8=N");
  assert.equal(posted.length, count + 1);
  start("browse", true, "e4", "e5", "Nf3");
  await refresh();
  await page.locator('[aria-label="f3 White knight"]').waitFor();
  const previous = button("Previous"),
    next = button("Next"),
    live = button("Back to live");
  assert.ok(await next.isDisabled());
  await tap(previous);
  await page.locator('[aria-label="g1 White knight"]').waitFor();
  assert.equal(await page.locator(".square.arrived").getAttribute("data-square"), "g1");
  assert.deepEqual(
    await page
      .locator(".square.marked")
      .evaluateAll((squares) => squares.map((square) => square.dataset.square).sort()),
    ["e5", "e7"],
  );
  assert.equal(await page.locator(".notation .current").textContent(), "e5");
  assert.equal(await page.locator(".board.enabled").count(), 0);
  const clock = await page.locator(".clock.running").textContent();
  await page.waitForFunction((t) => document.querySelector(".clock.running")?.textContent !== t, clock);
  play("Nc6");
  await refresh();
  await waitMine();
  assert.equal(await page.locator(".notation .current").textContent(), "e5");
  // Deliberately send input to the read-only board as the live turn changes.
  assert.ok(await page.locator(".board").isDisabled());
  for (const sq of ["b1", "c3"]) {
    if (mobile) await square(sq).tap({ force: true });
    else await square(sq).click({ force: true });
  }
  assert.equal(await page.locator(".board .premove").count(), 0);
  assert.equal(posted.length, count + 1);
  if (process.env.PREMOVE_SHOTS)
    await page.screenshot({ path: ".private/review-" + (mobile ? "phone" : "desktop") + ".png" });
  await tap(next);
  assert.equal(await page.locator(".notation .current").textContent(), "Nf3");
  assert.equal(await page.locator(".square.arrived").getAttribute("data-square"), "f3");
  await tap(button("Start"));
  assert.ok(await previous.isDisabled());
  await tap(page.locator(".notation button").first());
  assert.equal(await page.locator(".notation .current").textContent(), "e4");
  await tap(live);
  await page.locator('[aria-label="c6 Black knight"]').waitFor();
  await page.locator(".board.enabled").waitFor();
  if (!mobile) {
    await page.keyboard.press("ArrowLeft");
    assert.equal(await page.locator(".notation .current").textContent(), "Nf3");
    await page.keyboard.press("Home");
    assert.ok(await previous.isDisabled());
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.locator(".notation .current").textContent(), "e4");
    await page.keyboard.press("End");
    assert.ok(await live.isDisabled());
  }
  await move("f1", "c4");
  await waitRival();
  await move("d2", "d3");
  await cancel.waitFor();
  await tap(previous);
  play("Nf6");
  await refresh();
  await page.locator(".notation button").nth(6).waitFor();
  assert.equal(board.history().at(-1), "d3");
  assert.equal(await page.locator(".notation .current").textContent(), "Nc6");
  assert.equal(posted.length, count + 3);
  await tap(live);
  await page.locator('[aria-label="d3 White pawn"]').waitFor();
  await page.close();
  console.log(
    (mobile ? "Phone" : "Desktop") + " passed premoves, live move review, clock and returning to play",
  );
}
try {
  await test(false);
  await test(true);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
