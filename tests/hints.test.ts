import assert from "node:assert/strict";
import test from "node:test";
import { botPly, botReport, endBot, startBot, takeBack } from "../lib/bots";
import { hintTimeoutMs, ranking, remaining, turnSerial } from "../lib/chess";
import { scoreBotGame } from "../lib/botResults";
import { challenge, needsHint, play } from "../lib/rules";
import { noticeFor } from "../lib/server";
import {
  botHintMove,
  botWantsHint,
  canHint,
  hintsAt,
  hintsLeft,
  playedHint,
  revealHints,
  uci,
} from "../lib/hints";
import { readVariation, suggestions } from "../lib/stockfish";

test("only the searching turn is locked and an abandoned search expires without using a hint", () => {
  const g = challenge("Brian", "Keagan", "3+2", 1, true, 2);
  g.status = "active";
  const id = g.id;
  const move = { action: "move", id, ply: 0, step: { from: "d2", to: "d4" } } as const;
  g.hintStarted = 200;
  assert.throws(() => play(g, g.w, move, 201), { status: 409 });
  assert.equal(g.moves.length, 0);
  play(g, g.w, move, 200 + hintTimeoutMs);
  assert.equal(g.hintStarted, undefined);
  assert.equal(g.hints?.uses.length, 0);
  g.hintStarted = 201 + hintTimeoutMs;
  play(g, g.w, { action: "request-takeback", id, ply: 1 }, 300 + hintTimeoutMs);
  play(g, g.b, { action: "accept-takeback", id, requestId: g.takeback!.id }, 400 + hintTimeoutMs);
  assert.equal(g.hintStarted, undefined);
  play(g, g.w, { ...move, ply: turnSerial(g) }, 500 + hintTimeoutMs);
  assert.equal(g.moves.length, 1);
});

test("leaderboard counts actual uses by color when sides swap, including older games", () => {
  const match = { ...challenge("Jason", "David", "3+2", 1, true), plies: 1 };
  const rows = ranking([
    match,
    { ...match, hintsUsed: { w: 1, b: 0 } },
    { ...match, w: "David", b: "Jason", hintsUsed: { w: 2, b: 3 } },
  ]);
  assert.equal(rows.find((r) => r.name === "Jason")!.hintsUsed, 4);
  assert.equal(rows.find((r) => r.name === "David")!.hintsUsed, 2);
  assert.equal(rows.find((r) => r.name === "Keagan")!.hintsUsed, 0);
});

test("bot results carry only bounded counts, including hints spent before an undo", () => {
  const g = startBot("Carlos", "Pip", "w", "Untimed", 0, 3);
  const hint = revealHints(g, ["g1f3", "c2c4"], 1);
  const undo = takeBack(botPly(hint, { from: "g1", to: "f3" }, 2))!;
  const report = botReport(endBot(undo, 3, "Resignation"));
  assert.deepEqual(report.hintsUsed, { w: 1, b: 0 });
  assert.deepEqual(scoreBotGame("Carlos", report, 4).hintsUsed, { w: 1, b: 0 });
  for (const w of [-1, 1.5, 4])
    assert.throws(() => scoreBotGame("Carlos", { ...report, hintsUsed: { w, b: 0 } }, 4));
});

test("friend hints are off by default, declared in the challenge and limited to the current player", () => {
  const plain = challenge("Brian", "Keagan", "5+3", 1, true);
  assert.equal(plain.hints, undefined);
  assert.doesNotMatch(noticeFor(plain, "challenge")!.body, /hint/);
  plain.status = "active";
  assert.throws(() => needsHint(plain, "Brian", 0, 2), { status: 409 });
  for (const limit of [1, 2, 3] as const) {
    const g = challenge("Keagan", "Jason", "5+3", 1, true, limit);
    assert.match(noticeFor(g, "challenge")!.body, new RegExp(limit + " hints? each"));
    assert.throws(() => needsHint(g, g.w, 0, 2), { status: 409 });
    play(g, g.b, { action: "accept", id: g.id }, 2);
    play(g, g.w, { action: "start", id: g.id }, 3);
    assert.throws(() => needsHint(g, g.b, 0, 4), { status: 409 });
    assert.throws(() => needsHint(g, g.w, 1, 4), { status: 409 });
    const request = { action: "hint", id: g.id, ply: 0, choices: ["f2f3"] } as const;
    assert.throws(() => play(g, "Carlos", request, 4, ["e2e4"]), { status: 404 });
    assert.throws(() => play(g, g.w, request, 4), { status: 503 });
    assert.throws(() => play(g, g.w, request, 4, ["e2e6"]), { status: 503 });
    assert.equal(g.hints!.uses.length, 0);
    play(g, g.w, request, 5, ["e2e4", "d2d4"]);
    assert.equal(g.since, 0);
    assert.equal(noticeFor(g, "hint"), undefined);
    assert.equal(needsHint(g, g.w, 0, 6), false);
    play(g, g.w, request, 7, ["c2c4"]);
    assert.deepEqual(g.hints!.uses[0].choices.map(uci), ["d2d4", "e2e4"]);
    assert.equal(hintsLeft(g.hints!, "w"), limit - 1);
    assert.equal(hintsLeft(g.hints!, "b"), limit);
  }
});

