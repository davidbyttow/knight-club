import { Chess, type Square } from "chess.js";
import { isBot, type BotReport, type BotResult } from "./bots";
import { gameOver, type Player } from "./chess";
import { ClubError } from "./rules";
import { hintLimits } from "./hints";

// Bot play runs on the device. Validate the recorded moves and derive the
// result from the final position. A browser never submits a winner or score.
export function scoreBotGame(me: Player, report: BotReport, now: number): BotResult {
  const { id, bot, mode, white, moves, reason, hintsUsed } = report;
  const invalid = new ClubError("Invalid bot game.");
  if (
    me !== report.me ||
    !isBot(bot) ||
    typeof white !== "boolean" ||
    (hintsUsed != null &&
      ![hintsUsed.w, hintsUsed.b].every((n) => hintLimits.some((limit) => limit === n))) ||
    typeof id !== "string" ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id) ||
    !["Untimed", "3+2", "5+3"].includes(mode) ||
    typeof moves !== "string" ||
    moves.length > 5800
  )
    throw invalid;
  const board = new Chess();
  const steps = moves ? moves.split(" ") : [];
  for (const step of steps) {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(step)) throw invalid;
    try {
      board.move({
        from: step.slice(0, 2) as Square,
        to: step.slice(2, 4) as Square,
        promotion: step[4],
      });
    } catch {
      throw invalid;
    }
  }
  const ended = gameOver(board);
  const last = (board.turn() === "b") === white ? me : bot;
  let winner: BotResult["winner"] = null;
  if (ended) {
    if (reason !== ended) throw invalid;
    if (ended === "Checkmate") winner = last;
  } else if (reason === "Resignation") winner = bot;
  else if (reason === "Time" && mode !== "Untimed" && steps.length) {
    const pieces = board
      .board()
      .flat()
      .filter((p) => p && p.color !== board.turn() && p.type !== "k");
    if (pieces.length > 1 || (pieces.length && !["b", "n"].includes(pieces[0]!.type))) winner = last;
  } else throw invalid;
  return {
    id,
    me,
    bot,
    mode,
    white,
    plies: steps.length,
    ended: now,
    reason,
    winner,
    hintsUsed: hintsUsed ? { w: hintsUsed.w, b: hintsUsed.b } : hintsUsed,
  };
}
