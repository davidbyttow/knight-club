import { Chess, type Move, type Square } from "chess.js";
import type { Step } from "./chess";

// A premove can depend on the reply, including a recapture onto a friendly
// piece's square or an en passant capture that isn't available yet. Search
// only for the selected piece and never mutate the board on screen.
export function premoveTargets(board: Chess, from: Square): Move[] {
  const piece = board.get(from);
  if (!piece || piece.color === board.turn()) return [];
  const trial = new Chess(board.fen());
  const targets = new Map<Square, Move>();
  for (const reply of trial.moves({ verbose: true })) {
    if (reply.to === from) continue;
    trial.move(reply);
    if (trial.get(from)?.color === piece.color) {
      for (const move of trial.moves({ square: from, verbose: true })) {
        targets.set(move.to, move);
      }
    }
    trial.undo();
  }
  return [...targets.values()];
}

export function legalPremove(board: Chess, step: Step) {
  return board
    .moves({ square: step.from, verbose: true })
    .find((m) => m.to === step.to && m.promotion === step.promotion);
}
