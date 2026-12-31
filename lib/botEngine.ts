import { ai } from "js-chess-engine";
import { Chess } from "chess.js";
import type { ClassicBot } from "./bots";
import type { Step } from "./chess";

const strength = {
  Pip: { level: 1, randomness: 160 },
  Bolt: { level: 3, randomness: 55 },
  Nova: { level: 4, randomness: 10 },
} as const;

export function chooseMove(fen: string, bot: ClassicBot): Step {
  const legal = new Chess(fen).moves({ verbose: true });
  if (!legal.length) throw new Error("No legal moves");
  const { move } = ai(fen, { ...strength[bot], play: false, ttSizeMB: 4 });
  // chess.js is the source of truth for castling, en passant and promotions.
  const selected = legal.find(
    (m) => move[m.from.toUpperCase()] === m.to.toUpperCase() && (!m.promotion || m.promotion === "q"),
  );
  const { from, to, promotion } = legal.find((m) => m.san.endsWith("#")) ?? selected ?? legal[0];
  return { from, to, promotion };
}
