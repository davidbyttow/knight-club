import { Lightbulb } from "lucide-react";
import type { Bot } from "../lib/bots";
import { hintLimits, type HintLimit } from "../lib/hints";

export function HintPicker({
  value,
  choose,
  bot,
}: {
  value: HintLimit;
  choose: (limit: HintLimit) => void;
  bot?: Bot;
}) {
  return (
    <>
      <h3 className="hint-heading">
        <Lightbulb size={16} /> Hints per player
      </h3>
      <div className="choices hint-picker" role="group" aria-label="Hints per player">
        {hintLimits.map((n) => (
          <button key={n} aria-pressed={value === n} onClick={() => choose(n)}>
            {n || "Off"}
          </button>
        ))}
      </div>
      {value > 0 && (
        <p className="hint-note">
          Tap the bulb for up to three unranked moves from{" "}
          <a href="/stockfish/NOTICE.txt" target="_blank" rel="noreferrer">
            Stockfish
          </a>
          . Both players see the arrows.{bot && " " + bot + " uses a hint after you do."}
        </p>
      )}
    </>
  );
}
