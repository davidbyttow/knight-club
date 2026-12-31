import type { Color } from "chess.js";
import type { BotMatch } from "./bots";
import { remaining, replay, turn, type Match, type Ply, type Step } from "./chess";

export const hintLimits = [0, 1, 2, 3] as const;
export type HintLimit = (typeof hintLimits)[number];
type Game = Match | BotMatch;
export const hintTerms = (limit: HintLimit) => limit + (limit === 1 ? " hint each" : " hints each");
export type Hints = {
  limit: HintLimit;
  uses: { color: Color; position: string; choices: Ply[] }[];
};

export const uci = (step: Step) => step.from + step.to + (step.promotion ?? "");
export const line = (moves: Step[]) => moves.map(uci).join(" ");

export function hintsLeft(hints: Hints, color: Color) {
  return hints.limit - hints.uses.filter((use) => use.color === color).length;
}

export function hintCounts(hints?: Hints) {
  if (!hints) return null;
  const w = hints.uses.filter((use) => use.color === "w").length;
  return { w, b: hints.uses.length - w };
}

// A takeback can lead to a different position at the same ply. Keep the original
// hints spent, but let the player see them again on the exact same line.
function rankedHintsAt(game: Game, ply = game.moves.length) {
  if (!game.hints || ply < 0) return;
  const position = line(game.moves.slice(0, ply));
  return game.hints.uses.find((use) => use.position === position)?.choices;
}

export function botHintMove(game: BotMatch) {
  return rankedHintsAt(game)?.[0];
}

// Sort by source and destination squares for display, including saved games.
// The bot's evaluation order never determines the labels or arrow offsets.
export function hintsAt(game: Game, ply = game.moves.length) {
  return rankedHintsAt(game, ply)
    ?.slice()
    .sort((a, b) => uci(a).localeCompare(uci(b)));
}

export function playedHint(game: Game, ply: number) {
  const last = game.moves[ply - 1];
  const choices = last && hintsAt(game, ply - 1);
  const move = choices?.find((choice) => uci(choice) === uci(last));
  if (move && choices) return { move, choices };
}

export function canHint(game: Game) {
  return (
    !!game.hints &&
    game.status === "active" &&
    hintsLeft(game.hints, turn(game)) > 0 &&
    !rankedHintsAt(game)
  );
}

export function botWantsHint(game: BotMatch) {
  if (!game.hints || game[turn(game)] !== game.bot || !canHint(game)) return false;
  const me = game.w === game.me ? "w" : "b";
  return (
    hintsLeft(game.hints, turn(game)) > hintsLeft(game.hints, me) &&
    !!rankedHintsAt(game, game.moves.length - 1)
  );
}

export function revealHints<T extends Game>(game: T, candidates: string[], now: number): T {
  if (!game.hints || !canHint(game) || !candidates.length) return game;
  const color = turn(game);
  if (game.mode !== "Untimed" && remaining(game, color, now) <= 0) return game;
  const legal = replay(game.moves).moves({ verbose: true });
  const choices: Ply[] = [];
  for (const candidate of candidates) {
    const move = legal.find((m) => uci(m) === candidate);
    if (!move || choices.some((c) => c.from === move.from && c.to === move.to)) continue;
    const { from, to, promotion, san } = move;
    choices.push({ from, to, promotion, san });
    if (choices.length === 3) break;
  }
  if (!choices.length) return game;
  // Only local bots need the engine's ranking. Store friend games in neutral order.
  if (!("bot" in game)) choices.sort((a, b) => uci(a).localeCompare(uci(b)));
  const use = { color, position: line(game.moves), choices };
  return { ...game, hints: { ...game.hints, uses: [...game.hints.uses, use] } };
}
