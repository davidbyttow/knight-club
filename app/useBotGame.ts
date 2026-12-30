import { useEffect, useEffectEvent, useState } from "react";
import { type Color } from "chess.js";
import { type Player, type Step, remaining, replay, runningClock, turn } from "../lib/chess";
import {
  botPly,
  botReport,
  endBot,
  isBot,
  startBot,
  takeBack,
  type Bot,
  type BotMatch,
  type BotMode,
} from "../lib/bots";
import { soundMove } from "./sounds";
import { request, RequestError } from "./useClub";

const key = (me: Player) => "bot-game-v1-" + me;
function restore(me: Player) {
  try {
    const saved: BotMatch | null = JSON.parse(sessionStorage.getItem(key(me)) ?? "null");
    if (saved?.me === me && isBot(saved.bot) && saved.status === "active") {
      replay(saved.moves);
      return saved;
    }
  } catch {
    /* Storage may be unavailable in private browsing. */
  }
}

// Save completed games even when the last move was played offline. The server
// deduplicates by player and game ID, including simultaneous retries from tabs.
function useBotResults(me: Player | undefined, game: BotMatch | undefined, refresh: () => void) {
  useEffect(() => {
    if (!me) return;
    const prefix = "bot-result-" + me + "-";
    const pending = new Map<string, ReturnType<typeof botReport>>();
    try {
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(prefix)) continue;
        const body = JSON.parse(localStorage.getItem(key)!);
        if (body?.action === "bot-result" && body.me === me && key === prefix + body.id)
          pending.set(key, body);
      }
    } catch {
      /* Storage can be unavailable. */
    }
    if (!pending.size) return;
    let sending = false;
    const save = async (key: string, body: ReturnType<typeof botReport>) => {
      try {
        await request(body);
        refresh();
      } catch (err) {
        if (!(err instanceof RequestError && err.status === 400)) return;
      }
      pending.delete(key);
      try {
        localStorage.removeItem(key);
      } catch {
        /* Memory only. */
      }
    };
    async function flush() {
      if (sending) return;
      sending = true;
      for (const [key, body] of pending) await save(key, body);
      sending = false;
    }
    void flush();
    const timer = setInterval(flush, 30000);
    window.addEventListener("online", flush);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", flush);
    };
  }, [me, refresh, game?.status === "finished" ? game.id : undefined]);
}

export function useBotGame(
  me: Player | undefined,
  interrupted: boolean,
  sound: boolean,
  refresh: () => void,
) {
  const [local, set] = useState<BotMatch>();
  const [paused, pause] = useState<number>();
  const game = me && local?.me === me ? local : undefined;
  useEffect(() => {
    set(me ? restore(me) : undefined);
    pause(undefined);
  }, [me]);
  useEffect(() => {
    if (!game) return;
    try {
      if (game.status === "active") sessionStorage.setItem(key(game.me), JSON.stringify(game));
      else {
        sessionStorage.removeItem(key(game.me));
        localStorage.setItem("bot-result-" + game.me + "-" + game.id, JSON.stringify(botReport(game)));
      }
    } catch {
      if (game.status === "finished")
        void request(botReport(game))
          .then(refresh)
          .catch(() => {});
    }
  }, [game, refresh]);
  useBotResults(me, game, refresh);

  // A friend's invitation or live game takes priority. Resume on the same turn.
  useEffect(() => {
    if (!game || !runningClock(game)) return;
    if (interrupted && paused === undefined) pause(Date.now());
    if (!interrupted && paused !== undefined) {
      set({ ...game, since: game.since + Date.now() - paused });
      pause(undefined);
    }
  }, [game, interrupted, paused]);

  const playSound = useEffectEvent((capture: boolean) => {
    if (sound && !document.hidden) soundMove(capture);
  });
  useEffect(() => {
    if (!game || interrupted || paused !== undefined || game.status !== "active") return;
    const color = turn(game);
    let deadline: ReturnType<typeof setTimeout> | undefined;
    if (runningClock(game)) {
      const end = game.since + game.clock[color];
      deadline = setTimeout(
        () => {
          set((current) => (current === game ? endBot(game, end, "Time") : current));
        },
        remaining(game, color, Date.now()),
      );
    }
    let worker: Worker | undefined;
    let reply: ReturnType<typeof setTimeout> | undefined;
    if (game[color] === game.bot) {
      const position = replay(game.moves);
      const started = performance.now();
      const respond = (step: Step) => {
        clearTimeout(reply);
        worker?.terminate();
        reply = setTimeout(
          () => {
            const next = botPly(game, step, Date.now());
            if (next.moves.length > game.moves.length) playSound(next.moves.at(-1)!.san.includes("x"));
            set((current) => (current === game ? next : current));
          },
          Math.max(0, 550 - (performance.now() - started)),
        );
      };
      // If the worker can't load or search stalls, keep the position playable.
      const fallback = () => {
        const moves = position.moves({ verbose: true });
        respond(moves.find((m) => m.san.endsWith("#")) ?? moves.find((m) => m.captured) ?? moves[0]);
      };
      try {
        worker = new Worker(new URL("./bot.worker.ts", import.meta.url));
        worker.onmessage = ({ data }: MessageEvent<Step>) => respond(data);
        worker.onerror = fallback;
        reply = setTimeout(fallback, 5000);
        worker.postMessage({ fen: position.fen(), bot: game.bot });
      } catch {
        fallback();
      }
    }
    return () => {
      worker?.terminate();
      clearTimeout(reply);
      clearTimeout(deadline);
    };
  }, [game, interrupted, paused]);

  function start(bot: Bot, color: Color, mode: BotMode) {
    if (!me) return;
    pause(undefined);
    set(startBot(me, bot, color, mode, Date.now()));
    window.scrollTo(0, 0);
  }

  const previous = game && takeBack(game);
  return {
    local: game,
    game: interrupted ? undefined : game,
    start,
    move: (step: Step) => {
      if (game && game[turn(game)] === me) set(botPly(game, step, Date.now()));
    },
    undo: previous ? () => set(previous) : undefined,
    resign: () => {
      if (game) set(endBot(game, Date.now(), "Resignation"));
    },
    rematch: () => {
      if (game) start(game.bot, game.w === me ? "b" : "w", game.mode);
    },
    close: () => {
      set(undefined);
      window.scrollTo(0, 0);
    },
  };
}
