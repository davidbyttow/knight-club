import { createHmac, timingSafeEqual } from "node:crypto";
import postgres from "postgres";
import {
  type Command,
  type Match,
  type Summary,
  type Player,
  type ClubData,
  players,
  opponent,
  incomingChat,
  actionPlayer,
  gamePriority,
  hintTimeoutMs,
  turnSerial,
  turn,
} from "./chess";
import { challenge, ClubError, expire, needsHint, play } from "./rules";
import { hintTerms } from "./hints";
import { serverHints } from "./serverStockfish";
import { supabaseCA } from "./ca";
import { isAvatar, type AvatarCommand } from "./avatars";
import type { BotReport, BotResult } from "./bots";
import { scoreBotGame } from "./botResults";

let connection: ReturnType<typeof postgres> | undefined;
export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new ClubError("The database hasn't been configured.", 503);
  return (connection ??= postgres(url, {
    prepare: false,
    max: 3,
    idle_timeout: 20,
    connect_timeout: 8,
    ...(url.includes(".pooler.supabase.com")
      ? { ssl: { ca: supabaseCA, rejectUnauthorized: true } }
      : {}),
  }));
}
function sign(value: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new ClubError("Sign-in isn't configured.", 503);
  return createHmac("sha256", secret).update(value).digest("hex");
}
export const cookie = "knight_session";
export const lifetime = 90 * 86400;
export function sessionToken(me: Player) {
  const payload = me + "." + (Date.now() + lifetime * 1000);
  return payload + "." + sign("session:" + payload);
}
export function session(value?: string) {
  if (!value) return;
  const [name, expires, mac] = value.split(".");
  if (
    !players.includes(name as Player) ||
    !(Number(expires) > Date.now()) ||
    !/^[0-9a-f]{64}$/.test(mac)
  )
    return;
  if (timingSafeEqual(Buffer.from(mac), Buffer.from(sign("session:" + name + "." + expires))))
    return name as Player;
}
export async function authenticate(code: string, ip: string) {
  if (typeof code !== "string" || !/^\d{4}$/.test(code)) throw new ClubError("Enter four digits.");
  const codes = players.map((p) => process.env[p.toUpperCase() + "_CODE"]);
  if (new Set(codes).size !== players.length || codes.some((c) => !c || !/^\d{4}$/.test(c))) {
    throw new ClubError("Sign-in isn't configured.", 503);
  }
  const sql = database();
  const bucket = sign("login:" + ip);
  await sql`delete from knight_club.attempts where expires < now()`;
  const counts = await sql`
    insert into knight_club.attempts as a (bucket, tries, expires)
    values ('club', 1, now() + interval '10 minutes'), (${bucket}, 1, now() + interval '10 minutes')
    on conflict (bucket) do update set tries = a.tries + 1 returning bucket, tries`;
  if (counts.some((c) => c.tries > (c.bucket === "club" ? 45 : 8))) {
    throw new ClubError("Too many tries. Try again in 10 minutes.", 429);
  }
  const matches = codes.map((c) => timingSafeEqual(Buffer.from(c!), Buffer.from(code)));
  const me = players[matches.indexOf(true)];
  if (!me) throw new ClubError("Incorrect code. Try again.", 401);
  await sql`delete from knight_club.attempts where bucket = ${bucket}`;
  return me;
}

export function realtime() {
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (url && key) return { url, key, topic: "club-" + sign("refresh").slice(0, 32) };
}
export type Notice = {
  target: Player;
  id: string;
  title: string;
  body: string;
  expires: number;
} & ({ isTurn: boolean; ply: number; chatAt?: never } | { isTurn: false; chatAt: number; ply?: never });