test("friend takebacks preserve spending and reject stale results, even after replay", () => {
  const g = challenge("Carlos", "Brian", "24h", 1, true, 1);
  const { id } = g;
  play(g, g.b, { action: "accept", id }, 2);
  const request = { action: "hint", id, ply: 0 } as const;
  const move = { action: "move", id, ply: 0, step: { from: "e2", to: "e4" } } as const;
  play(g, g.w, request, 3, ["e2e4"]);
  play(g, g.w, move, 4);
  assert.equal(playedHint(g, 1)?.move.san, "e4");
  play(g, g.b, { ...request, ply: 1 }, 2004, ["c7c5"]);
  assert.equal(remaining(g, "b", 2004), 86400000 - 2000);
  play(g, g.w, { action: "request-takeback", id, ply: 1 }, 2005);
  play(g, g.b, { action: "accept-takeback", id, requestId: g.takeback!.id }, 2006);
  assert.equal(hintsAt(g)?.[0].san, "e4");
  assert.throws(() => play(g, g.w, request, 2007, ["d2d4"]), { status: 409 });
  play(g, g.w, { ...move, ply: turnSerial(g), step: { from: "d2", to: "d4" } }, 2008);
  assert.equal(playedHint(g, 1), undefined);
  assert.equal(hintsAt(g), undefined);
  assert.throws(() => needsHint(g, g.b, turnSerial(g), 2009), { status: 409 });
  assert.equal(g.hints!.uses.length, 2);
});

test("bot hints default off and every player can opt in", () => {
  for (const game of [
    startBot("David", "Pip", "w", "Untimed", 0),
    startBot("David", "Pip", "w", "Untimed", 0, 0),
  ]) {
    assert.equal(game.hints, undefined);
    assert.equal(canHint(game), false);
    assert.equal(revealHints(game, ["e2e4"], 1), game);
  }
  assert.equal(startBot("Jason", "Pip", "w", "Untimed", 0, 3).hints?.limit, 3);
});

test("both sides can spend once per turn, only on legal suggestions, with a one-ply trace", () => {
  const game = startBot("David", "Bolt", "w", "Untimed", 0, 1);
  assert.equal(revealHints(game, [], 1), game);
  assert.equal(revealHints(game, ["e2e6", "e7e5"], 1), game);
  const white = revealHints(game, ["e2e4", "e2e4", "d2d4", "g1f3", "c2c4"], 1);
  assert.deepEqual(
    hintsAt(white)?.map((m) => m.san),
    ["d4", "e4", "Nf3"],
  );
  assert.equal(revealHints(white, ["d2d4"], 2), white);
  assert.equal(hintsLeft(white.hints!, "w"), 0);
  assert.equal(hintsLeft(white.hints!, "b"), 1);
  const moved = botPly(white, { from: "d2", to: "d4" }, 3);
  assert.equal(playedHint(moved, 1)?.move.san, "d4");
  assert.equal(hintsAt(moved), undefined);
  assert.ok(botWantsHint(moved));
  const black = revealHints(moved, ["g8f6"], 4);
  assert.equal(hintsLeft(black.hints!, "b"), 0);
  assert.equal(playedHint(black, 1)?.move.san, "d4");
  const reply = botPly(black, { from: "e7", to: "e5" }, 5);
  assert.equal(playedHint(reply, 2), undefined);
  assert.equal(canHint(reply), false);
  assert.equal("hints" in botReport(reply), false);
  assert.deepEqual(botReport(reply).hintsUsed, { w: 1, b: 1 });
  const undo = takeBack(reply)!;
  assert.equal(hintsLeft(undo.hints!, "w"), 0);
  assert.deepEqual(hintsAt(undo), hintsAt(white));
  const branch = botPly(undo, { from: "c2", to: "c4" }, 6);
  assert.equal(hintsAt(branch), undefined);
  assert.equal(playedHint(branch, 1), undefined);
  assert.equal(botWantsHint(branch), false);
});

