import { chooseMove } from "../lib/botEngine";
import type { Bot } from "../lib/bots";

self.onmessage = ({ data }: MessageEvent<{ fen: string; bot: Bot }>) => {
  self.postMessage(chooseMove(data.fen, data.bot));
};
