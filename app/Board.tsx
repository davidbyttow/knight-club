import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from "react";
import { SQUARES, type Chess, type Color, type Square, type PieceSymbol } from "chess.js";
import { Piece, pieceNames } from "./Piece";
import { HintArrows, type BoardHints } from "./HintArrows";
import type { Step } from "../lib/chess";
import { premoveTargets } from "../lib/premove";
import { ArrowDownUp, RotateCcw, Undo2, X } from "lucide-react";

type Grab = {
  id: number;
  button: HTMLButtonElement;
  piece: SVGSVGElement;
  bounds: DOMRect;
  origin: DOMRect;
  touch: boolean;
  selected: boolean;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  lift: number;
  x: number;
  y: number;
  dragging: boolean;
  frame?: number;
  over?: HTMLElement;
};
type Drop = Step & { transform: string };
type Props = {
  board: Chess;
  last?: Step;
  // When stepping back, animate the undone move and highlight the prior one.
  slide?: Step | null;
  flipped: boolean;
  enabled: boolean;
  player?: Color;
  queued?: Step;
  hints?: BoardHints;
  cancelPremove?: () => void;
  onMove: (step: Step, capture: boolean) => void;
};

// All hit testing uses the pointer, even when the piece is raised above a finger.
// Grid order already accounts for the board's orientation.
function underPointer(g: Grab) {
  const col = Math.floor(((g.x - g.bounds.left) * 8) / g.bounds.width);
  const row = Math.floor(((g.y - g.bounds.top) * 8) / g.bounds.height);
  if (col < 0 || row < 0 || col >= 8 || row >= 8) return;
  return g.button.parentElement!.children[row * 8 + col] as HTMLElement;
}

function transformFrom(g: Grab, rect: DOMRect) {
  const size = g.origin.width;
  // Keep the mouse's grip point. On touch, lift the piece to reveal its destination.
  const x = g.x + g.offsetX * (1 - g.lift);
  const y = g.touch
    ? Math.max(g.bounds.top + size / 2, g.y + g.offsetY * (1 - g.lift) - size * 0.62 * g.lift)
    : g.y + g.offsetY;
  const scale = g.touch ? 1 + 0.25 * g.lift : 1.06;
  return `translate3d(${x - rect.left - rect.width / 2}px, ${y - rect.top - rect.height / 2}px, 0) scale(${scale})`;
}

function paintGrab(g: Grab) {
  g.frame = undefined;
  if (!g.button.isConnected) return;
  g.piece.style.transform = transformFrom(g, g.origin);
  const over = underPointer(g);
  if (g.over !== over) {
    g.over?.removeAttribute("data-over");
    g.over = over;
    over?.setAttribute("data-over", "");
  }
}

function release(grab: RefObject<Grab | null>, returnPiece = false) {
  const g = grab.current;
  if (!g) return;
  grab.current = null;
  if (g.frame !== undefined) cancelAnimationFrame(g.frame);
  g.over?.removeAttribute("data-over");
  g.button.removeAttribute("data-held");
  if (g.button.hasPointerCapture(g.id)) g.button.releasePointerCapture(g.id);
  const transform = g.piece.style.transform;
  g.piece.style.removeProperty("transform");
  if (returnPiece && transform && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    g.piece.animate([{ transform }, { transform: "none" }], {
      duration: 125,
      easing: "ease-out",
    });
  }
}

export function Board(props: Props) {
  const drop = useRef<Drop | null>(null);
  // Keep a selection or a drag alive if the opponent replies mid-gesture.
  // Remount when we move, flip, undo or switch to a replay.
  const { board, player } = props;
  const key = player
    ? board.moveNumber() + Number(player === "w" && board.turn() === "b")
    : board.fen();
  return <Position key={key + ":" + props.flipped} {...props} drop={drop} />;
}