export function noticeFor(game: Match, action: Command["action"], sender?: Player): Notice | undefined {
  if (action === "chat") {
    if (!sender || (sender !== game.w && sender !== game.b)) return;
    const target = opponent(game, sender);
    const message = incomingChat(game, target);
    if (!message) return;
    return {
      target,
      id: game.id,
      isTurn: false,
      title: sender,
      body: message.text,
      chatAt: message.at,
      expires: message.at + 60000,
    };
  }
  const target = actionPlayer(game);
  if (!target) return;
  const other = opponent(game, target);
  const base = { target, id: game.id, ply: turnSerial(game) };
  if (action === "challenge" && game.status === "waiting") {
    return {
      ...base,
      isTurn: false,
      title: other + " challenged you",
      body:
        (game.mode === "24h" ? "24h per move" : game.mode + " blitz") +
        (game.hints ? " · " + hintTerms(game.hints.limit) : "") +
        " · Tap to join the game.",
      expires: game.created + 1800000,
    };
  }
  if (
    action === "accept" &&
    (game.status === "ready" ||
      (game.mode === "24h" && game.status === "active" && target === game.creator))
  ) {
    // Combine acceptance and the first turn when the challenger plays White.
    return {
      ...base,
      isTurn: target === game.w,
      title: target === game.w ? "Your move" : other + " is ready",
      body:
        other +
        " accepted your " +
        game.mode +
        " challenge. Tap to play as " +
        (target === game.w ? "White." : "Black."),
      expires: Date.now() + 1800000,
    };
  }
  if (
    game.status !== "active" ||
    !(
      action === "move" ||
      action === "accept-takeback" ||
      (action === "start" && target !== game.creator)
    )
  )
    return;
  const last = game.moves.at(-1);
  return {
    ...base,
    isTurn: true,
    title: "Your move",
    body:
      action === "accept-takeback"
        ? other + " accepted your takeback. It's your move again."
        : last
          ? other + " played " + last.san + ". Tap to return to the board."
          : other + " is ready. You play White.",
    // White's opening turn has no clock deadline. Use the invitation TTL.
    expires: last ? game.since + game.clock[turn(game)] : Date.now() + 1800000,
  };
}

type ChatReceipt = { action: "seen-chat"; id: string; at: number };

export async function recordBotGame(me: Player, report: BotReport) {
  const result = scoreBotGame(me, report, Date.now());
  const sql = database();
  const saved = await sql`insert into knight_club.bot_results (player, id, result)
    values (${me}, ${result.id}, ${sql.json(result)}) on conflict (player,id) do nothing returning id`;
  return saved.length > 0;
}

export async function club(me: Player, cmd?: Command | ChatReceipt | AvatarCommand) {
  if (cmd?.action !== "hint") return updateClub(me, cmd);
  const db = database();
  // Reserve just this turn across tabs and servers. Release the connection
  // and the club lock before asking Stockfish, so other games can continue.
  const job = await db.begin(async (sql) => {
    await sql`select pg_advisory_xact_lock(51841662)`;
    const [row] = await sql<{ game: Match }[]>`select game from knight_club.matches
      where id::text=${cmd.id} and status='active' and (game->>'w'=${me} or game->>'b'=${me})`;
    if (!row) throw new ClubError("Match unavailable.", 404);
    const { game } = row;
    const now = Date.now();
    if (!needsHint(game, me, cmd.ply, now)) return;
    if (game.hintStarted !== undefined && now < game.hintStarted + hintTimeoutMs) return;
    game.hintStarted = now;
    await sql`update knight_club.matches set game=${sql.json(game)} where id=${game.id}`;
    return { game, started: now };
  });
  if (!job) return updateClub(me);
  try {
    const moves = await serverHints(job.game);
    return await updateClub(me, cmd, { started: job.started, moves });
  } catch (error) {
    // Only release our own search. A newer turn or retry may already be running.
    await db.begin(async (sql) => {
      await sql`select pg_advisory_xact_lock(51841662)`;
      await sql`update knight_club.matches set game=game - 'hintStarted'
        where id=${job.game.id} and game->>'hintStarted'=${String(job.started)}`;
    });
    throw error;
  }
}

