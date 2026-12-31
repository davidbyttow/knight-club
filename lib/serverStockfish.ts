import { join } from "node:path";
import { createInterface } from "node:readline";
import { turnSerial, type Match } from "./chess";
import { stockfishSession } from "./stockfish";

// Each search runs in its own thread. Neither the request event loop nor the
// club's shared write lock should be occupied while Stockfish is thinking.
function search(game: Match) {
  return new Promise<string[]>((resolve) => {
    // Stockfish looks up its sibling .wasm file and uses require.main to start
    // its UCI command loop. Load Node's Worker at runtime so Turbopack won't
    // rewrite the entry point. Trace both files intact via next.config.mjs.
    const { Worker: NodeWorker } = process.getBuiltinModule("node:worker_threads");
    const engine = new NodeWorker(
      join(process.cwd(), "public/stockfish/stockfish-19-lite-single.js"),
      {
        stdin: true,
        stdout: true,
        execArgv: [],
        env: {},
      },
    );
    const lines = createInterface({ input: engine.stdout });
    const timeout = setTimeout(() => finish([]), 7000);
    let stopped = false;
    function finish(moves: string[]) {
      if (stopped) return;
      stopped = true;
      clearTimeout(timeout);
      lines.close();
      void engine.terminate();
      resolve(moves);
    }
    function send(command: string) {
      if (!stopped) engine.stdin!.write(command + "\n");
    }
    engine.once("error", (err) => {
      console.error("Stockfish worker error", err);
      finish([]);
    });
    engine.once("exit", () => finish([]));
    engine.stdin!.on("error", () => finish([]));
    lines.on("line", stockfishSession(game.moves, send, finish));
    send("uci");
  });
}

// Share work across double taps and tabs on this instance. The transaction
// still enforces one hint across requests served by different instances.
const pending = new Map<string, Promise<string[]>>();
export function serverHints(game: Match) {
  const key = game.id + ":" + turnSerial(game);
  const current = pending.get(key);
  if (current) return current;
  const result = search(game)
    .catch(() => [])
    .finally(() => pending.delete(key));
  pending.set(key, result);
  return result;
}
