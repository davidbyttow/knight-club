import test from "node:test";
import assert from "node:assert/strict";
import { Chess, type Square } from "chess.js";
import { challenge, expire, play } from "../lib/rules";
import {
  actionPlayer,
  gameOver,
  ranking,
  remaining,
  replay,
  runningClock,
  turn,
  turnSerial,
  quickChats,
  type QuickChat,
  type Match,
  type Mode,
  type Step,
} from "../lib/chess";
import { noticeFor, session, sessionToken } from "../lib/server";
import { pendingNotice, validSubscription } from "../lib/push";

function ready(mode: Mode = "3+2") {
  const g = challenge("David", "Carlos", mode, 100, true);
  play(g, "Carlos", { action: "accept", id: g.id }, 600);
  play(g, "David", { action: "start", id: g.id }, 1000);
  return g;
}
function move(g: Match, from: Square, to: Square, time: number) {
  return play(
    g,
    g[turn(g)],
    { action: "move", id: g.id, ply: turnSerial(g), step: { from, to } },
    time,
  );
}

test("takeback needs the other player and expires on the next move", () => {
  const g = ready();
  const id = g.id;
  const ask = () => play(g, g.w, { action: "request-takeback", id, ply: turnSerial(g) }, 3000);
  assert.throws(ask);
  move(g, "e2", "e4", 2000);
  assert.throws(() => play(g, g.b, { action: "request-takeback", id, ply: 1 }, 2100));
  assert.throws(() => play(g, "Jason", { action: "request-takeback", id, ply: 1 }, 2100));
  ask();
  assert.throws(ask);
  const requestId = g.takeback!.id;
  assert.throws(() => play(g, g.w, { action: "accept-takeback", id, requestId }, 3100));
  assert.throws(() => play(g, g.b, { action: "withdraw-takeback", id, requestId }, 3100));
  play(g, g.w, { action: "withdraw-takeback", id, requestId }, 3100);
  assert.ok(!g.takeback);
  ask();
  assert.throws(() => play(g, g.b, { action: "accept-takeback", id, requestId }, 3300));
  play(g, g.b, { action: "decline-takeback", id, requestId: g.takeback!.id }, 3400);
  assert.equal(g.takebackResult?.accepted, false);
  assert.equal(g.since, 2000);
  ask();
  const stale = g.takeback!.id;
  move(g, "e7", "e5", 4200);
  assert.ok(!g.takeback);
  assert.equal(g.clock.b, 179800);
  assert.throws(() => play(g, g.b, { action: "accept-takeback", id, requestId: stale }, 5000));
});

test("taking back the opening stops clocks and invalidates stale moves and notifications", () => {
  const g = ready();
  const id = g.id;
  move(g, "d2", "d4", 2000);
  play(g, g.w, { action: "request-takeback", id, ply: 1 }, 2500);
  play(g, g.b, { action: "accept-takeback", id, requestId: g.takeback!.id }, 4200);
  assert.equal(g.started, 0);
  assert.equal(runningClock(g), undefined);
  assert.equal(actionPlayer(g), g.w);
  assert.deepEqual(g.clock, { w: 180000, b: 180000 });
  assert.equal(noticeFor(g, "accept-takeback")?.ply, 2);
  assert.equal(noticeFor(g, "accept-takeback")?.target, g.w);
  assert.throws(() =>
    play(g, g.w, { action: "move", id, ply: 0, step: { from: "d2", to: "d4" } }, 4500),
  );
  move(g, "e2", "e4", 600000);
  assert.equal(g.started, 600000);
  assert.equal(noticeFor(g, "move")?.ply, 3);
  assert.throws(() => play(g, g.w, { action: "request-takeback", id, ply: 1 }, 600001));
});

