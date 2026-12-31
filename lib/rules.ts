import { randomUUID, randomInt } from "node:crypto";
import { canHint, hintLimits, hintsAt, revealHints, type HintLimit } from "./hints";
import {
  type Match,
  type Player,
  type Mode,
  type Command,
  type Reason,
  type Step,
  turn,
  turnSerial,
  side,
  quickChats,
  giftSeconds,
  giftDisplayMs,
  hintTimeoutMs,
  opposite,
  remaining,
  runningClock,
  gameOver,
  replay,
  modes,
  dailyMs,
  players,
} from "./chess";

export class ClubError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export function challenge(
  creator: Player,
  opponent: Player,
  mode: Mode,
  now: number,
  white = randomInt(2) === 0,
  hints: HintLimit = 0,
): Match {
  if (!hintLimits.includes(hints)) throw new ClubError("Choose 0 to 3 hints per player.");
  if (
    !players.includes(opponent) ||
    opponent === creator ||
    typeof mode !== "string" ||
    !Object.hasOwn(modes, mode)
  ) {
    throw new ClubError("Pick a player and time control.");
  }
  const time = modes[mode][0] * 60000;
  return {
    id: randomUUID(),
    creator,
    mode,
    status: "waiting",
    w: white ? creator : opponent,
    b: white ? opponent : creator,
    created: now,
    started: 0,
    since: 0,
    ended: null,
    clock: { w: time, b: time },
    moves: [],
    winner: null,
    reason: null,
    offer: null,
    ...(hints ? { hints: { limit: hints, uses: [] } } : {}),
  };
}

// Check both before starting the engine and under the write lock once it returns.
// A second tab may already have revealed this position while we were searching.
export function needsHint(g: Match, me: Player, ply: number, now: number) {
  if (
    g.status !== "active" ||
    g[turn(g)] !== me ||
    turnSerial(g) !== ply ||
    remaining(g, turn(g), now) <= 0
  ) {
    throw new ClubError("Hints are only available on your current turn.", 409);
  }
  if (hintsAt(g)) return false;
  if (!canHint(g)) throw new ClubError("No hints available for this game.", 409);
  return true;
}

function finish(g: Match, now: number, reason: Reason, winner: Player | null) {
  const c = turn(g);
  g.clock[c] = remaining(g, c, now);
  g.ended = now;
  g.status = "finished";
  g.reason = reason;
  g.winner = winner;
  g.offer = null;
  delete g.takeback;
  delete g.takebackResult;
  delete g.chat;
  delete g.gifts;
  delete g.hintStarted;
}

export function expire(g: Match, now: number) {
  const c = runningClock(g);
  if (!c || remaining(g, c, now) > 0) return false;
  const other = opposite(c);
  const pieces = replay(g.moves)
    .board()
    .flat()
    .filter((p) => p?.color === other && p.type !== "k");
  const insufficient = !pieces.length || (pieces.length === 1 && ["b", "n"].includes(pieces[0]!.type));
  finish(g, g.since + g.clock[c], "Time", insufficient ? null : g[other]);
  return true;
}

