import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { scoreBotGame } from "../lib/botResults";
import { botReport, botPly, classicBots, endBot, startBot, takeBack } from "../lib/bots";
import { chooseMove } from "../lib/botEngine";
import { remaining, replay, runningClock, turn } from "../lib/chess";

test("classic bots play both colors and take a forced mate", () => {
  for (const bot of classicBots) {
    const b = new Chess();
    for (let i = 0; i < 10 && !b.isGameOver(); i++) b.move(chooseMove(b.fen(), bot));
    assert.ok(b.history().length > 1);
    const mate = new Chess();
    for (const m of ["f3", "e5", "g4"]) mate.move(m);
    assert.equal(mate.move(chooseMove(mate.fen(), bot)).san, "Qh4#");
  }
});
test("a bot promotion is legal", () => {
  const b = new Chess("8/P7/8/8/8/1q6/2k5/K7 w - - 0 1");
  assert.equal(b.move(chooseMove(b.fen(), "Nova")).promotion, "q");
});

test("untimed undo goes back to the player's turn even during search", () => {
  const game = startBot("David", "Pip", "b", "Untimed", 0);
  assert.equal(game.w, "Pip");
  const open = botPly(game, { from: "e2", to: "e4" }, 500);
  assert.equal(takeBack(open), undefined);
  const reply = botPly(open, { from: "e7", to: "e5" }, 600000);
  assert.deepEqual(takeBack(reply)?.moves, open.moves);
  const next = botPly(reply, { from: "g1", to: "f3" }, 601000);
  assert.deepEqual(takeBack(next)?.moves, open.moves);
  assert.equal(next[turn(next)], "David");
  assert.equal(endBot(next, 602000, "Resignation").winner, "Pip");
});

test("bot games wait for White, apply both increments and expire at the deadline", () => {
  for (const [mode, base, bonus] of [
    ["3+2", 180000, 2000],
    ["5+3", 300000, 3000],
  ] as const) {
    const g = startBot("Jason", "Bolt", "w", mode, 1000);
    const opening = 86400000;
    assert.equal(runningClock(g), undefined);
    assert.equal(remaining(g, "w", opening), base);
    assert.equal(endBot(g, opening, "Time"), g);
    const a = botPly(g, { from: "d2", to: "d4" }, opening);
    assert.equal(runningClock(a), "b");
    assert.equal(a.clock.w, base + bonus);
    assert.equal(takeBack(a), undefined);
    const b = botPly(a, { from: "d7", to: "d5" }, opening + 1000);
    assert.equal(b.clock.b, base - 1000 + bonus);
    const late = botPly(b, { from: "c2", to: "c4" }, b.since + b.clock.w);
    assert.equal(late.reason, "Time");
    assert.equal(late.winner, "Bolt");
    assert.equal(late.moves.length, 2);
    assert.equal(endBot(a, opening + base, "Time").winner, "Jason");
  }
});

test("bot practice preserves the full move history for mate and repetition", () => {
  for (const moves of [
    ["f3", "e5", "g4", "Qh4#"],
    Array(2).fill(["Nf3", "Nf6", "Ng1", "Ng8"]).flat(),
  ]) {
    let g = startBot("Carlos", "Nova", "b", "Untimed", 0);
    for (const san of moves) g = botPly(g, replay(g.moves).move(san), 100);
    assert.equal(g.status, "finished");
    assert.equal(g.reason, moves.length === 4 ? "Checkmate" : "Repetition");
    assert.equal(g.winner, moves.length === 4 ? "Carlos" : null);
    assert.equal(takeBack(g), undefined);
  }
});

test("bot results use the signed-in player and legal position, not a supplied winner", () => {
  const g = startBot("Jason", "Nova", "b", "Untimed", 1000);
  const report = {
    ...botReport(g),
    moves: "f2f3 e7e5 g2g4 d8h4",
    reason: "Checkmate" as const,
    winner: "Nova",
  };
  const win = scoreBotGame("Jason", report, 8000);
  assert.equal(win.winner, "Jason");
  assert.equal(win.plies, 4);
  assert.equal(win.ended, 8000);
  assert.equal(scoreBotGame("Jason", { ...report, white: true }, 8000).winner, "Nova");
  assert.throws(() => scoreBotGame("David", report, 8000));
  assert.throws(() => scoreBotGame("Jason", { ...report, moves: "e2e4" }, 8000));
  assert.throws(() => scoreBotGame("Jason", { ...report, moves: "e2e7" }, 8000));
  assert.throws(() => scoreBotGame("Jason", { ...report, moves: "e2e4", reason: "Time" }, 8000));
  assert.equal(
    scoreBotGame("Jason", { ...report, moves: "e2e4", reason: "Time", mode: "3+2" }, 8000).winner,
    "Nova",
  );
  assert.equal(scoreBotGame("Jason", { ...botReport(g), reason: "Resignation" }, 8000).winner, "Nova");
});
