import { join } from "node:path";
import { createInterface } from "node:readline";
import type { Match } from "./chess";
import { stockfishSession } from "./stockfish";

// Each search runs in its own thread. Neither the request event loop nor the
// club's shared write lock should be occupied while Stockfish is thinking.
function search(game: Match) {
  return new Promise<string[]>((resolve) => {
    // Stockfish looks up its sibling .wasm file and uses require.main to start
    // its UCI command loop. Load Node's Worker at runtime so Turbopack won't
    // rewrite the entry point. Trace both files intact via next.config.mjs.
    const { Worker: NodeWorker } = process.getBuiltinModule("node:worker_threads");
    const engine = new NodeWorker(join(process.cwd(), "public/stockfish/stockfish-19-lite-single.js"), {
      stdin: true,
      stdout: true,
      execArgv: [],
      env: {},
    });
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

export function serverHints(game: Match) {
  return search(game).catch(() => []);
}