async function updateClub(
  me: Player,
  cmd?: Command | ChatReceipt | AvatarCommand,
  hint?: { started: number; moves: string[] },
) {
  const db = database();
  let changed = false;
  const data = await db.begin(async (sql) => {
    // All players share one small lobby. Serialize creation, acceptance,
    // moves and flag falls so no concurrent request can overwrite a result.
    await sql`select pg_advisory_xact_lock(51841662)`;
    const open = await sql<
      { game: Match }[]
    >`select game from knight_club.matches where status <> 'finished'`;
    const now = Date.now();
    const mine = new Map<string, Match>();
    let review: Match | undefined;
    for (const { game } of open) {
      if (expire(game, now)) {
        changed = true;
        await sql`update knight_club.matches set game=${sql.json(game)} where id=${game.id}`;
      } else if ([game.w, game.b].includes(me)) mine.set(game.id, game);
    }
    // Resolve writes exclusively by ID, even if several boards have the same opponent.
    let match = cmd && "id" in cmd ? (mine.get(cmd.id) ?? null) : null;
    if (cmd?.action === "avatar") {
      if (!isAvatar(cmd.avatar)) throw new ClubError("Choose an available avatar.");
      await sql`insert into knight_club.avatars (player, avatar) values (${me}, ${cmd.avatar})
        on conflict (player) do update set avatar=excluded.avatar`;
      changed = true;
    } else if (cmd?.action === "challenge") {
      if (
        [...mine.values()].some(
          (g) =>
            (g.status === "waiting" || g.status === "ready") &&
            g.mode === cmd.mode &&
            opponent(g, me) === cmd.opponent,
        )
      )
        throw new ClubError("This challenge is already in Games.", 409);
      const [last] = await sql`select game->>'w' as white from knight_club.matches
        where game->>'w' in (${me},${cmd.opponent}) and game->>'b' in (${me},${cmd.opponent})
        order by (game->>'created')::bigint desc limit 1`;
      match = challenge(
        me,
        cmd.opponent,
        cmd.mode,
        now,
        last ? last.white !== me : undefined,
        cmd.hints,
      );
      await sql`insert into knight_club.matches (id,game) values (${match.id},${sql.json(match)})`;
      mine.set(match.id, match);
      changed = true;
    } else if (cmd?.action === "seen-chat") {
      // Share the move transaction lock so a concurrent move cannot overwrite
      // a receipt. Only the recipient can silence this exact chat, on any device.
      if (match) {
        const message = incomingChat(match, me);
        if (message && !message.seen && message.at === cmd.at) {
          message.seen = true;
          await sql`update knight_club.matches set game=${sql.json(match)} where id=${match.id}`;
        }
      }
    } else if (cmd?.action === "review") {
      const [row] =
        await sql`select game from knight_club.matches where status='finished' and id::text=${cmd.id}`;
      if (!row) throw new ClubError("Game unavailable.", 404);
      review = row.game;
    } else if (cmd) {
      if (!match) {
        if (
          !open.some(
            ({ game }) =>
              game.status === "finished" && game.id === cmd.id && [game.w, game.b].includes(me),
          )
        )
          throw new ClubError("This challenge has ended.", 409);
      } else {
        if (hint && (match.hintStarted !== hint.started || now >= hint.started + hintTimeoutMs))
          throw new ClubError("Hint expired. No hint spent.", 409);
        match = play(match, me, cmd, now, hint?.moves);
        if (!match || match.status === "finished") mine.delete(cmd.id);
        changed = true;
        if (match) {
          await sql`update knight_club.matches set game=${sql.json(match)} where id=${match.id}`;
          if (match.status === "finished") match = null;
        } else {
          await sql`delete from knight_club.matches where id=${cmd.id}`;
        }
      }
    }
    const matches = [...mine.values()].sort(gamePriority(me));
    const [icons, practice, history] = await Promise.all([
      sql<{ player: Player; avatar: string }[]>`select player, avatar from knight_club.avatars`,
      sql<{ result: BotResult }[]>`select result from knight_club.bot_results`,
      sql<Summary[]>`
      select id, game->>'w' as w, game->>'b' as b, game->>'mode' as mode, game->>'winner' as winner,
      game->>'reason' as reason, (game->>'started')::float8 as started, ended::float8 as ended,
      jsonb_array_length(game->'moves') as plies,
      case when game ? 'hints' then jsonb_build_object(
        'w', jsonb_array_length(jsonb_path_query_array(game, '$.hints.uses[*] ? (@.color == "w")')),
        'b', jsonb_array_length(jsonb_path_query_array(game, '$.hints.uses[*] ? (@.color == "b")'))
      ) end as "hintsUsed"
      from knight_club.matches where status='finished' order by ended desc`,
    ]);
    return {
      me,
      // First names are stable IDs in sessions, past games and subscriptions.
      surnames: Object.fromEntries(
        players.map((p) => [p, process.env[p.toUpperCase() + "_SURNAME"]?.trim()]),
      ),
      avatars: Object.fromEntries(
        icons.filter((row) => isAvatar(row.avatar)).map((row) => [row.player, row.avatar]),
      ),
      matches,
      match: cmd && "id" in cmd ? match : (match ?? matches[0] ?? null),
      // A daily game doesn't occupy either player for the entire day.
      playingElsewhere: [
        ...new Set(
          open.flatMap(({ game }) =>
            game.status === "active" && game.mode !== "24h" && !mine.has(game.id)
              ? [game.w, game.b]
              : [],
          ),
        ),
      ],
      history: Array.from(history),
      botResults: practice.map((row) => row.result),
      now,
      review,
      pushKey: process.env.VAPID_PUBLIC_KEY,
      realtime: realtime(),
    } satisfies ClubData;
  });
  const notice =
    cmd && cmd.action !== "seen-chat" && cmd.action !== "avatar" && data.match
      ? noticeFor(data.match, cmd.action, me)
      : undefined;
  return { data, notice, changed };
}