export function play(
  g: Match,
  me: Player,
  cmd: Exclude<Command, { action: "challenge" }>,
  now: number,
  engineMoves: string[] = [],
) {
  if (cmd.id !== g.id || (me !== g.w && me !== g.b)) throw new ClubError("Match unavailable.", 404);
  if (expire(g, now)) return g;
  if (g.status === "waiting" && cmd.action === "accept" && me !== g.creator) {
    // Daily opponents need never be online together.
    g.status = g.mode === "24h" ? "active" : "ready";
    return g;
  }
  if (g.status === "ready" && cmd.action === "start" && me === g.creator) {
    g.status = "active";
    return g;
  }
  if (g.status === "waiting" || g.status === "ready") {
    if (cmd.action === "cancel") return null;
    throw new ClubError("The game hasn't started.");
  }
  if (g.status !== "active") throw new ClubError("This game is over.");
  if (cmd.action === "hint") {
    if (!needsHint(g, me, cmd.ply, now)) return g;
    const updated = revealHints(g, engineMoves, now);
    if (updated === g) throw new ClubError("Hint unavailable. No hint spent.", 503);
    g.hints = updated.hints;
    delete g.hintStarted;
    return g;
  }
  if (cmd.action === "give-time") {
    const recipient = opposite(side(g, me));
    g.clock[recipient] += giftSeconds * 1000;
    const gifts = (g.gifts ??= {});
    const previous = gifts[recipient];
    const recent = previous && now - previous.at < giftDisplayMs ? previous.seconds : 0;
    gifts[recipient] = { seconds: recent + giftSeconds, at: now };
    return g;
  }
  if (cmd.action === "chat") {
    if (!quickChats.includes(cmd.text)) throw new ClubError("Choose a quick chat message.");
    const chats = (g.chat ??= {});
    const sender = side(g, me);
    // Each tap needs its own receipt, even if two arrive in the same millisecond.
    const at = Math.max(now, (chats[sender]?.at ?? -1) + 1);
    chats[sender] = { text: cmd.text, at };
    return g;
  }
  if (!g.moves.length && cmd.action !== "move") {
    if (cmd.action === "cancel") return null;
    throw new ClubError("White hasn't made the first move yet.");
  }
  const c = turn(g);
  if (cmd.action === "request-takeback") {
    if (cmd.ply !== turnSerial(g) || me === g[c] || g.takeback)
      throw new ClubError("You can only request your last move before your opponent replies.", 409);
    g.takeback = { by: me, id: randomUUID() };
    delete g.takebackResult;
  } else if (
    cmd.action === "accept-takeback" ||
    cmd.action === "decline-takeback" ||
    cmd.action === "withdraw-takeback"
  ) {
    if (!g.takeback || g.takeback.id !== cmd.requestId)
      throw new ClubError("That takeback is no longer pending.", 409);
    if ((cmd.action === "withdraw-takeback") !== (me === g.takeback.by))
      throw new ClubError("That action is unavailable.");
    if (cmd.action === "accept-takeback") {
      // The mover already spent their thinking time. Undo only their increment.
      // Restart from the stored clocks so the other player recovers the time
      // spent considering the request and both players keep all gifts.
      g.moves.pop();
      delete g.hintStarted;
      g.clock[turn(g)] -= modes[g.mode][1] * 1000;
      g.rewinds = (g.rewinds ?? 0) + 1;
      g.since = g.moves.length ? now : 0;
      if (!g.moves.length) g.started = 0;
      g.offer = null;
    }
    if (cmd.action !== "withdraw-takeback")
      g.takebackResult = { accepted: cmd.action === "accept-takeback", at: now };
    delete g.takeback;
  } else if (cmd.action === "resign") {
    finish(g, now, "Resignation", me === g.w ? g.b : g.w);
  } else if (cmd.action === "draw") {
    if (g.offer && g.offer !== me) finish(g, now, "Agreement", null);
    else g.offer = me;
  } else if (cmd.action === "decline" && g.offer) {
    g.offer = null;
  } else if (cmd.action === "move") {
    if (g[c] !== me || cmd.ply !== turnSerial(g))
      throw new ClubError("The position changed. Try again.", 409);
    if (g.hintStarted !== undefined && now < g.hintStarted + hintTimeoutMs)
      throw new ClubError("Wait for the hint before moving.", 409);
    delete g.hintStarted;
    const board = replay(g.moves);
    const { from, to, promotion } = cmd.step || ({} as Step);
    if (
      !/^[a-h][1-8]$/.test(from) ||
      !/^[a-h][1-8]$/.test(to) ||
      (promotion !== undefined && !/^[qrbn]$/.test(promotion))
    )
      throw new ClubError("Invalid move.");
    let move;
    try {
      move = board.move({ from, to, promotion });
    } catch {
      throw new ClubError("That move isn't legal.");
    }
    // Refill the mover for their next turn. Gifts to the other side still apply.
    g.clock[c] = g.mode === "24h" ? dailyMs : remaining(g, c, now) + modes[g.mode][1] * 1000;
    if (!g.moves.length) g.started = now;
    g.since = now;
    g.moves.push({ from: move.from, to: move.to, promotion: move.promotion, san: move.san });
    delete g.takeback;
    delete g.takebackResult;
    if (g.offer !== me) g.offer = null;
    const reason = gameOver(board);
    if (reason) finish(g, now, reason, reason === "Checkmate" ? me : null);
  } else {
    throw new ClubError("That action is unavailable.");
  }
  return g;
}
