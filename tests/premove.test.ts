import test from "node:test";
import assert from "node:assert/strict";
import { Chess, type Square } from "chess.js";
import { legalPremove, premoveTargets } from "../lib/premove";

function after(...moves: string[]) {
  const board = new Chess();
  for (const move of moves) board.move(move);
  return board;
}
const targets = (board: Chess, from: Square) => premoveTargets(board, from).map((m) => m.to);

test("premoves use the waiting player's color without changing the real position", () => {
  const b = after("e4");
  const before = b.fen();
  assert.deepEqual(targets(b, "e7"), []);
  assert.deepEqual(targets(b, "a3"), []);
  assert.ok(targets(b, "g1").includes("f3"));
  assert.ok(!targets(b, "g1").includes("f4"));
  assert.equal(b.fen(), before);
  assert.deepEqual(b.history(), ["e4"]);
});
test("recaptures onto friendly pieces depend on the actual reply", () => {
  const d = after("e4", "d5", "Nc3");
  const take = { from: "c3", to: "e4" } as const;
  assert.ok(targets(d, take.from).includes(take.to));
  d.move("Nf6");
  assert.equal(legalPremove(d, take), undefined);
  d.undo();
  d.move("dxe4");
  assert.equal(legalPremove(d, take)?.captured, "p");
});
test("a check or a captured source cancels a queued move", () => {
  const a = after("e4", "e5", "d3");
  const knight = { from: "g1", to: "f3" } as const;
  assert.ok(targets(a, knight.from).includes(knight.to));
  a.move("Bb4+");
  assert.equal(legalPremove(a, knight), undefined);
  const b = after("e4", "d5", "exd5");
  assert.ok(targets(b, "d5").includes("d6"));
  b.move("Qxd5");
  assert.equal(legalPremove(b, { from: "d5", to: "d6" }), undefined);
});
test("en passant, castling and underpromotion survive validation", () => {
  const a = after("e4", "a6", "e5");
  assert.ok(targets(a, "e5").includes("d6"));
  a.move("d5");
  assert.ok(legalPremove(a, { from: "e5", to: "d6" })?.isEnPassant());
  const b = after("e4", "e5", "Nf3", "Nc6", "Bc4");
  assert.ok(targets(b, "e1").includes("g1"));
  b.move("Nf6");
  assert.ok(legalPremove(b, { from: "e1", to: "g1" })?.isKingsideCastle());
  const c = new Chess("7k/P7/8/8/8/8/8/K7 b - - 0 1");
  assert.ok(targets(c, "a7").includes("a8"));
  c.move("Kh7");
  assert.equal(legalPremove(c, { from: "a7", to: "a8", promotion: "n" })?.promotion, "n");
  assert.equal(legalPremove(c, { from: "a7", to: "a8" }), undefined);
});