test("a takeback reverses a capture and its increment, preserving gifts and time spent by the mover", () => {
  const g = ready("5+3");
  const id = g.id;
  move(g, "e2", "e4", 2000);
  move(g, "d7", "d5", 6000);
  move(g, "e4", "d5", 11000);
  play(g, g.w, { action: "request-takeback", id, ply: 3 }, 12000);
  play(g, g.b, { action: "give-time", id }, 13000);
  for (let i = 0; i < 3; i++) play(g, g.w, { action: "give-time", id }, 13500 + i);
  assert.equal(remaining(g, "b", 14000), 326000);
  assert.equal(g.gifts?.b?.seconds, 30);
  play(g, g.b, { action: "accept-takeback", id, requestId: g.takeback!.id }, 15000);
  assert.equal(g.started, 2000);
  assert.equal(turn(g), "w");
  assert.deepEqual(g.clock, { w: 308000, b: 329000 });
  assert.equal(remaining(g, "w", 16500), 306500);
  assert.equal(replay(g.moves).get("d5")?.color, "b");
  assert.equal(replay(g.moves).get("e4")?.color, "w");
  move(g, "e4", "e5", 17000);
  assert.deepEqual(
    g.moves.map((m) => m.san),
    ["e4", "d5", "e5"],
  );
  assert.equal(g.clock.w, 309000);
});

test("quick chat and time gifts are participant-only and can't revive an expired clock", () => {
  const g = ready();
  const id = g.id;
  assert.throws(() => play(g, "Jason", { action: "give-time", id }, 1200));
  assert.throws(() => play(g, "Jason", { action: "chat", text: "Mistap", id }, 1200));
  assert.throws(() => play(g, g.b, { action: "chat", text: "custom" as QuickChat, id }, 1200));
  play(g, g.b, { action: "give-time", id }, 1300);
  assert.equal(runningClock(g), undefined);
  assert.equal(g.clock.w, 190000);
  move(g, "e2", "e4", 2000);
  for (const text of quickChats) {
    play(g, g.w, { action: "chat", text, id }, 2500);
    assert.equal(g.chat?.w?.text, text);
  }
  assert.equal(g.since, 2000);
  assert.equal(noticeFor(g, "chat", "Jason"), undefined);
  assert.equal(noticeFor(g, "give-time"), undefined);
  play(g, g.w, { action: "request-takeback", id, ply: 1 }, 4100);
  play(g, g.w, { action: "give-time", id }, 182000);
  assert.equal(g.reason, "Time");
  assert.equal(g.clock.b, 0);
  assert.ok(!g.chat && !g.takeback && !g.gifts);
  assert.throws(() => play(g, g.b, { action: "give-time", id }, 182001));
});

test("quick chat alerts go to the opponent independently of turns, clocks and takebacks", () => {
  const game = ready();
  const id = game.id;
  move(game, "e2", "e4", 2000);
  assert.ok(quickChats.includes("Your move") && quickChats.includes("Takeback?"));
  for (const sender of [game.w, game.b]) {
    const target = sender === game.w ? game.b : game.w;
    for (const text of quickChats) {
      play(game, sender, { action: "chat", text, id }, 2100);
      const notice = noticeFor(game, "chat", sender)!;
      assert.equal(notice.target, target);
      assert.equal(notice.title, sender);
      assert.equal(notice.body, text);
      assert.equal(notice.isTurn, false);
      assert.ok(pendingNotice(notice, game, turnSerial(game)));
    }
  }
  assert.equal(game.takeback, undefined);
  assert.equal(game.since, 2000);
  assert.equal(turnSerial(game), 1);
  assert.equal(actionPlayer(game), game.b);
});

