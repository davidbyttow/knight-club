import { memo } from "react";
import type { Color, PieceSymbol } from "chess.js";

export const pieceNames = { k: "king", q: "queen", b: "bishop", n: "knight", r: "rook", p: "pawn" };

// The drawing fills one square. All five back-rank pieces share a curved foot
// and a baseline, with a single band of shading on the right.
const shapes: Record<PieceSymbol, { outline: string; shade: string }> = {
  p: {
    outline: `M31.8 34.1a9.5 9.5 0 1 1 10.4 0
      Q48 35.1 48 38v3h-6.1c.9 6.8 4.8 10.3 9.2 13.1 3.1 2 4.6 6.2 4.9 11.7H18
      c.3-5.5 1.8-9.7 4.9-11.7 4.4-2.8 8.3-6.3 9.2-13.1H26v-3q0-2.9 5.8-3.9Z`,
    shade: `M38 17.6c6.8 3.7 6.6 12.8-1.6 16.5l3.9-.3c8.3-4.4 6.5-14-2.3-16.2Z
      M38.4 34.5c3.5 1.6 4 3.2 4 5.6h4.7V38c0-1.8-3.1-3-8.7-3.5Z
      M33 41c3.8 9.7 12.6 12.6 18.2 15.2-5-3.8-9.2-6-10.3-15.2Z`,
  },
  r: {
    outline: `M22 56l2.6-25.7Q20.8 29.4 20.4 26L19 15.4l7-1.5 1.6 6.8h4.8l.5-7.1
      q4.1-.6 8.2 0l.5 7.1h4.8l1.6-6.8 7 1.5L53.6 26q-.4 3.4-4.2 4.3L52 56Z`,
    shade: `M24.8 31.2q11.8-1 16.7 6.1 3.8 5 4.3 17l5.1.4-2.4-24.3Q37 29 24.8 31.2Z
      M48.8 15l-1.5 6.6-1.4 7.6 2.3.2q4.1.1 4.5-3.6l1.3-9.7Z`,
  },
  n: {
    outline: `M22.5 55.4c2.7-7 7.5-10.7 11.6-13.8q4.4-3.4 4.3-8.4
      c-2.6 4.4-6.4 5.8-10.5 5.7l-4 4.1q-1.7 1.7-4.9.4l-4.7-2q-3.1-1.5-1.8-5
      L21 23.2c.9-3.7 3.3-6.1 6.3-8.2l.9-4.2q.7-3.1 3.4-1.3l4.4 4
      c18.7 2.4 26.7 17.9 18 42Z`,
    shade: `M36 14.4C53 21 54.2 39 41.7 54.5l11.7.3C61.2 32.2 54 17 36 14.4Z
      M15.3 40.8l4.1 1.7q2.4 1.1 3.8-.2l4.3-4.4c5.9.9 10.7-3.9 12-10.8
      -4.2 6.2-8.4 6.6-13.7 7.6l-5.1 5.4q-1.7 1.9-5.4.7Z`,
  },
  b: {
    outline: `M26.5 55c-11-12.1-7.7-26.4 6.8-38.6a5.25 5.25 0 1 1 7.5-1
      Q32.6 26.7 34 38.2h5.6q.2-12.1 5.4-19.1C56.5 29.1 57.5 44.8 47.3 55Z`,
    shade: `M45.2 20.6c7.6 15.2 1.8 26.6-8.8 33.6l10.5.1c9.4-10.5 8.4-24.1-1.7-33.7Z
      M36.8 8.3q3 2.4 1.5 6.1l-2.2 4.7 4.1-4.4q3.2-5.8-3.4-6.4Z`,
  },
  q: {
    outline: `M23 55 14.1 32.6a5.7 5.7 0 1 1 4.6-2.3l7.2 6.2-1.9-16.8
      a5.8 5.8 0 1 1 5.6-.9L37 34l7.4-15.2a5.8 5.8 0 1 1 5.6.9l-1.9 16.8
      7.2-6.2a5.7 5.7 0 1 1 4.6 2.3L51 55Z`,
    shade: `M40.8 52.9Q52 43 56.2 31l2.5 1.1-8.3 21.4Z
      M59.1 22.3q4.4 4.9-.7 9.2c6.7.6 7.1-8.8.7-9.2Z
      M47.6 9.4q3.8 5.2-.8 9.2c6.4-.2 7-8.2.8-9.2Z`,
  },
  k: {
    outline: `M22 55c-4.7-6.9-12.9-9.7-12.9-19.4 0-11.5 10.2-16.5 23.9-12.5v-5.5
      h-4.8v-6.1H33V6.6h8v4.9h4.8v6.1H41v5.5c13.7-4 23.9 1 23.9 12.5
      0 9.7-8.2 12.5-12.9 19.4Z
      M31.4 45V34c-5.3-3.1-11.8-2.6-10.5 3.2.6 2.4 4.3 5.6 6.4 7.8Z
      M42.6 45V34c5.3-3.1 11.8-2.6 10.5 3.2-.6 2.4-4.3 5.6-6.4 7.8Z`,
    shade: `M54 23.2c8.9 4.2 9.3 15-2.1 23.1Q45 52 37 54l14.6.1
      c4.3-6.5 12.4-9.4 12.4-18.5 0-6.2-3.5-10.8-10-12.4Z`,
  },
};

export const Piece = memo(function Piece({ color, type }: { color: Color; type: PieceSymbol }) {
  const white = color === "w";
  const edge = white ? "#474546" : "#242125";
  const shade = white ? "#e6e5e5" : "#403c3e";
  const shape = shapes[type];
  return (
    <svg
      className="piece"
      viewBox="0 0 74 74"
      aria-hidden
      fill={white ? "#fbfafb" : "#575354"}
      stroke={edge}
      strokeWidth={white ? 1.7 : 1.9}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={shape.outline} fillRule="evenodd" />
      <path d={shape.shade} fill={shade} stroke="none" />
      {type === "r" && <path d="M24.6 30.3q12.4-1.3 24.8 0" fill="none" />}
      {type === "n" && (
        <path d="M26.8 24.2q1.1-4.7 5-3.4l.9 1.8q-2.7 2.5-5.9 1.6Z" stroke="none" fill={edge} />
      )}
      {type !== "p" && (
        <>
          <path d="M16.2 66v-4.6c0-4.6 2.8-6.4 7.1-6.9q13.7-1.5 27.4 0c4.3.5 7.1 2.3 7.1 6.9V66Z" />
          <path
            d="M18.6 58.8q6-2.5 18.4-2.5t18.4 2.5q-3-4-18.4-4t-18.4 4Z"
            fill={white ? "#fff" : "#766f71"}
            stroke="none"
          />
        </>
      )}
    </svg>
  );
});
