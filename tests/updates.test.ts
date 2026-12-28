import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import { GET } from "../app/api/version/route";
import { appVersion } from "../app/version";
import { latestVersion, watchVersions } from "../lib/updates";

test("the page and public, uncached version endpoint agree", async (t) => {
  for (const key of ["VERCEL_DEPLOYMENT_ID", "KNIGHT_CLUB_BUILD_ID"]) {
    const saved = process.env[key];
    t.after(() => {
      if (saved === undefined) delete process.env[key];
      else process.env[key] = saved;
    });
    delete process.env[key];
  }
  assert.equal(appVersion(), null);
  process.env.KNIGHT_CLUB_BUILD_ID = "local";
  assert.equal(appVersion(), "local");
  for (const version of ["dpl_one", "dpl_two"]) {
    process.env.VERCEL_DEPLOYMENT_ID = version;
    const response = GET();
    assert.match(response.headers.get("cache-control")!, /no-store/);
    assert.deepEqual(await response.json(), { version });
    assert.equal(appVersion(), version);
  }
});

test("the release check omits credentials and rejects failed or malformed responses", async (t) => {
  const replies = [
    Response.json({ version: "v2" }, { status: 503 }),
    new Response("<html>"),
    Response.json({ version: null }),
    Response.json({ version: " " }),
  ];
  t.mock.method(globalThis, "fetch", async (path: string, init: RequestInit) => {
    assert.equal(path, "/api/version");
    assert.equal(init.credentials, "omit");
    assert.equal(init.cache, "no-store");
    assert.equal(init.redirect, "error");
    return replies.shift() ?? Response.json({ version: "v2" });
  });
  for (let i = 0; i < 4; i++) await assert.rejects(latestVersion);
  assert.equal(await latestVersion(), "v2");
});

test("check at launch, each visible minute and on resume without stale or duplicate reports", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "Date"], now: 10000 });
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const net = { onLine: true };
  for (const [key, value] of Object.entries({ window: win, document: doc, navigator: net })) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (saved) Object.defineProperty(globalThis, key, saved);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  let calls = 0;
  const pending = Promise.withResolvers<Response>();
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    if (calls === 2) return pending.promise;
    if (calls === 4) throw Error("unreachable");
    return Response.json({ version: "v" + calls });
  });
  const versions: (string | null)[] = [];
  const stop = watchVersions((v) => versions.push(v));
  await setImmediate();
  win.dispatchEvent(new Event("focus"));
  assert.deepEqual(versions, ["v1"]);
  t.mock.timers.tick(60000);
  assert.equal(calls, 2);
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(60000);
  assert.equal(calls, 2);
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  win.dispatchEvent(new Event("pageshow"));
  pending.resolve(Response.json({ version: "stale" }));
  await setImmediate();
  assert.equal(calls, 3);
  assert.deepEqual(versions.filter(Boolean), ["v1", "v3"]);
  net.onLine = false;
  win.dispatchEvent(new Event("offline"));
  t.mock.timers.tick(60000);
  assert.equal(calls, 3);
  net.onLine = true;
  win.dispatchEvent(new Event("online"));
  await setImmediate();
  assert.equal(calls, 4);
  t.mock.timers.tick(60000);
  await setImmediate();
  t.mock.timers.tick(60000);
  stop();
  await setImmediate();
  assert.deepEqual(versions.filter(Boolean), ["v1", "v3", "v5"]);
  t.mock.timers.tick(60000);
  win.dispatchEvent(new Event("focus"));
  assert.equal(calls, 6);
});
