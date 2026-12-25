import { useEffect, useEffectEvent, useState } from "react";
import { type Color } from "chess.js";
import { type Player, type Step, remaining, replay, runningClock, turn } from "../lib/chess";
import {
  botPly,
  endBot,
  isBot,
  startBot,
  takeBack,
  type Bot,
  type BotMatch,
  type BotMode,
} from "../lib/bots";
import { soundMove } from "./sounds";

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

// Keep practice independent of the signed match API and of other tabs.
export function useBotGame(me: Player | undefined, interrupted: boolean, sound: boolean) {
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
      else sessionStorage.removeItem(key(game.me));
    } catch {
      /* A game can still run in memory. */
    }
  }, [game]);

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
