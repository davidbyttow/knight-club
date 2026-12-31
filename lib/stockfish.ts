import type { Step } from "./chess";
import { line } from "./hints";

type Analysis = { move: string; depth: number; score: number; mate: boolean };

// Each MultiPV line starts with a different move for the current player.
// Never use the replies that follow that move as additional suggestions.
export function readVariation(message: string) {
  const match = /^info depth (\d+) .*?multipv ([123]) score (cp|mate) (-?\d+) .*?\bpv (\S+)/.exec(
    message,
  );
  if (!match || /\b(lowerbound|upperbound)\b/.test(message)) return;
  const [, depth, rank, unit, score, move] = match;
  return {
    rank: Number(rank),
    move,
    depth: Number(depth),
    score: Number(score),
    mate: unit === "mate",
  };
}

export function suggestions(best: string, variations: Map<number, Analysis>) {
  const first = variations.get(1);
  const result = [best];
  // Prefer a single clear win over padding out the list with inferior moves.
  if (!first || first.move !== best) return result;
  for (const rank of [2, 3]) {
    const other = variations.get(rank);
    // A timed search may finish one depth earlier for the second and third lines.
    if (!other || Math.abs(other.depth - first.depth) > 1 || other.mate !== first.mate) continue;
    // Include equally quick mates, but never compare a mate distance to a pawn score.
    if (first.mate ? other.score === first.score : other.score >= first.score - 65)
      result.push(other.move);
  }
  return result;
}

// A fresh, single-threaded worker per request keeps analysis off the UI thread.
// Terminating it cancels the CPU work too, even when a move arrives mid-search.
export function analyze(moves: Step[], done: (candidates: string[]) => void) {
  const variations = new Map<number, Analysis>();
  let worker: Worker | undefined;
  let stopped = false;
  const deadline = setTimeout(() => finish([]), 12000);
  function stop() {
    stopped = true;
    clearTimeout(deadline);
    worker?.terminate();
  }
  function finish(result: string[]) {
    if (stopped) return;
    stop();
    done(result);
  }
  try {
    const engine = new Worker("/stockfish/stockfish-19-lite-single.js");
    worker = engine;
    engine.onerror = engine.onmessageerror = () => finish([]);
    engine.onmessage = ({ data }: MessageEvent<string>) => {
      if (stopped || typeof data !== "string") return;
      if (data === "uciok") {
        engine.postMessage("setoption name MultiPV value 3");
        engine.postMessage("isready");
      } else if (data === "readyok") {
        engine.postMessage("position startpos" + (moves.length ? " moves " + line(moves) : ""));
        engine.postMessage("go movetime 1800");
      } else if (data.startsWith("bestmove ")) {
        finish(suggestions(data.split(" ")[1], variations));
      } else {
        const entry = readVariation(data);
        if (entry) variations.set(entry.rank, entry);
      }
    };
    engine.postMessage("uci");
  } catch {
    finish([]);
  }
  return stop;
}
