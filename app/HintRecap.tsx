import { Lightbulb } from "lucide-react";
import type { Summary } from "../lib/chess";

export function HintRecap({
  first,
  second,
  used,
  firstIsWhite = true,
}: {
  first: string;
  second: string;
  used: Summary["hintsUsed"];
  firstIsWhite?: boolean;
}) {
  if (!used) return null;
  return (
    <span className="result-hints">
      <Lightbulb size={15} aria-hidden />
      Hints used · {first} {firstIsWhite ? used.w : used.b} · {second} {firstIsWhite ? used.b : used.w}
    </span>
  );
}
