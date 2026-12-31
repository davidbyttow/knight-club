import { SQUARES, type Square } from "chess.js";
import type { Ply } from "../lib/chess";
import { uci } from "../lib/hints";

export type BoardHints = { choices?: Ply[]; played?: { move: Ply; choices: Ply[] } };

function center(square: Square) {
  const i = SQUARES.indexOf(square);
  return [(i % 8) * 100 + 50, Math.floor(i / 8) * 100 + 50];
}

function target(move: Ply, choices: Ply[]) {
  const [tx, ty] = center(move.to);
  const shared = choices.filter((other) => other.to === move.to);
  if (shared.length === 1) return [tx, ty];

  // Space the tips around the target, keeping their order around the board.
  // Rotate the group to minimize how far each tip turns from its approach.
  const arrivals = shared
    .map((other) => {
      const [x, y] = center(other.from);
      return { move: other, angle: Math.atan2(y - ty, x - tx) };
    })
    .sort((a, b) => a.angle - b.angle);
  const step = (2 * Math.PI) / arrivals.length;
  const rotation = arrivals.reduce((sum, a, i) => sum + a.angle - i * step, 0) / arrivals.length;
  const angle = rotation + arrivals.findIndex((a) => a.move === move) * step;
  return [tx + 22 * Math.cos(angle), ty + 22 * Math.sin(angle)];
}

function route(move: Ply, choices: Ply[]) {
  const [x, y] = center(move.from);
  const [cx, cy] = center(move.to);
  const [tx, ty] = target(move, choices);
  // Identify the first leg from the unshifted squares. Knights go the long way first.
  const dx = cx - x;
  const dy = cy - y;
  const knight = dx !== 0 && dy !== 0 && Math.abs(dx) !== Math.abs(dy);
  const horizontal = knight && Math.abs(dx) > Math.abs(dy);
  const direction = Math.atan2(horizontal ? 0 : dy, knight && !horizontal ? 0 : dx);
  const nx = -Math.sin(direction);
  const ny = Math.cos(direction);
  // Order overlapping paths by which side they turn toward, so they don't cross.
  const side = (tx - (knight ? x : cx)) * nx + (ty - (knight ? y : cy)) * ny;
  return { move, x, y, tx, ty, knight, horizontal, direction, nx, ny, side };
}

type Route = ReturnType<typeof route>;

function Arrow({ path, paths, faded }: { path: Route; paths: Route[]; faded: boolean }) {
  const { move, knight, horizontal, direction, nx, ny, side } = path;
  let { x, y, tx, ty } = path;
  const parallel = paths
    .filter((p) => p.move.from === move.from && p.direction === direction)
    .sort((a, b) => a.side - b.side);
  if (parallel.length > 1) {
    const offset = (parallel.indexOf(path) - (parallel.length - 1) / 2) * 30;
    x += nx * offset;
    y += ny * offset;
    if (!knight) {
      tx += nx * (offset - side);
      ty += ny * (offset - side);
    }
  }

  const bx = horizontal ? tx : x;
  const by = knight && !horizontal ? ty : y;
  const angle = Math.atan2(ty - by, tx - bx);
  // Leave a gap over the piece so opposite moves read as two separate arrows.
  const start = knight ? direction : angle;
  const startX = x + Math.cos(start) * 40;
  const startY = y + Math.sin(start) * 40;
  const elbow = knight ? ` L${bx} ${by}` : "";
  const endX = tx - Math.cos(angle) * 30;
  const endY = ty - Math.sin(angle) * 30;
  return (
    <g className={faded ? "played" : "choice"} data-move={uci(move)}>
      <path
        d={`M${startX} ${startY}${elbow} L${endX} ${endY}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 3 0 L -35 -20 L -30 0 L -35 20 Z"
        transform={`translate(${tx} ${ty}) rotate(${(angle * 180) / Math.PI})`}
        fill="currentColor"
      />
    </g>
  );
}

// Keep the played arrow in the same place it occupied alongside the other choices.
function arrows(choices: Ply[], played?: Ply) {
  const paths = choices.map((move) => route(move, choices));
  return paths.map((path) =>
    !played || path.move === played ? (
      <Arrow key={uci(path.move)} path={path} paths={paths} faded={!!played} />
    ) : null,
  );
}

export function HintArrows({ hints, flipped }: { hints: BoardHints; flipped: boolean }) {
  const { choices, played } = hints;
  if (!choices?.length && !played) return null;
  return (
    <svg className="hint-arrows" viewBox="0 0 800 800" aria-hidden>
      <g transform={flipped ? "rotate(180 400 400)" : undefined}>
        {played && arrows(played.choices, played.move)}
        {choices && arrows(choices)}
      </g>
    </svg>
  );
}
