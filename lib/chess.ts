import { Chess, type Color, type Square } from "chess.js";
import type { AvatarId } from "./avatars";
import type { Bot, BotResult } from "./bots";
import type { HintLimit, Hints } from "./hints";

export const players = ["David", "Carlos", "Jason", "Brian", "Keagan"] as const;
export type Player = (typeof players)[number];
export const modes = { "3+2": [3, 2], "5+3": [5, 3], "24h": [24 * 60, 0] } as const;
export type Mode = keyof typeof modes;
export const dailyMs = modes["24h"][0] * 60000;
export const formatMode = (mode: Mode) =>
  mode === "24h" ? "24h per move" : mode.replace("+", " + ") + " Blitz";
export function formatClock(ms: number) {
  if (ms < 10000)
    return "0:" + String(Math.floor(ms / 1000)).padStart(2, "0") + "." + (Math.floor(ms / 100) % 10);
  const s = Math.ceil(ms / 1000);
  if (s >= 3600)
    return Math.floor(s / 3600) + "h " + String(Math.floor(s / 60) % 60).padStart(2, "0") + "m";
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
export type Step = { from: Square; to: Square; promotion?: string };
export type Ply = Step & { san: string };
export const quickChats = [
  "Your move",
  "Takeback?",
  "Mistap",
  "Fucked up",
  "Lmao",
  "Nice move!",
  "One sec",
  "Thanks!",
  "Good luck!",
  "Good game!",
] as const;
export type QuickChat = (typeof quickChats)[number];
export const chatDisplayMs = 6000;
export const giftSeconds = 10;
export const giftDisplayMs = 2100;
// A failed server invocation must never leave a board locked indefinitely.
export const hintTimeoutMs = 10000;
export type TakebackReply = "accept-takeback" | "decline-takeback" | "withdraw-takeback";
export type QuickAction = { action: "give-time" } | { action: "chat"; text: QuickChat };
export type Reason =
  | "Checkmate"
  | "Resignation"
  | "Time"
  | "Stalemate"
  | "Insufficient material"
  | "Repetition"
  | "50-move rule"
  | "Agreement";
export type Match = {
  id: string;
  creator: Player;
  w: Player;
  b: Player;
  mode: Mode;
  status: "waiting" | "ready" | "active" | "finished";
  created: number;
  started: number;
  ended: number | null;
  since: number;
  clock: Record<Color, number>;
  moves: Ply[];
  hints?: Hints;
  hintStarted?: number;
  winner: Player | null;
  reason: Reason | null;
  offer: Player | null;
  takeback?: { by: Player; id: string };
  takebackResult?: { accepted: boolean; at: number };
  rewinds?: number;
  chat?: Partial<Record<Color, { text: QuickChat; at: number; seen?: true }>>;
  gifts?: Partial<Record<Color, { seconds: number; at: number }>>;
};
export type Summary = Pick<
  Match,
  "id" | "w" | "b" | "mode" | "winner" | "reason" | "started" | "ended"
> & { plies: number; hintsUsed?: Record<Color, number> | null };
export type Command =
  | { action: "challenge"; opponent: Player; mode: Mode; hints?: HintLimit }
  | { action: "hint"; id: string; ply: number }
  | { action: "accept" | "cancel" | "start" | "resign" | "draw" | "decline" | "review"; id: string }
  | ({ id: string } & QuickAction)
  | { action: "request-takeback"; id: string; ply: number }
  | { action: TakebackReply; id: string; requestId: string }
  | { action: "move"; id: string; ply: number; step: Step };
// A visible tab reports the board creation time, the bot name or null when away.
// Older tabs only report the player.
export type PlayerSession = { player: Player; board?: number | Bot | null };
export type ClubData = {
  me: Player;
  surnames?: Partial<Record<Player, string>>;
  avatars?: Partial<Record<Player, AvatarId>>;
  // The open board is local to this tab. All of the player's games sync together.
  match: Match | null;
  matches?: Match[];
  playingElsewhere: Player[];
  history: Summary[];
  botResults?: BotResult[];
  now: number;
  review?: Match;
  pushKey?: string;
  realtime?: { url: string; key: string; topic: string };
};
export const opposite = (c: Color) => (c === "w" ? "b" : "w");
export const side = (g: Pick<Match, "w">, me: Player) => (g.w === me ? "w" : "b");
export const opponent = (g: Match, me: Player) => g[opposite(side(g, me))];
export function incomingChat(g: Match, me: Player) {
  if (g.status !== "active" || (g.w !== me && g.b !== me)) return;
  return g.chat?.[opposite(side(g, me))];
}
export const turn = (g: Pick<Match, "moves">): Color => (g.moves.length % 2 ? "b" : "w");
// Count an undo as a new turn as well. A replayed move must never reuse an
// old move's command or notification acknowledgement, even on the same square.
export const turnSerial = (g: Pick<Match, "moves" | "rewinds">) =>
  g.moves.length + 2 * (g.rewinds ?? 0);
export function openGames(data: ClubData) {
  return data.matches ?? (data.match ? [data.match] : []);
}

export function actionPlayer(game: Match): Player | null {
  if (game.status === "waiting") return opponent(game, game.creator);
  if (game.status === "ready") return game.creator;
  if (game.status === "active") return game[turn(game)];
  return null;
}

export function gamePriority(me: Player) {
  function deadline(g: Match) {
    const color = runningClock(g);
    return color ? g.since + g.clock[color] : Infinity;
  }
  return (a: Match, b: Match) =>
    Number(actionPlayer(b) === me) - Number(actionPlayer(a) === me) ||
    deadline(a) - deadline(b) ||
    b.created - a.created;
}

type ClockState = Pick<Match, "status" | "moves" | "clock" | "since"> & { mode: Mode | "Untimed" };

// White has the turn when the board opens, but only a committed move starts a clock.
export function runningClock(g: ClockState): Color | undefined {
  if (g.status === "active" && g.mode !== "Untimed" && g.moves.length > 0) return turn(g);
}

export function remaining(g: ClockState, color: Color, now: number) {
  const elapsed = runningClock(g) === color ? Math.max(0, now - g.since) : 0;
  return Math.max(0, g.clock[color] - elapsed);
}

export function replay(moves: Step[], end = moves.length) {
  const game = new Chess();
  for (let i = 0; i < end; i++) game.move(moves[i]);
  return game;
}

export function gameOver(board: Chess): Reason | null {
  if (board.isCheckmate()) return "Checkmate";
  if (board.isStalemate()) return "Stalemate";
  if (board.isInsufficientMaterial()) return "Insufficient material";
  if (board.isThreefoldRepetition()) return "Repetition";
  if (board.isDrawByFiftyMoves()) return "50-move rule";
  return null;
}

export function ranking(history: Summary[]) {
  return players
    .map((name) => {
      const games = history.filter((g) => g.w === name || g.b === name);
      const wins = games.filter((g) => g.winner === name).length;
      const draws = games.filter((g) => !g.winner).length;
      const hintsUsed = games.reduce((total, g) => total + (g.hintsUsed?.[side(g, name)] ?? 0), 0);
      return { name, wins, draws, losses: games.length - wins - draws, hintsUsed };
    })
    .sort((a, b) => b.wins - a.wins || b.draws - a.draws || a.losses - b.losses);
}
