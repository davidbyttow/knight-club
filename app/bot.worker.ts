import { chooseMove } from "../lib/botEngine";
import type { ClassicBot } from "../lib/bots";

self.onmessage = ({ data }: MessageEvent<{ fen: string; bot: ClassicBot }>) => {
  self.postMessage(chooseMove(data.fen, data.bot));
};
