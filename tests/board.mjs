// Guest practice only. No account, active game or notification subscription is used.
import { chromium } from "playwright";
import assert from "node:assert/strict";

const port = process.env.PORT || "3000";
assert.match(port, /^\d+$/);
const root = "http://127.0.0.1:" + port;
const browser = await chromium.launch();
const square = (page, name) => page.locator(`[data-square="${name}"]`);
const at = async (page, name) => {
  const { x, y, width, height } = await square(page, name).boundingBox();
  return { x: x + width / 2, y: y + height / 2 };
};
const label = (page, name) => square(page, name).getAttribute("aria-label");
const settle = (page) =>
  page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
const errors = [];
async function practice(mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 393, height: 852 } : { width: 1440, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
    deviceScaleFactor: mobile ? 2 : 1,
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(5000);
  await page.goto(root, { waitUntil: "networkidle" });
  if (mobile) await page.locator(".mobile-toggle").tap();
  await page.locator(".board").waitFor();
  return page;
}
async function noDrag(page) {
  assert.equal(
    await page.locator("[data-held], [data-over], .square .piece[style*='transform']").count(),
    0,
  );
}
async function dropped(page, name) {
  await noDrag(page);
  const [origin, duration] = await square(page, name).evaluate((el) =>
    ["--origin", "--slide-time"].map((k) => el.style.getPropertyValue(k)),
  );
  assert.match(origin, /^translate3d/);
  assert.equal(duration, "80ms");
}
try {
  const d = await practice(false);
  const mouse = async (name, steps = 1) => {
    const { x, y } = await at(d, name);
    await d.mouse.move(x, y, { steps });
  };
  await mouse("b1");
  await d.mouse.down();
  await mouse("c3", 18);
  await settle(d);
  assert.equal(await square(d, "c3").getAttribute("data-over"), "");
  const knight = await d.locator("[data-held] .piece").boundingBox();
  const dest = await at(d, "c3");
  assert(Math.abs(knight.x + knight.width / 2 - dest.x) < 1);
  assert(Math.abs(knight.y + knight.height / 2 - dest.y) < 1);
  await d.mouse.up();
  await dropped(d, "c3");
  assert.equal(await label(d, "c3"), "c3 White knight");
  for (const mode of ["escape", "outside", "illegal", "blur"]) {
    await mouse("g8");
    await d.mouse.down();
    await mouse(mode === "illegal" ? "g5" : "f6", 6);
    if (mode === "outside") await d.mouse.move(15, 85);
    if (mode === "escape") await d.keyboard.press("Escape");
    if (mode === "blur") await d.evaluate(() => window.dispatchEvent(new Event("blur")));
    await d.mouse.up();
    await noDrag(d);
    assert.equal(await label(d, "g8"), "g8 Black knight");
  }
  await square(d, "g8").click();
  await square(d, "f6").click();
  assert.equal(await label(d, "f6"), "f6 Black knight");
  assert.match(
    await square(d, "f6").evaluate((el) => el.style.getPropertyValue("--origin")),
    /^translate\(/,
  );
  await d.getByRole("button", { name: "Flip board" }).click();
  await mouse("e2");
  await d.mouse.down();
  await mouse("e4");
  await d.mouse.up();
  assert.equal(await label(d, "e4"), "e4 White pawn");
  await dropped(d, "e4");
  console.log("Mouse tracking, release, cancellation, clicks and flipped board passed");

  const p = await practice(true);
  const session = await p.context().newCDPSession(p);
  const touch = async (type, point) =>
    session.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [point] : [] });
  async function drag(from, to, cancel = false) {
    const a = await at(p, from),
      b = await at(p, to);
    await touch("touchStart", a);
    for (let i = 1; i <= 8; i++)
      await touch("touchMove", { x: a.x + ((b.x - a.x) * i) / 8, y: a.y + ((b.y - a.y) * i) / 8 });
    await settle(p);
    const box = await p.locator("[data-held] .piece").boundingBox();
    assert(box && box.y + box.height / 2 < b.y - 15);
    assert.equal(await square(p, to).getAttribute("data-over"), "");
    if (process.env.BOARD_SCREENSHOT && !cancel)
      await p.locator(".board").screenshot({ path: ".private/touch-" + to + ".png" });
    await touch(cancel ? "touchCancel" : "touchEnd");
    await noDrag(p);
    if (!cancel) await dropped(p, to);
  }
  await drag("e2", "e4", true);
  assert.equal(await label(p, "e2"), "e2 White pawn");
  await drag("e2", "e4");
  await square(p, "d7").tap();
  await square(p, "d5").tap();
  assert.equal(await label(p, "d5"), "d5 Black pawn");
  await drag("e4", "d5");
  assert.equal(await label(p, "d5"), "d5 White pawn");
  await p.getByRole("button", { name: "Reset board" }).tap();
  await p.getByRole("button", { name: "Flip board" }).tap();
  await p.emulateMedia({ reducedMotion: "reduce" });
  await drag("g1", "f3");
  assert.equal(await label(p, "f3"), "f3 White knight");
  assert.equal(
    await square(p, "f3")
      .locator("svg")
      .evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  assert.deepEqual(errors, []);
  console.log("Touch tracking, cancel, tap, capture and reduced motion passed");
} finally {
  await browser.close();
}
