import assert from "node:assert/strict";
import test from "node:test";
import { botPly, botReport, endBot, startBot, takeBack } from "../lib/bots";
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

test("hint preview defaults off and is limited to David's bot games", () => {
  for (const game of [
    startBot("David", "Pip", "w", "Untimed", 0),
    startBot("David", "Pip", "w", "Untimed", 0, 0),
    startBot("Jason", "Pip", "w", "Untimed", 0, 3),
  ]) {
    assert.equal(game.hints, undefined);
    assert.equal(canHint(game), false);
    assert.equal(revealHints(game, ["e2e4"], 1), game);
  }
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
