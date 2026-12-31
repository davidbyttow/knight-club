import { SQUARES, type Square } from "chess.js";
import type { Ply } from "../lib/chess";
import { uci } from "../lib/hints";

export type BoardHints = { choices?: Ply[]; played?: { move: Ply; choices: Ply[] } };

function center(square: Square) {
  const i = SQUARES.indexOf(square);
  return [(i % 8) * 100 + 50, Math.floor(i / 8) * 100 + 50];
}

function Arrow({ move, choices, faded }: { move: Ply; choices: Ply[]; faded?: boolean }) {
  const [x, y] = center(move.from);
  const [tx, ty] = center(move.to);
  const dx = Math.abs(tx - x);
  const dy = Math.abs(ty - y);
  // Knights travel along their long leg first. Aim the head along the final segment.
  const knight = dx !== 0 && dy !== 0 && dx !== dy;
  const bx = knight && dx > dy ? tx : x;
  const by = knight && dy > dx ? ty : y;
  const angle = Math.atan2(ty - by, tx - bx);
  const endX = tx - Math.cos(angle) * 30;
  const endY = ty - Math.sin(angle) * 30;
  // Separate collinear suggestions, such as e3 and e4, so both heads are visible.
  const parallel = choices.filter((other) => {
    if (other.from !== move.from) return false;
    const [cx, cy] = center(other.to);
    return Math.atan2(cy - y, cx - x) === Math.atan2(ty - y, tx - x);
  });
  const offset = (parallel.indexOf(move) - (parallel.length - 1) / 2) * 24;
  const kind = choices[0] === move ? "best" : "alternative";
  return (
    <g
      className={faded ? "played" : kind}
      data-move={uci(move)}
      data-alternative={kind === "alternative" || undefined}
      transform={
        offset ? `translate(${-Math.sin(angle) * offset} ${Math.cos(angle) * offset})` : undefined
      }
    >
      <path
        d={`M${x} ${y} L${bx} ${by} L${endX} ${endY}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 3 0 L -35 -23 L -30 0 L -35 23 Z"
        transform={`translate(${tx} ${ty}) rotate(${(angle * 180) / Math.PI})`}
        fill="currentColor"
      />
    </g>
  );
}

export function HintArrows({ hints, flipped }: { hints: BoardHints; flipped: boolean }) {
  const { choices, played } = hints;
  if (!choices?.length && !played) return null;
  return (
    <svg className="hint-arrows" viewBox="0 0 800 800" aria-hidden>
      <g transform={flipped ? "rotate(180 400 400)" : undefined}>
        {played && <Arrow {...played} faded />}
        {choices?.map((move) => (
          <Arrow key={uci(move)} move={move} choices={choices} />
        ))}
      </g>
    </svg>
  );
}
