import assert from "node:assert/strict";
import { chromium } from "playwright";

// Simulate browser permission changes. The separate push test registers real devices.
const root = process.env.ALERT_TEST_URL || "http://127.0.0.1:" + (process.env.PORT || "3000");
const browser = await chromium.launch();
async function test(ios) {
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    ...(ios && {
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
    }),
  });
  page.setDefaultTimeout(7500);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const setup = page.getByRole("dialog", { name: "Notifications" });
  let registered = 0;
  await page.addInitScript(() => {
    localStorage.setItem("hide-game-alerts-Keagan", "yes");
    window.permission = "default";
    window.requests = 0;
    Object.defineProperty(Notification, "permission", { get: () => window.permission });
    Notification.requestPermission = async () => {
      window.requests++;
      return (window.permission = "granted");
    };
    let sub;
    const reg = {
      pushManager: {
        getSubscription: async () => sub,
        subscribe: async () => (sub = { endpoint: "test" }),
      },
      getNotifications: async () => [],
    };
    Object.defineProperty(navigator.serviceWorker, "ready", { value: Promise.resolve(reg) });
    navigator.serviceWorker.register = async () => reg;
    navigator.serviceWorker.getRegistration = async () => reg;
  });
  await page.route("**/api/club", (route) => {
    const action = route.request().postDataJSON()?.action;
    if (action === "subscribe") registered++;
    return route.fulfill({
      json: {
        me: "Keagan",
        match: null,
        pushKey: "AQID",
        history: [],
        playingElsewhere: [],
        now: Date.now(),
      },
    });
  });
  await page.goto(root, { waitUntil: "networkidle" });
  for (let i = 0; i < 4; i++) await button("0").tap();
  await setup.waitFor();
  assert.equal(await page.evaluate(() => window.requests), 0);
  await page.keyboard.press("Escape");
  await page.touchscreen.tap(5, 5);
  assert.ok(await setup.isVisible());
  assert.equal(await button("Close").count(), 0);
  if (ios) {
    await setup.getByText(/square with an up arrow/).waitFor();
    await setup.getByText("three lines", { exact: true }).waitFor();
    await setup.getByText(/Add to Home Screen/).waitFor();
    assert.equal(await button("Turn on alerts").count(), 0);
  } else {
    await button("Turn on alerts").tap();
    await setup.waitFor({ state: "hidden" });
    assert.equal(await page.evaluate(() => window.requests), 1);
    assert.ok(registered > 0);
    await page.evaluate(() => {
      window.permission = "denied";
      window.dispatchEvent(new Event("focus"));
    });
    await button("Check again").waitFor();
    assert.ok(await setup.isVisible());
    await page.evaluate(() => {
      window.permission = "granted";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await setup.waitFor({ state: "hidden" });
    await page.evaluate(() => {
      localStorage.removeItem("push");
      window.dispatchEvent(new Event("pageshow"));
    });
    await button("Turn on alerts").waitFor();
  }
  await button("Sign out").tap();
  await button("0").waitFor();
  await page.close();
}
try {
  await Promise.all([test(false), test(true)]);
  console.log("Required alert setup, permissions, recovery and iPhone installation passed.");
} finally {
  await browser.close();
}
