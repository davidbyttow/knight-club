import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import {
  type ClubData,
  type Command,
  type Match,
  type Player,
  type PlayerSession,
  type QuickAction,
  players,
  openGames,
  remaining,
  runningClock,
  turnSerial,
} from "../lib/chess";
import { soundMove } from "./sounds";
import type { AvatarCommand } from "../lib/avatars";

export class RequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function request(body?: object) {
  const res = await fetch("/api/club", {
    ...(body
      ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
      : {}),
    cache: "no-store",
    signal: AbortSignal.timeout(11000),
  });
  const response = await res.json();
  if (!res.ok) throw new RequestError(response.error, res.status);
  return response as ClubData;
}
export const errorText = (e: unknown) =>
  e instanceof RequestError ? e.message : "Connection lost. Please try again.";

export function useClub(remembered: boolean, sound: boolean) {
  const [data, setData] = useState<ClubData>();
  const [result, setResult] = useState<Match>();
  const [loading, setLoading] = useState(remembered);
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState<{ id: string; ply: number }>();
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState("");
  const [timeOffset, offset] = useState(0);
  const current = useRef<ClubData | undefined>(undefined);
  const writing = useRef(false),
    sequence = useRef(0);
  const reading = useRef(false),
    queued = useRef(false);
  const audible = useRef(sound);
  audible.current = sound;

  const selectGame = useCallback((id?: string) => {
    const snapshot = current.current;
    if (!snapshot || writing.current) return;
    const matches = openGames(snapshot);
    const match = matches.find((g) => g.id === id) ?? null;
    current.current = { ...snapshot, matches, match };
    setResult(undefined);
    setData(current.current);
  }, []);

  const sync = useCallback(
    async (
      cmd?:
        | Command
        | AvatarCommand
        | { action: "login"; code: string }
        | { action: "logout"; sub?: PushSubscription | null },
    ) => {
      if (writing.current || (!cmd && reading.current)) {
        if (!cmd) queued.current = true;
        return;
      }
      if (!cmd) reading.current = true;
      if (cmd) {
        writing.current = true;
        setBusy(true);
        setError("");
      }
      const token = ++sequence.current,
        started = Date.now();
      try {
        const next = await request(cmd);
        if (token !== sequence.current) return;
        if (cmd?.action === "logout") {
          current.current = undefined;
          setData(undefined);
          setResult(undefined);
          return true;
        }
        const previous = current.current;
        const prev = previous?.match;
        const linked = new URL(location.href).searchParams.get("match");
        const games = openGames(next);
        next.matches = games;
        // The server knows which game a command changed. Only this tab knows
        // which board the user is viewing when a background refresh completes.
        const selected = prev && games.find((g) => g.id === prev.id);
        if (cmd?.action === "review") next.match = null;
        else if (cmd?.action !== "challenge" && previous) {
          next.match = selected ?? null;
          // A single replacement can arrive between polls (cancel + reinvite).
          // Never redirect people to a different existing board after a finish.
          if (
            !selected &&
            games.length === 1 &&
            !openGames(previous).some((g) => g.id === games[0].id) &&
            !next.history.some((g) => g.id === prev?.id)
          )
            next.match = games[0];
        }
        if (linked) {
          const target = games.find((g) => g.id === linked);
          if (target) next.match = target;
          else setError("That invitation is no longer available for this player.");
          history.replaceState(null, "", "/");
        }
        let updated = next.match;
        const lost = prev && !selected && !next.match && cmd?.action !== "review";
        const finished = lost && next.history.some((g) => g.id === prev.id);
        if (finished) {
          const end = await request({ action: "review", id: prev.id });
          if (token !== sequence.current || current.current?.match?.id !== prev.id) return;
          updated = end.review ?? null;
          setResult(end.review);
        } else if (lost && cmd?.action !== "cancel") setError("The challenge was canceled.");
        if (next.review) setResult(next.review);
        if (next.match && prev?.id !== next.match.id) setResult(undefined);
        // The local move already sounded at drop time. Play one sound for a new
        // remote ply, including a capture that immediately ended the game.
        if (
          audible.current &&
          prev &&
          updated?.id === prev.id &&
          updated.moves.length === prev.moves.length + 1 &&
          cmd?.action !== "move"
        )
          soundMove(updated.moves.at(-1)!.san.includes("x"));
        offset(next.now - (started + Date.now()) / 2);
        current.current = next;
        setData(next);
        setOffline(false);
        return true;
      } catch (e) {
        if (token !== sequence.current) return;
        if (e instanceof RequestError && e.status === 401) {
          setData(undefined);
          setResult(undefined);
          current.current = undefined;
        } else if (!cmd) setOffline(true);
        if (cmd || !current.current) setError(errorText(e));
        if (cmd && current.current && cmd.action !== "login") setTimeout(() => void sync(), 300);
        return false;
      } finally {
        if (token === sequence.current) setLoading(false);
        if (cmd) {
          writing.current = false;
          setBusy(false);
        } else reading.current = false;
        if (queued.current && !writing.current && !reading.current) {
          queued.current = false;
          if (current.current && (!document.hidden || openGames(current.current).length)) void sync();
        }
      }
    },
    [],
  );
  const me = data?.me,
    match = data?.match;
  // Hints run independently of moves. A player can keep playing while the
  // engine searches, and a delayed result must never replace a newer board.
  const sendHint = useCallback(
    async (game: Match) => {
      const target = { id: game.id, ply: turnSerial(game) };
      const onTurn = () => {
        const live = current.current?.match;
        return live?.id === target.id && turnSerial(live) === target.ply;
      };
      setSearching(target);
      try {
        await request({ action: "hint", ...target });
      } catch (e) {
        if (onTurn() && !(e instanceof RequestError && e.status === 409)) setError(errorText(e));
      } finally {
        if (current.current) await sync();
        setSearching((pending) => (pending === target ? undefined : pending));
      }
    },
    [sync],
  );
  // Each tap is an independent write, even during a move or a burst of +10s taps.
  // Read through sync so an older response can never overwrite a newer board.
  const sendQuick = useCallback(
    async (id: string, action: QuickAction) => {
      try {
        await request({ ...action, id });
      } catch (e) {
        if (current.current?.match?.id === id) setError(errorText(e));
      } finally {
        if (current.current?.match?.id === id) void sync();
      }
    },
    [sync],
  );
  const refresh = useCallback(() => {
    // A background tab still needs the new turn for its title.
    if (!document.hidden || (current.current && openGames(current.current).length)) void sync();
  }, [sync]);
  useEffect(() => {
    if (remembered) void sync();
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, [remembered, sync]);
  const { online, connected, reportBoard } = useRealtime(me, data?.realtime, refresh, timeOffset);
  useEffect(() => {
    if (!me) return;
    const timer = setInterval(refresh, connected ? (match ? 6000 : 25000) : match ? 1250 : 3500);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [me, refresh, !!match, connected]);
  useEffect(() => {
    if (!data) return;
    const start = () => {
      if (!document.hidden && match?.status === "ready" && me === match.creator)
        void sync({ action: "start", id: match.id });
    };
    start();
    document.addEventListener("visibilitychange", start);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const now = Date.now() + timeOffset;
    const earliest = openGames(data).reduce((left, g) => {
      const color = runningClock(g);
      return color ? Math.min(left, remaining(g, color, now)) : left;
    }, Infinity);
    if (Number.isFinite(earliest)) timer = setTimeout(refresh, earliest + 150);
    return () => {
      document.removeEventListener("visibilitychange", start);
      clearTimeout(timer);
    };
  }, [data, match, me, sync, refresh, timeOffset]);
  return {
    data,
    result,
    setResult,
    selectGame,
    sync,
    sendQuick,
    sendHint,
    findingHint: !!match && searching?.id === match.id && searching.ply === turnSerial(match),
    refresh,
    loading,
    busy,
    error,
    setError,
    offline,
    timeOffset,
    online,
    reportBoard,
  };
}

// A lost phone connection can leave the socket open for a minute. Expire the
// indicator sooner, with room for a missed renewal. Use the game clock's offset
// so devices with different clocks agree on when a session expires.
const renewMs = 8000;
const expireMs = 20000;
type Connection = { player: Player; tab?: string; until?: number };
type BoardView = NonNullable<PlayerSession["board"]> | null;
type View = { board: BoardView; until: number };

function useRealtime(
  me: Player | undefined,
  rt: ClubData["realtime"],
  refresh: () => void,
  timeOffset: number,
) {
  const serverTime = useEffectEvent(() => Date.now() + timeOffset);
  const [connected, setConnected] = useState(false);
  const [online, setOnline] = useState<readonly PlayerSession[]>();
  const board = useRef<BoardView>(null);
  const publish = useRef<() => void>(undefined);
  const reportBoard = useCallback((created: BoardView) => {
    if (board.current === created) return;
    board.current = created;
    publish.current?.();
  }, []);
  const [network, setNetwork] = useState(true);
  useEffect(() => {
    const update = () => setNetwork(navigator.onLine);
    update();
    window.addEventListener("offline", update);
    window.addEventListener("online", update);
    return () => {
      window.removeEventListener("offline", update);
      window.removeEventListener("online", update);
    };
  }, []);
  useEffect(() => {
    if (!me || !rt || !network) return;
    let alive = true,
      disconnect: (() => void) | undefined;
    void import("@supabase/supabase-js").then(({ createClient }) => {
      if (!alive) return;
      const client = createClient(rt.url, rt.key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      const channel = client.channel(rt.topic, { config: { broadcast: { self: true } } });
      const tab = crypto.randomUUID();
      const views = new Map<string, View>();
      let joined = false;
      let renew: ReturnType<typeof setTimeout> | undefined;
      let expire: ReturnType<typeof setTimeout> | undefined;
      function readPresence() {
        if (!alive || !joined) return;
        clearTimeout(expire);
        const now = serverTime();
        const sessions = Object.values(channel.presenceState<Connection>())
          .flat()
          .map((s) => {
            // Older clients put the expiry directly on their connection.
            const view = s.tab ? views.get(s.tab) : undefined;
            return { player: s.player, board: view?.board, until: view?.until ?? s.until ?? 0 };
          })
          .filter((s) => players.includes(s.player) && Number.isFinite(s.until) && s.until > now);
        // Until our own session is confirmed, an empty list can mean that
        // the channel is still syncing or this tab has lost its connection.
        if (!sessions.some((s) => s.player === me)) {
          setOnline(undefined);
          return;
        }
        // Keep each tab's board separate, ignoring heartbeat-only changes.
        const next = sessions.map(({ player, board }) => ({ player, board }));
        setOnline((previous) =>
          previous?.length === next.length &&
          previous.every((s, i) => s.player === next[i].player && s.board === next[i].board)
            ? previous
            : next,
        );
        const first = Math.min(...sessions.map((s) => s.until));
        expire = setTimeout(readPresence, Math.min(first - now, expireMs));
      }
      // Presence tracks each connection once. Screen changes and heartbeats
      // use Broadcast so rapid tab switching cannot exhaust the track limit.
      function sendView(visible: boolean) {
        if (!joined || !alive) return;
        clearTimeout(renew);
        if (!navigator.onLine) return;
        void channel
          .send({
            type: "broadcast",
            event: "view",
            payload: {
              tab,
              board: visible ? board.current : null,
              until: visible ? serverTime() + expireMs : 0,
            },
          })
          .catch(() => {});
        if (visible) renew = setTimeout(update, renewMs);
      }
      const hide = () => sendView(false);
      const update = () => sendView(!document.hidden);
      publish.current = update;
      document.addEventListener("visibilitychange", update);
      window.addEventListener("pagehide", hide);
      window.addEventListener("pageshow", update);
      channel
        .on("broadcast", { event: "refresh" }, refresh)
        .on("broadcast", { event: "view" }, ({ payload }) => {
          if (typeof payload?.tab !== "string" || !Number.isFinite(payload.until)) return;
          views.set(payload.tab, { board: payload.board, until: payload.until });
          readPresence();
        })
        .on("presence", { event: "join" }, ({ newPresences }) => {
          // A new viewer needs the current board before the next heartbeat.
          if (newPresences.some((s) => s.tab && s.tab !== tab)) update();
        })
        .on("presence", { event: "leave" }, ({ leftPresences }) => {
          for (const s of leftPresences) if (s.tab) views.delete(s.tab);
        })
        .on("presence", { event: "sync" }, readPresence)
        .subscribe((status) => {
          if (!alive) return;
          joined = status === "SUBSCRIBED";
          setConnected(joined);
          if (joined) {
            void channel.track({ player: me, tab }).catch(() => {});
            update();
            refresh();
          } else {
            views.clear();
            clearTimeout(renew);
            clearTimeout(expire);
            setOnline(undefined);
          }
        });
      disconnect = () => {
        publish.current = undefined;
        clearTimeout(renew);
        clearTimeout(expire);
        document.removeEventListener("visibilitychange", update);
        window.removeEventListener("pagehide", hide);
        window.removeEventListener("pageshow", update);
        void client.removeChannel(channel);
        client.realtime.disconnect();
      };
    });
    return () => {
      alive = false;
      disconnect?.();
      setConnected(false);
      setOnline(undefined);
    };
  }, [me, rt?.key, rt?.topic, rt?.url, refresh, network]);
  return { online, connected, reportBoard };
}