test("changing the engine ranking cannot reveal a favorite in the UI or change arrow placement", () => {
  const game = startBot("David", "Pip", "b", "Untimed", 0, 1);
  for (const ranking of [
    ["e2e4", "e2e3", "d2d4"],
    ["d2d4", "e2e3", "e2e4"],
  ]) {
    const shown = revealHints(game, ranking, 1);
    const display = ["d2d4", "e2e3", "e2e4"];
    assert.deepEqual(hintsAt(shown)?.map(uci), display);
    assert.equal(uci(botHintMove(shown)!), ranking[0]);
    const next = botPly(shown, { from: "e2", to: "e3" }, 2);
    assert.deepEqual(playedHint(next, 1)?.choices.map(uci), display);
  }
});

test("Black's hint does not start the clock, restart a timer or outlive the game", () => {
  const start = startBot("David", "Nova", "b", "3+2", 0, 3);
  assert.equal(botWantsHint(start), false);
  const game = botPly(start, { from: "e2", to: "e4" }, 500);
  const hint = revealHints(game, ["c7c5"], 2000);
  assert.equal(hint.since, 500);
  assert.equal(hintsLeft(hint.hints!, "b"), 2);
  assert.equal(hintsLeft(hint.hints!, "w"), 3);
  assert.equal(revealHints(hint, ["c7c5"], 2500), hint);
  assert.equal(revealHints(game, ["c7c5"], 180500), game);
  const finished = endBot(game, 3000, "Resignation");
  assert.equal(revealHints(finished, ["c7c5"], 4000), finished);
});

test("the actual promotion must match the suggested piece", () => {
  let game = startBot("David", "Pip", "w", "Untimed", 0, 2);
  for (const [from, to] of [
    ["a2", "a4"],
    ["h7", "h5"],
    ["a4", "a5"],
    ["h5", "h4"],
    ["a5", "a6"],
    ["h4", "h3"],
    ["a6", "b7"],
    ["h3", "g2"],
  ] as const) {
    game = botPly(game, { from, to }, 100);
  }
  const hint = revealHints(game, ["b7a8q", "b7a8r"], 200);
  assert.deepEqual(hintsAt(hint)?.map(uci), ["b7a8q"]);
  for (const promotion of ["q", "n"]) {
    const next = botPly(hint, { from: "b7", to: "a8", promotion }, 300);
    assert.equal(!!playedHint(next, next.moves.length), promotion === "q");
  }
});

test("Stockfish MultiPV keeps competitive root moves and prioritizes forced mate", () => {
  const variations = new Map();
  for (const info of [
    "info depth 18 seldepth 23 multipv 1 score cp 28 nodes 150 pv e2e4 c7c5",
    "info depth 17 seldepth 20 multipv 2 score cp 19 nodes 200 pv d2d4 g8f6",
    "info depth 17 seldepth 21 multipv 3 score cp -188 nodes 300 pv f2f3 e7e5",
  ]) {
    const pv = readVariation(info)!;
    variations.set(pv.rank, pv);
  }
  assert.deepEqual(suggestions("e2e4", variations), ["e2e4", "d2d4"]);
  assert.deepEqual(suggestions("g1f3", variations), ["g1f3"]);
  variations.set(
    1,
    readVariation("info depth 18 seldepth 20 multipv 1 score mate 1 nodes 303 pv d8h4"),
  );
  assert.deepEqual(suggestions("d8h4", variations), ["d8h4"]);
  variations.set(
    2,
    readVariation("info depth 18 seldepth 20 multipv 2 score mate 1 nodes 305 pv d8d1"),
  );
  assert.deepEqual(suggestions("d8h4", variations), ["d8h4", "d8d1"]);
  assert.equal(
    readVariation("info depth 18 seldepth 21 multipv 1 score cp 29 lowerbound nodes 304 pv e2e4"),
    undefined,
  );
});