test("only the latest unseen chat survives, and a chat receipt never suppresses a move", () => {
  const game = ready();
  const id = game.id;
  const send = () => {
    play(game, game.w, { action: "chat", id, text: "Your move" }, 1200);
    return noticeFor(game, "chat", game.w)!;
  };
  const first = send();
  const next = send();
  assert.ok(!pendingNotice(first, game, null));
  move(game, "e2", "e4", 1600);
  const turnAlert = noticeFor(game, "move")!;
  assert.ok(pendingNotice(next, game, 1));
  game.chat!.w!.seen = true;
  assert.ok(!pendingNotice(next, game, null));
  assert.ok(pendingNotice(turnAlert, game, null));
  assert.ok(!pendingNotice(turnAlert, game, 1));
  play(game, game.b, { action: "chat", id, text: "Takeback?" }, 1800);
  const last = noticeFor(game, "chat", game.b)!;
  play(game, game.b, { action: "resign", id }, 1900);
  assert.ok(!pendingNotice(last, game, null));
  assert.equal(noticeFor(game, "chat", game.b), undefined);
});

test("only the invited player may accept, and either side may cancel before start", () => {
  const g = challenge("David", "Jason", "3+2", 0);
  for (const me of ["David", "Carlos"] as const)
    assert.throws(() => play(g, me, { action: "accept", id: g.id }, 100));
  assert.equal(play(g, "David", { action: "cancel", id: g.id }, 100), null);
  play(g, "Jason", { action: "accept", id: g.id }, 10_000_000);
  assert.equal(expire(g, 20_000_000), false);
  assert.equal(play(g, "Jason", { action: "cancel", id: g.id }, 20_000_000), null);
  assert.throws(() => challenge("Carlos", "Carlos", "3+2", 0));
  assert.throws(() => challenge("Carlos", "Jason", "1+0" as Mode, 0));
});
test("neither player can lose before the first legal move and either can cancel", () => {
  const g = ready();
  const late = 86400000;
  assert.equal(runningClock(g), undefined);
  assert.equal(expire(g, late), false);
  assert.equal(remaining(g, "w", late), 180000);
  assert.equal(remaining(g, "b", late), 180000);
  assert.throws(() => move(g, "a1", "a3", late));
  assert.equal(g.started, 0);
  assert.equal(g.since, 0);
  assert.equal(g.moves.length, 0);
  for (const me of [g.w, g.b]) {
    assert.throws(() => play(g, me, { action: "draw", id: g.id }, late));
    assert.throws(() => play(g, me, { action: "resign", id: g.id }, late));
    assert.equal(play(g, me, { action: "cancel", id: g.id }, late), null);
  }
});
test("White's legal opening starts Black's clock and both moves earn increments", () => {
  for (const [mode, initial, increment] of [
    ["3+2", 180000, 2000],
    ["5+3", 300000, 3000],
  ] as const) {
    const g = ready(mode);
    assert.throws(() => move(g, "a1", "a3", 3000));
    assert.equal(g.clock.w, initial);
    assert.equal(g.since, 0);
    move(g, "e2", "e4", 5500);
    assert.equal(g.started, 5500);
    assert.equal(g.since, 5500);
    assert.equal(runningClock(g), "b");
    assert.equal(g.clock.w, initial + increment);
    assert.equal(g.clock.b, initial);
    assert.throws(() =>
      play(g, "David", { action: "move", id: g.id, ply: 1, step: { from: "a7", to: "a5" } }, 6500),
    );
    assert.throws(() =>
      play(g, "Carlos", { action: "move", id: g.id, ply: 0, step: { from: "a7", to: "a5" } }, 6500),
    );
    move(g, "e7", "e5", 9000);
    assert.equal(g.started, 5500);
    assert.equal(remaining(g, "w", 10500), initial + increment - 1500);
    assert.equal(g.clock.b, initial - 3500 + increment);
    assert.throws(() => play(g, "David", { action: "cancel", id: g.id }, 10000));
  }
});
test("a late move flags the player, with the original deadline preserved", () => {
  const g = ready();
  move(g, "a2", "a4", 191000);
  assert.equal(g.started, 191000);
  move(g, "e7", "e5", 400000);
  assert.equal(g.winner, "David");
  assert.equal(g.ended, 371000);
  assert.equal(g.moves.length, 1);
  assert.equal(g.clock.b, 0);
  assert.equal(expire(g, 900000), false);
  assert.throws(() => move(g, "e7", "e5", 500000));
});
test("checkmate, replay and standings agree", () => {
  const g = ready();
  move(g, "f2", "f3", 1200);
  move(g, "e7", "e5", 1450);
  move(g, "g2", "g4", 1700);
  move(g, "d8", "h4", 2000);
  assert.equal(g.reason, "Checkmate");
  assert.equal(g.winner, "Carlos");
  assert.equal(g.moves.at(-1)?.san, "Qh4#");
  assert.ok(replay(g.moves).isCheckmate());
  assert.equal(replay(g.moves, 3).turn(), "b");
  assert.deepEqual(ranking([{ ...g, plies: g.moves.length }])[0], {
    name: "Carlos",
    wins: 1,
    losses: 0,
    draws: 0,
    hintsUsed: 0,
  });
});
test("draw agreement, resigning and automatic repetition", () => {
  const g = ready();
  move(g, "e2", "e4", 1400);
  play(g, "David", { action: "draw", id: g.id }, 1500);
  move(g, "e7", "e5", 1600);
  assert.equal(g.offer, null);
  play(g, "David", { action: "draw", id: g.id }, 1700);
  play(g, "Carlos", { action: "draw", id: g.id }, 1800);
  assert.equal(g.reason, "Agreement");
  assert.equal(g.winner, null);
  const next = ready();
  move(next, "e2", "e4", 1100);
  play(next, "Carlos", { action: "resign", id: next.id }, 1200);
  assert.equal(next.winner, "David");
  const rep = ready();
  for (let i = 0; i < 2; i++) {
    move(rep, "g1", "f3", 1200 + i * 1000);
    move(rep, "g8", "f6", 1400 + i * 1000);
    move(rep, "f3", "g1", 1600 + i * 1000);
    move(rep, "f6", "g8", 1800 + i * 1000);
  }
  assert.equal(rep.reason, "Repetition");
});
test("special moves and end conditions survive replay", () => {
  const steps = (list: string[]) =>
    list.map((l) => ({ from: l.slice(0, 2), to: l.slice(2, 4), promotion: l[4] }) as Step);
  const ep = replay(steps(["e2e4", "a7a6", "e4e5", "d7d5", "e5d6"]));
  assert.equal(ep.get("d5"), undefined);
  const castle = replay(steps(["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5", "e1g1"]));
  assert.equal(castle.get("f1")?.type, "r");
  const promotion = replay(
    steps(["a2a4", "h7h5", "a4a5", "h5h4", "a5a6", "h4h3", "a6b7", "h3g2", "b7a8n"]),
  );
  assert.equal(promotion.get("a8")?.type, "n");
  assert.equal(gameOver(new Chess("7k/5K2/6Q1/8/8/8/8/8 b - - 0 1")), "Stalemate");
  assert.equal(gameOver(new Chess("7k/5K2/8/8/8/8/8/8 w - - 0 1")), "Insufficient material");
});
test("session identity cannot be changed, push endpoints are restricted", () => {
  process.env.SESSION_SECRET = "t".repeat(48);
  const value = sessionToken("Carlos");
  assert.equal(session(value), "Carlos");
  assert.equal(session(value.replace("Carlos", "David")), undefined);
  const keys = { auth: "a".repeat(22), p256dh: "k".repeat(87) };
  for (const endpoint of [
    "https://localhost/x",
    "https://web.push.apple.com.bad.example/push",
    "http://fcm.googleapis.com/test",
    "https://127.0.0.1/",
  ])
    assert.equal(validSubscription({ endpoint, keys }), false);
  assert.equal(validSubscription({ endpoint: "https://web.push.apple.com/push", keys }), true);
});