function Position({
  board,
  last,
  slide = last,
  flipped,
  enabled,
  player,
  queued,
  hints,
  cancelPremove,
  onMove,
  drop,
}: Props & { drop: RefObject<Drop | null> }) {
  const [source, select] = useState<Square | null>(null);
  const [promotion, promote] = useState<Step | null>(null);
  const grab = useRef<Grab | null>(null);
  const arrival = useRef<HTMLButtonElement>(null);
  const color = player ?? board.turn();
  const waiting = color !== board.turn();
  const legal = useMemo(() => {
    if (!source || board.get(source)?.color !== color) return [];
    return waiting ? premoveTargets(board, source) : board.moves({ square: source, verbose: true });
  }, [board, color, source, waiting]);
  const check = board.inCheck();

  // The new position mounts before paint. Start its animation at the release
  // point for a drag, leaving click moves and remote moves with a full slide.
  useLayoutEffect(() => {
    const landing = drop.current;
    drop.current = null;
    if (landing && landing.from === slide?.from && landing.to === slide.to && arrival.current) {
      arrival.current.style.setProperty("--origin", landing.transform);
      arrival.current.style.setProperty("--slide-time", "80ms");
    }
  }, [drop, slide?.from, slide?.to]);

  useLayoutEffect(() => {
    if (!enabled) {
      release(grab, true);
      select(null);
      promote(null);
      drop.current = null;
      return;
    }
    if (source && board.get(source)?.color !== color) {
      release(grab);
      select(null);
    }
    if (
      promotion &&
      !waiting &&
      !board
        .moves({ square: promotion.from, verbose: true })
        .some((move) => move.to === promotion.to && move.isPromotion())
    ) {
      drop.current = null;
      promote(null);
    }
  }, [board, color, source, promotion, waiting, drop, enabled]);

  function choose(square: Square, transform?: string) {
    if (!enabled || promotion) return;
    if (source) {
      const move = legal.find((m) => m.to === square);
      if (move) {
        select(null);
        const step = { from: source, to: square };
        if (transform && !waiting) drop.current = { ...step, transform };
        if (move.isPromotion()) promote(step);
        else onMove(step, !!move.captured);
        return;
      }
    }
    select(source !== square && board.get(square)?.color === color ? square : null);
  }

  function down(e: PointerEvent<HTMLButtonElement>, square: Square) {
    if (!enabled || !e.isPrimary || e.button !== 0 || promotion || grab.current) return;
    if (queued) cancelPremove?.();
    if (board.get(square)?.color !== color || legal.some((m) => m.to === square)) {
      choose(square);
      return;
    }
    const button = e.currentTarget;
    const piece = button.querySelector<SVGSVGElement>(".piece")!;
    const origin = button.getBoundingClientRect();
    for (const animation of piece.getAnimations()) animation.cancel();
    button.setPointerCapture(e.pointerId);
    grab.current = {
      id: e.pointerId,
      button,
      piece,
      bounds: button.parentElement!.getBoundingClientRect(),
      origin,
      offsetX: origin.left + origin.width / 2 - e.clientX,
      offsetY: origin.top + origin.height / 2 - e.clientY,
      selected: source === square,
      touch: e.pointerType === "touch",
      lift: 0,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      dragging: false,
    };
    select(square);
  }
  function track(e: PointerEvent<HTMLButtonElement>) {
    const g = grab.current;
    if (!g || e.pointerId !== g.id) return;
    g.x = e.clientX;
    g.y = e.clientY;
    const distance = Math.hypot(g.x - g.startX, g.y - g.startY);
    const threshold = g.touch ? 5 : 2;
    if (!g.dragging && distance > threshold) {
      g.dragging = true;
      g.button.setAttribute("data-held", "");
    }
    if (g.touch) {
      // Lift gradually through the first half-square without lagging behind the finger.
      g.lift = Math.max(g.lift, Math.min(1, (distance - threshold) / (g.origin.width * 0.5)));
    }
    return g;
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const g = track(e);
    if (!g?.dragging || g.frame !== undefined) return;
    g.frame = requestAnimationFrame(() => paintGrab(g));
  }
  function up(e: PointerEvent<HTMLButtonElement>) {
    const g = track(e);
    if (!g) return;
    const over = g.dragging && underPointer(g);
    const dest = over && (over.dataset.square as Square);
    if (over && dest && legal.some((m) => m.to === dest)) {
      const transform = transformFrom(g, over.getBoundingClientRect());
      release(grab);
      choose(dest, transform);
    } else {
      release(grab, true);
      if (g.dragging || g.selected) select(null);
    }
  }
  function cancel(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerId !== grab.current?.id) return;
    release(grab, true);
    select(null);
  }
  const clear = useCallback(() => {
    release(grab, true);
    select(null);
    drop.current = null;
    promote(null);
    cancelPremove?.();
  }, [drop, cancelPremove]);
  useEffect(() => {
    function measure() {
      const g = grab.current;
      if (!g || !g.button.isConnected) return;
      g.bounds = g.button.parentElement!.getBoundingClientRect();
      g.origin = g.button.getBoundingClientRect();
      if (g.dragging && g.frame === undefined) paintGrab(g);
    }
    function reset() {
      release(grab, true);
      select(null);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        clear();
      }
    }
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", reset);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure);
    return () => {
      release(grab);
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", reset);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
    };
  }, [clear]);
  return (
    <div
      className={"board" + (enabled ? " enabled" : "") + (waiting ? " waiting" : "")}
      role="group"
      aria-label="Chessboard"
      aria-disabled={!enabled}
      onContextMenu={(e) => {
        e.preventDefault();
        if (!(e.nativeEvent instanceof PointerEvent) || e.nativeEvent.pointerType !== "touch") clear();
      }}
    >
      {(flipped ? [...SQUARES].reverse() : SQUARES).map((sq, i) => {
        const p = board.get(sq);
        const arrived = p && slide?.to === sq;
        const direction = flipped ? -1 : 1;
        const dx = arrived ? (slide.from.charCodeAt(0) - sq.charCodeAt(0)) * direction : 0;
        const dy = arrived ? (Number(sq[1]) - Number(slide.from[1])) * direction : 0;
        const marked = source === sq || last?.from === sq || last?.to === sq;
        const premove = queued?.from === sq || queued?.to === sq;
        const target = legal.some((m) => m.to === sq);
        const threat = check && p?.type === "k" && p.color === board.turn();
        const name = p ? (p.color === "w" ? "White " : "Black ") + pieceNames[p.type] : "empty";
        return (
          <button
            key={sq}
            ref={arrived ? arrival : undefined}
            data-square={sq}
            aria-label={sq + " " + name}
            aria-pressed={source === sq || premove}
            tabIndex={enabled && (target || p?.color === color) ? 0 : -1}
            className={[
              "square",
              board.squareColor(sq),
              marked ? "marked" : "",
              premove ? "premove" : "",
              threat ? "threat" : "",
              target ? (p ? "capture" : "target") : "",
              enabled && p?.color === color ? "grab" : "",
              arrived ? "arrived" : "",
            ].join(" ")}
            style={
              arrived
                ? ({ "--origin": `translate(${dx * 100}%, ${dy * 100}%)` } as React.CSSProperties)
                : undefined
            }
            onClick={(e) => {
              if (e.detail === 0) {
                if (queued) cancelPremove?.();
                choose(sq);
              }
            }}
            onPointerDown={(e) => down(e, sq)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={cancel}
            onLostPointerCapture={cancel}
          >
            {i % 8 === 0 && <b className="rank">{sq[1]}</b>}
            {i >= 56 && <b className="file">{sq[0]}</b>}
            {p && <Piece {...p} />}
          </button>
        );
      })}

      {hints && <HintArrows hints={hints} flipped={flipped} />}
      {promotion && (
        <div className="promote">
          <section role="dialog" aria-label="Promote pawn">
            {(["q", "r", "b", "n"] as PieceSymbol[]).map((type) => (
              <button
                key={type}
                aria-label={pieceNames[type]}
                onClick={() => {
                  onMove({ ...promotion, promotion: type }, !!board.get(promotion.to));
                  promote(null);
                }}
              >
                <Piece type={type} color={color} />
              </button>
            ))}
            <button
              className="icon"
              aria-label="Cancel"
              onClick={() => {
                drop.current = null;
                promote(null);
              }}
            >
              <X />
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

export function Tools({
  flip,
  undo,
  reset,
  empty,
}: {
  flip: () => void;
  undo?: () => void;
  reset?: () => void;
  empty?: boolean;
}) {
  return (
    <div className="tools">
      {undo && (
        <button
          className="icon"
          disabled={empty}
          title="Undo move"
          aria-label="Undo move"
          onClick={undo}
        >
          <Undo2 />
        </button>
      )}
      {reset && (
        <button
          className="icon"
          disabled={empty}
          title="Reset board"
          aria-label="Reset board"
          onClick={reset}
        >
          <RotateCcw />
        </button>
      )}
      <button className="icon" title="Flip board" aria-label="Flip board" onClick={flip}>
        <ArrowDownUp />
      </button>
    </div>
  );
}
