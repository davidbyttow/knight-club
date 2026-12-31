import type { Color } from "chess.js";
import { hintLimits, hintCounts, type HintLimit, type Hints } from "./hints";
import {
  gameOver,
  modes,
  opposite,
  remaining,
  replay,
  turn,
  type Mode,
  type Player,
  type Ply,
  type Reason,
  type Step,
} from "./chess";

export const classicBots = ["Pip", "Bolt", "Nova"] as const;
export type ClassicBot = (typeof classicBots)[number];
export const bots = [...classicBots, "IM"] as const;
export type Bot = (typeof bots)[number];
export const imElo = 2000;
export const difficulty = { Pip: "Easy", Bolt: "Medium", Nova: "Hard", IM: "Extra hard" } as const;
export const isBot = (name: string): name is Bot => bots.some((bot) => bot === name);
export type BotMode = Exclude<Mode, "24h"> | "Untimed";
export type BotMatch = {
  id: string;
  bot: Bot;
  me: Player;
  w: Player | Bot;
  b: Player | Bot;
  mode: BotMode;
  status: "active" | "finished";
  clock: Record<Color, number>;
  since: number;
  moves: Ply[];
  winner: Player | Bot | null;
  reason: Reason | null;
  hints?: Hints;
};

export function startBot(
  me: Player,
  bot: Bot,
  color: Color,
  mode: BotMode,
  now: number,
  limit: HintLimit = 0,
): BotMatch {
  const time = mode === "Untimed" ? 0 : modes[mode][0] * 60000;
  return {
    id: crypto.randomUUID(),
    me,
    bot,
    mode,
    status: "active",
    w: color === "w" ? me : bot,
    b: color === "b" ? me : bot,
    clock: { w: time, b: time },
    since: now,
    moves: [],
    winner: null,
    reason: null,
    ...(limit && hintLimits.includes(limit) ? { hints: { limit, uses: [] } } : {}),
  };
}

export function endBot(game: BotMatch, now: number, reason: "Resignation" | "Time"): BotMatch {
  const color = turn(game);
  const left = remaining(game, color, now);
  if (reason === "Time" && (game.mode === "Untimed" || left > 0)) return game;
  let winner: BotMatch["winner"] = game.bot;
  if (game.mode !== "Untimed" && left === 0) {
    reason = "Time";
    const pieces = replay(game.moves)
      .board()
      .flat()
      .filter((p) => p && p.color !== color && p.type !== "k");
    winner =
      pieces.length === 0 || (pieces.length === 1 && ["b", "n"].includes(pieces[0]!.type))
        ? null
        : game[opposite(color)];
  }
  return { ...game, status: "finished", clock: { ...game.clock, [color]: left }, reason, winner };
}

export function botPly(game: BotMatch, step: Step, now: number): BotMatch {
  if (game.status !== "active") return game;
  const color = turn(game);
  const left = remaining(game, color, now);
  if (game.mode !== "Untimed" && left === 0) return endBot(game, now, "Time");
  const board = replay(game.moves);
  const { from, to, promotion, san } = board.move(step);
  const reason = gameOver(board);
  const increment = game.mode === "Untimed" ? 0 : modes[game.mode][1] * 1000;
  return {
    ...game,
    moves: [...game.moves, { from, to, promotion, san }],
    status: reason ? "finished" : "active",
    reason,
    winner: reason === "Checkmate" ? game[color] : null,
    clock: { ...game.clock, [color]: left + increment },
    since: now,
  };
}

// Return to the position before the last human move, including while the bot is thinking.
export function takeBack(game: BotMatch): BotMatch | undefined {
  if (game.mode !== "Untimed" || game.status !== "active") return;
  const count = game[turn(game)] === game.bot ? 1 : 2;
  if (game.moves.length < count) return;
  return { ...game, moves: game.moves.slice(0, -count) };
}
export type BotReport = ReturnType<typeof botReport>;
export function botReport(game: BotMatch) {
  return {
    action: "bot-result" as const,
    id: game.id,
    me: game.me,
    bot: game.bot,
    mode: game.mode,
    white: game.w === game.me,
    moves: game.moves.map((m) => m.from + m.to + (m.promotion ?? "")).join(" "),
    reason: game.reason,
    hintsUsed: hintCounts(game.hints),
  };
}
export type BotResult = Pick<BotMatch, "id" | "me" | "bot" | "mode" | "winner" | "reason"> & {
  white: boolean;
  plies: number;
  ended: number;
  hintsUsed?: Record<Color, number> | null;
};