test("notifications and badges follow the next player for either initial color", () => {
  for (const first of [true, false]) {
    const g = challenge("Jason", "David", "3+2", 0, first);
    const id = g.id;
    assert.equal(actionPlayer(g), "David");
    assert.equal(noticeFor(g, "challenge")?.target, "David");
    assert.equal(noticeFor(g, "challenge")?.isTurn, false);
    play(g, "David", { action: "accept", id }, 100);
    assert.equal(actionPlayer(g), "Jason");
    const accepted = noticeFor(g, "accept");
    assert.equal(accepted?.target, "Jason");
    assert.equal(accepted?.isTurn, first);
    assert.equal(accepted?.title === "Your move", first);
    play(g, "Jason", { action: "start", id }, 200);
    assert.equal(actionPlayer(g), g.w);
    assert.equal(noticeFor(g, "start")?.target, first ? undefined : "David");
    assert.equal(noticeFor(g, "start")?.isTurn, first ? undefined : true);
    if (!first) assert.ok(noticeFor(g, "start")!.expires > Date.now());
    move(g, "f2", "f3", 250);
    const alert = noticeFor(g, "move");
    assert.equal(alert?.target, g.b);
    assert.equal(alert?.isTurn, true);
    assert.equal(alert?.expires, g.since + g.clock.b);
    assert.equal(alert?.ply, 1);
    assert.equal(noticeFor(g, "draw"), undefined);
    move(g, "e7", "e5", 300);
    assert.equal(noticeFor(g, "move")?.target, g.w);
    move(g, "g2", "g4", 350);
    move(g, "d8", "h4", 400);
    assert.equal(noticeFor(g, "move"), undefined);
    assert.equal(actionPlayer(g), null);
  }
});

