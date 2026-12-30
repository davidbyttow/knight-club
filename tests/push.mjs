// End-to-end Web Push check. Both addresses are temporary Chrome profiles.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const port = process.env.PORT || "3000";
assert.match(port, /^\d+$/);
const root = "http://127.0.0.1:" + port;
assert.equal(new URL(process.env.DATABASE_URL).searchParams.get("host"), process.cwd() + "/.private");
const contexts = [];
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
async function sign(player) {
  const context = await chromium.launchPersistentContext("", {
    permissions: ["notifications"],
    channel: "chrome",
    headless: true,
    ignoreDefaultArgs: ["--disable-background-networking"],
  });
  contexts.push(context);
  const p = await context.newPage();
  p.setDefaultTimeout(18000);
  p.on("pageerror", (e) => console.error(e.message));
  await p.addInitScript(() => {
    // Headless Chrome keeps every tab visible, even after switching tabs.
    // Model visibility only. Notifications still travel via real Web Push.
    let hidden = false;
    Object.defineProperty(document, "hidden", { get: () => hidden });
    Object.defineProperty(document, "visibilityState", {
      get: () => (hidden ? "hidden" : "visible"),
    });
    window.background = (value) => {
      hidden = value;
      document.dispatchEvent(new Event("visibilitychange"));
    };
    window.gamePushes = 0;
    navigator.serviceWorker?.addEventListener("message", (event) => {
      if (event.data?.type === "game-update") window.gamePushes++;
    });
    navigator.setAppBadge = async (n) => {
      window.badge = n;
    };
    navigator.clearAppBadge = async () => {
      window.badge = 0;
    };
  });
  await p.goto(root, { waitUntil: "networkidle" });
  for (const digit of process.env[player + "_CODE"]) await click(p, digit);
  for (let attempt = 0; attempt < 3; attempt++) {
    await click(p.locator("dialog"), "Turn on alerts");
    if (attempt === 0) {
      await p.locator("dialog").waitFor({ state: "hidden" });
      await click(p, "Game alerts");
    }
    await p.getByText("Turn off alerts").waitFor();
    const sent = p.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        r.url() === root + "/api/club" &&
        r.request().postDataJSON()?.action === "test-alert",
    );
    await click(p, "Send test notification");
    const response = await sent;
    if (response.status() !== 410) {
      assert.equal(response.status(), 200);
      break;
    }
    // Chrome sometimes returns an expired registration for a fresh temporary profile.
    console.log(player, "reconnecting expired test subscription");
    await p.locator("dialog").getByText("Turn on alerts").waitFor();
  }
  await p.getByText("Test received on this device.").waitFor();
  console.log(player, "test push received");
  await click(p, "Close");
  return p;
}
async function receive(p, expected) {
  const end = Date.now() + 17000;
  while (Date.now() < end) {
    const messages = await p.evaluate(async () => {
      const notes = await (await navigator.serviceWorker.ready).getNotifications();
      return notes.map((n) => {
        n.close();
        return n.title + " " + n.body;
      });
    });
    const received = messages.find((m) => m.includes(expected));
    if (received) {
      console.log(received);
      return;
    }
    await p.waitForTimeout(200);
  }
  throw new Error("Did not receive " + expected);
}
async function badge(p, count) {
  await p.waitForFunction((n) => window.badge === n, count);
  assert.equal(await p.locator(".bell-count").count(), count);
}
async function quietTurn(p) {
  await badge(p, 1);
  await p.locator(".turn-badge.mine").waitFor();
  await p.waitForTimeout(2700);
  assert.equal(await p.evaluate(() => window.gamePushes), 0, "Unexpected foreground push");
  const notes = await p.evaluate(async () =>
    (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.title),
  );
  assert(!notes.includes("Your move"));
  console.log("Visible board updated without a turn push");
}
async function play(p, from, to) {
  await p.locator(".turn-badge.mine").waitFor();
  await p.locator('[data-square="' + from + '"]').click();
  await p.locator('[data-square="' + to + '"].target').click();
  await badge(p, 0);
}
async function chat(p, text) {
  await click(p, "Quick chat");
  const sent = p.waitForResponse(
    (r) => r.url() === root + "/api/club" && r.request().postDataJSON()?.action === "chat",
  );
  await click(p.locator("dialog"), text);
  const response = await sent;
  assert.equal(response.status(), 200);
  const { me, match } = await response.json();
  return match.chat[match.w === me ? "w" : "b"].at;
}
try {
  const d = await sign("DAVID");
  const j = await sign("JASON");
  await click(j, "David");
  await click(j, "Challenge David");
  await receive(d, "Jason challenged you");
  await badge(d, 1);
  await d.waitForFunction(() => window.gamePushes === 1);
  await d.evaluate(() => {
    window.gamePushes = 0;
  });
  await click(d, "Accept challenge");
  await Promise.all([d.locator(".game-panel").waitFor(), j.locator(".game-panel").waitFor()]);
  const { match } = await (await d.request.get(root + "/api/club")).json();
  const [white, black] = match.w === "David" ? [d, j] : [j, d];
  await badge(black, 0);
  await quietTurn(white);
  // A challenger who drew Black may have received "David is ready".
  // Count only notifications after the first move.
  await black.evaluate(() => {
    window.gamePushes = 0;
  });
  // Both the board and other visible screens count as present. Receiving
  // chat doesn't require the player to be on move.
  const first = await chat(white, "Mistap");
  await black.locator(".chat-bubble", { hasText: "Mistap" }).waitFor();
  await black.waitForTimeout(2600);
  assert.equal(await black.evaluate(() => window.gamePushes), 0);
  await click(black, "Leaderboard");
  await chat(white, "Lmao");
  await black.locator(".toast", { hasText: "Lmao" }).waitFor();
  await black.waitForTimeout(2600);
  assert.equal(await black.evaluate(() => window.gamePushes), 0);
  await click(black, "Resume");
  console.log("Visible board and leaderboard received chats without pushes");
  await black.evaluate(() => window.background(true));
  const latest = await chat(white, "Takeback?");
  for (const [page, at] of [
    [white, latest],
    [black, first],
  ]) {
    const r = await page.request.post(root + "/api/club", {
      data: { action: "seen-chat", id: match.id, at },
    });
    assert.equal(r.status(), 200);
  }
  await receive(black, match.w + " Takeback?");
  await badge(black, 0);
  await black.evaluate(() => {
    window.background(false);
    window.gamePushes = 0;
  });
  await play(white, "e2", "e4");
  await quietTurn(black);
  await white.evaluate(() => window.background(true));
  await play(black, "e7", "e5");
  // Neither the other player nor a delayed confirmation for an old turn can mute this one.
  for (const [page, ply] of [
    [black, 2],
    [white, 0],
    [white, 4],
  ]) {
    const response = await page.request.post(root + "/api/club", {
      data: { action: "seen-turn", id: match.id, ply },
    });
    assert.equal(response.status(), 200);
  }
  await receive(white, "played e5");
  await badge(white, 1);
  await white.evaluate(() => {
    window.background(false);
    window.gamePushes = 0;
  });
  // A closed app has no page to acknowledge delivery.
  await black.goto("about:blank");
  const worker = black.context().serviceWorkers()[0];
  await worker.evaluate(() => {
    self.addEventListener("push", (event) => {
      self.lastBody = event.data.json().body;
    });
  });
  await play(white, "g1", "f3");
  await worker.evaluate(async () => {
    for (let attempt = 0; attempt < 80; attempt++) {
      const notes = await self.registration.getNotifications();
      if (notes.some((n) => n.body.includes("played Nf3"))) return;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    throw new Error("No displayed notification with app closed. Last push " + self.lastBody);
  });
  console.log("Closed app received Nf3");
  await chat(white, "Your move");
  await worker.evaluate(
    async ({ id, w }) => {
      for (let i = 0; i < 80; i++) {
        const notes = await self.registration.getNotifications();
        const chat = notes.find((n) => n.tag === "chat-" + id);
        if (
          chat?.title === w &&
          chat.body === "Your move" &&
          chat.data.id === id &&
          notes.some((n) => n.tag === id && n.body.includes("played Nf3"))
        )
          return;
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      throw new Error("Chat and move notifications did not appear independently");
    },
    { id: match.id, w: match.w },
  );
  console.log("Closed app received Your move alongside the turn alert");
  await black.goto(root);
  await play(black, "b8", "c6");
  await quietTurn(white);
  await click(white, "Resign");
  await white.locator("dialog .primary").click();
  for (const p of [d, j]) {
    await p.getByText("Rematch", { exact: true }).waitFor();
    await badge(p, 0);
    await click(p, "Game alerts");
    await click(p, "Turn off alerts");
    await p.locator("dialog").getByText("Turn on alerts").waitFor();
  }
  console.log("Game and badge checks passed", match.id);
} catch (error) {
  console.error(error);
  throw error;
} finally {
  await Promise.all(contexts.map((c) => c.close()));
}
