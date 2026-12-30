import push, { type PushSubscription } from "web-push";
import { setTimeout as delay } from "node:timers/promises";
import { type Notice, database, realtime } from "./server";
import { ClubError } from "./rules";
import { actionPlayer, incomingChat, turn, turnSerial, type Match, type Player } from "./chess";

export function validSubscription(sub: PushSubscription) {
  if (!sub || typeof sub.endpoint !== "string" || sub.endpoint.length > 1800) return false;
  try {
    const u = new URL(sub.endpoint);
    return (
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(
        u.hostname,
      ) &&
      /^[a-zA-Z0-9_-]{87}=?$/.test(sub.keys?.p256dh) &&
      /^[a-zA-Z0-9_-]{22}={0,2}$/.test(sub.keys?.auth)
    );
  } catch {
    return false;
  }
}

export function pushConfigured() {
  return !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);
}

export async function device(me: Player, sub: PushSubscription, remove: boolean) {
  const sql = database();
  if (remove) {
    if (sub?.endpoint)
      await sql`delete from knight_club.devices where player=${me} and endpoint=${sub.endpoint}`;
    return;
  }
  if (!pushConfigured()) throw new ClubError("Alerts are unavailable on this server.", 503);
  if (!validSubscription(sub)) throw new ClubError("Unsupported notification service.");
  await sql`insert into knight_club.devices (endpoint,player,subscription)
    values (${sub.endpoint},${me},${sql.json(sub)})
    on conflict (endpoint) do update set player=excluded.player,subscription=excluded.subscription,updated=now()`;
}

export async function acknowledgeTurn(me: Player, id: string, ply: number) {
  if (typeof id !== "string" || !Number.isSafeInteger(ply) || ply < 0 || ply > 2147483647)
    throw new ClubError("Invalid turn.");
  const sql = database();
  const color = ply % 2 ? "b" : "w";
  // Only acknowledge the exact position the player has seen. A late request
  // cannot silence a future move or overwrite the game itself.
  await sql`update knight_club.matches set seen_ply=${ply}
    where id::text=${id} and status='active' and game->>${color}::text=${me}
      and jsonb_array_length(game->'moves') + 2 * coalesce((game->>'rewinds')::int, 0) = ${ply}
      and seen_ply is distinct from ${ply}`;
}

export async function notify(notice?: Notice) {
  const rt = realtime();
  // The channel is just a wake-up signal. All game data comes from the signed-in API.
  const signal =
    rt &&
    fetch(rt.url + "/realtime/v1/api/broadcast", {
      method: "POST",
      headers: { apikey: rt.key, "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ topic: rt.topic, event: "refresh", payload: {} }] }),
      signal: AbortSignal.timeout(4000),
    })
      .then((r) => {
        if (!r.ok) console.error("Realtime status", r.status);
      })
      .catch(() => console.error("Realtime unavailable"));
  await Promise.all([signal, notice && sendPush(notice)]);
}
type Payload = {
  id?: string;
  title: string;
  body: string;
  test?: boolean;
  chatAt?: number;
  badge?: number;
};

async function deliver(sub: PushSubscription, message: Payload, ttl: number) {
  if (!validSubscription(sub)) throw new ClubError("Invalid subscription.");
  const sql = database();
  // Push services coalesce queued messages by topic (at most 32 characters).
  // Keep the game's turn alert independent from its latest chat.
  const topic = message.id?.replaceAll("-", "") ?? "knight-club-test";
  try {
    await push.sendNotification(sub, JSON.stringify(message), {
      vapidDetails: {
        publicKey: process.env.VAPID_PUBLIC_KEY!,
        privateKey: process.env.VAPID_PRIVATE_KEY!,
        subject: process.env.VAPID_SUBJECT!,
      },
      TTL: ttl,
      topic: message.chatAt === undefined ? topic : "chat-" + topic.slice(5),
      timeout: 6500,
      urgency: "high",
    });
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) {
      await sql`delete from knight_club.devices where endpoint=${sub.endpoint} and subscription=${sql.json(sub)}`;
      throw new ClubError("This subscription expired. Turn alerts on again.", 410);
    }
    console.error("Push delivery failed", status ?? "network");
    throw new ClubError("The push service couldn’t accept this alert. Try again.", 502);
  }
}

export async function testDevice(me: Player, sub: PushSubscription) {
  if (!pushConfigured()) throw new ClubError("Alerts are unavailable on this server.", 503);
  if (!validSubscription(sub)) throw new ClubError("Turn on alerts first.", 400);
  // Never broadcast a test to the other devices using this player's code.
  const sql = database();
  const [row] = await sql`select subscription from knight_club.devices
    where player=${me} and endpoint=${sub.endpoint} and subscription->'keys'=${sql.json(sub.keys)}`;
  if (!row) throw new ClubError("Reconnect alerts on this device.", 410);
  await deliver(
    row.subscription,
    { test: true, title: "Knight Club test", body: "Game alerts are working on this device." },
    60,
  );
}

export function pendingNotice(n: Notice, game: Match, seenPly: number | null) {
  if (game.id !== n.id || game.status === "finished") return false;
  if (n.chatAt !== undefined) {
    const chat = incomingChat(game, n.target);
    return chat?.at === n.chatAt && !chat.seen;
  }
  return seenPly !== n.ply && turnSerial(game) === n.ply && actionPlayer(game) === n.target;
}

async function sendPush(n: Notice) {
  if (!pushConfigured()) return;
  // Realtime starts immediately. Give a visible client time to render the update
  // and acknowledge it before issuing a user-visible Web Push. This runs in
  // after(), outside the move transaction and the response to the player.
  if (n.isTurn || n.chatAt !== undefined) await delay(1800);
  const sql = database();
  const rows = await sql<{ subscription: PushSubscription; game: Match; seen_ply: number | null }[]>`
    select d.subscription, m.game, m.seen_ply from knight_club.devices d
    join knight_club.matches m on m.id=${n.id}
    where d.player=${n.target} and m.status <> 'finished'
    order by d.updated desc limit 12`;
  const game = rows[0]?.game;
  if (!game || !pendingNotice(n, game, rows[0].seen_ply)) return;
  const badge =
    n.chatAt === undefined
      ? (
          await sql<{ game: Match }[]>`select game from knight_club.matches
        where status <> 'finished' and ${n.target} in (game->>'w',game->>'b')`
        ).filter((row) => actionPlayer(row.game) === n.target).length
      : undefined;
  const deadline =
    n.chatAt !== undefined && game.moves.length
      ? Math.min(n.expires, game.since + game.clock[turn(game)])
      : n.expires;
  const ttl = Math.floor((deadline - Date.now()) / 1000);
  if (ttl < 0) return;
  await Promise.allSettled(
    rows.map(({ subscription }) =>
      deliver(subscription, { id: n.id, title: n.title, body: n.body, chatAt: n.chatAt, badge }, ttl),
    ),
  );
}
