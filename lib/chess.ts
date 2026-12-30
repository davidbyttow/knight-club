import { Chess, type Color, type Square } from "chess.js";

export const players = ["David", "Carlos", "Jason", "Brian", "Keagan"] as const;
export type Player = (typeof players)[number];
export const modes = { "3+2": [3, 2], "5+3": [5, 3] } as const;
export type Mode = keyof typeof modes;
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
> & { plies: number };
export type Command =
  | { action: "challenge"; opponent: Player; mode: Mode }
  | { action: "accept" | "cancel" | "start" | "resign" | "draw" | "decline" | "review"; id: string }
  | ({ id: string } & QuickAction)
  | { action: "request-takeback"; id: string; ply: number }
  | { action: TakebackReply; id: string; requestId: string }
  | { action: "move"; id: string; ply: number; step: Step };
// A visible tab reports the creation time of the live board on screen, or null
// elsewhere in the app. Older tabs only report the player.
export type PlayerSession = { player: Player; board?: number | null };
export type ClubData = {
  me: Player;
  surnames?: Partial<Record<Player, string>>;
  match: Match | null;
  playingElsewhere: Player[];
  history: Summary[];
  now: number;
  review?: Match;
  pushKey?: string;
  realtime?: { url: string; key: string; topic: string };
};
export const opposite = (c: Color) => (c === "w" ? "b" : "w");
export const side = (g: Match, me: Player) => (g.w === me ? "w" : "b");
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
// Each player has at most one open game. Its current action determines the badge.
export function actionPlayer(game: Match): Player | null {
  if (game.status === "waiting") return opponent(game, game.creator);
  if (game.status === "ready") return game.creator;
  if (game.status === "active") return game[turn(game)];
  return null;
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
      return { name, wins, draws, losses: games.length - wins - draws };
    })
    .sort((a, b) => b.wins - a.wins || b.draws - a.draws || a.losses - b.losses);
}