test("daily games open offline and give each reply a fresh day with no game deadline", () => {
  const day = 86400000;
  const g = challenge("David", "Carlos", "24h", 10, true);
  const id = g.id;
  assert.match(noticeFor(g, "challenge")!.body, /24h per move/);
  play(g, "Carlos", { action: "accept", id }, 20);
  assert.equal(g.status, "active");
  assert.equal(noticeFor(g, "accept")?.target, g.w);
  assert.equal(runningClock(g), undefined);
  assert.equal(expire(g, 3 * day), false);
  let now = 3 * day;
  for (const [from, to] of [
    ["e2", "e4"],
    ["e7", "e5"],
    ["g1", "f3"],
    ["b8", "c6"],
    ["f1", "b5"],
  ] as const) {
    move(g, from, to, now);
    assert.equal(g.status, "active");
    assert.equal(remaining(g, turn(g), now), day);
    assert.equal(noticeFor(g, "move")?.expires, now + day);
    assert.equal(remaining(g, turn(g), now + day - 1), 1);
    assert.equal(expire(g, now + day - 1), false);
    now += day - 1;
  }
  assert.equal(expire(g, now + 1), true);
  assert.equal(g.ended, now + 1);
  assert.equal(g.reason, "Time");
  assert.equal(g.winner, g.w);
});

test("daily takebacks, opening turn and time gifts stay scoped to a turn", () => {
  const day = 86400000;
  const g = challenge("David", "Jason", "24h", 0, false);
  const id = g.id;
  play(g, g.w, { action: "accept", id }, 100);
  assert.equal(noticeFor(g, "accept"), undefined);
  move(g, "d2", "d4", 1000);
  play(g, g.w, { action: "give-time", id }, 2000);
  assert.equal(remaining(g, "b", 3000), day + 8000);
  move(g, "d7", "d5", day + 5000);
  move(g, "c2", "c4", day + 9000);
  assert.equal(remaining(g, "b", day + 9000), day);
  play(g, g.w, { action: "request-takeback", id, ply: 3 }, day + 12000);
  play(g, g.b, { action: "accept-takeback", id, requestId: g.takeback!.id }, day + 15000);
  assert.equal(remaining(g, "w", day + 15000), day);
  assert.equal(turn(g), "w");
});
