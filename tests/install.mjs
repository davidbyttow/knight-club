import assert from "node:assert/strict";
import { chromium, devices } from "playwright";

const browser = await chromium.launch();
const origin = process.env.INSTALL_TEST_URL || "http://127.0.0.1:" + (process.env.PORT || 3000);
const guide = origin + "/install";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const errors = [];

try {
  for (const device of ["iPhone 13", "Pixel 7", null]) {
    const android = device === "Pixel 7";
    const page = await browser.newPage({
      ...devices[device],
      permissions: ["clipboard-read", "clipboard-write"],
    });
    page.setDefaultTimeout(8000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (new URL(r.url()).pathname === "/api/club")
        errors.push("Install guide accessed a player session");
    });
    await page.addInitScript(() => {
      let clipboard = "";
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text) => {
            clipboard = text;
          },
          readText: async () => clipboard,
        },
      });
    });
    await page.goto(guide, { waitUntil: "networkidle" });
    const platform = button(page, android ? "Android" : "iPhone & iPad");
    assert.equal(await platform.getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator("ol li").count(), android ? 5 : 6);
    const screenshots = page.locator("ol img[alt]:not([alt=''])");
    assert.equal(await screenshots.count(), android ? 0 : 4);
    if (!android) {
      assert.deepEqual((await page.locator("ol h2").allTextContents()).slice(0, 3), [
        "Open this page in Safari",
        "Tap Share in Safari",
        "Tap Add to Home Screen",
      ]);
      const share = page.locator("ol li").filter({ hasText: "Tap Share in Safari" });
      assert.ok(await share.getByText(/Tap outside the menu/).isVisible());
      assert.ok(await share.getByText(/up arrow in Safari’s bottom toolbar/).isVisible());
      assert.ok(await share.getByText("three lines", { exact: true }).isVisible());
      assert.ok(await share.getByText("•••", { exact: true }).isVisible());
      for (const image of await screenshots.all()) {
        await image.scrollIntoViewIfNeeded();
        await image.evaluate((img) => img.decode());
      }
    }
    assert.equal(await page.locator("input").count(), 0);
    assert.doesNotMatch(await page.locator("body").innerText(), /\d{4}/);
    assert.equal(await page.locator('img[src="/install-qr.svg"]').isVisible(), !device);
    await button(page, "Copy link").click();
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      "https://knightclub.app/install",
    );
    await page.locator("summary").click();
    assert.ok(await page.getByText("Missing your code?").isVisible());
    await button(page, android ? "iPhone & iPad" : "Android").click();
    await page
      .getByRole("heading", { name: android ? /Open this page in Safari/ : /Chrome/ })
      .waitFor();
    await platform.click();
    if (android) {
      // A real browser only offers a native prompt on an eligible device.
      await page.evaluate(() => {
        const e = new Event("beforeinstallprompt", { cancelable: true });
        e.prompt = async () => ({ outcome: "accepted" });
        window.dispatchEvent(e);
      });
      await button(page, "Install app").click();
      await page.getByRole("status").waitFor();
      assert.equal(await page.locator("li").count(), 2);
    }
    await page.close();
  }

  const page = await browser.newPage();
  await page.goto(origin, { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Install app" }).click();
  await page.waitForURL(guide);
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  await page.reload();
  await page.waitForURL(origin + "/");
  await page.getByRole("heading", { name: "Enter your code" }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Public install guide, iOS and Android instructions, clipboard, install prompt and standalone launch passed.",
  );
} finally {
  await browser.close();
}
