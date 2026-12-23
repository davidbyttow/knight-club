import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flag,
  Handshake,
  History,
  Swords,
  Trophy,
  Zap,
} from "lucide-react";
import type { Chess, Color, PieceSymbol } from "chess.js";
import {
  type Match,
  type Step,
  type Player,
  side,
  opponent,
  turn,
  remaining,
  replay,
  opposite,
} from "../lib/chess";
import { Piece } from "./Piece";
import { Avatar, usePlayerStatus } from "./Art";
import { Board, Tools } from "./Board";
import { enableAudio, soundMove } from "./sounds";
import { Modal } from "./Notifications";
import type { Actions } from "./Lobby";

function clock(ms: number) {
  const s = Math.ceil(ms / 1000);
  if (ms < 10000)
    return "0:" + String(Math.floor(ms / 1000)).padStart(2, "0") + "." + (Math.floor(ms / 100) % 10);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
const pieceValue: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function Material({ board, color }: { board: Chess; color: Color }) {
  const { pieces, lead } = useMemo(() => {
    const pieces = board
      .history({ verbose: true })
      .filter((m) => m.color === color && m.captured)
      .map((m) => m.captured!)
      .sort((a, b) => pieceValue[a] - pieceValue[b]);
    const lead = board
      .board()
      .flat()
      .reduce((n, p) => n + (p ? (p.color === color ? 1 : -1) * pieceValue[p.type] : 0), 0);
    return { pieces, lead };
  }, [board, color]);
  return pieces.length || lead > 0 ? (
    <span className="material">
      <span className="captures">
        {pieces.map((type, i) => (
          <Piece key={i} type={type} color={opposite(color)} />
        ))}
      </span>
      {lead > 0 && <b>+{lead}</b>}
    </span>
  ) : null;
}
function Seat({
  game,
  board,
  color,
  me,
  offset,
}: {
  game: Match;
  board: Chess;
  color: Color;
  me: Player;
  offset: number;
}) {
  const active = game.status === "active" && color === turn(game);
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    if (active) {
      tick(Date.now());
      const timer = setInterval(() => tick(Date.now()), 100);
      return () => clearInterval(timer);
    }
  }, [active]);
  const left = remaining(game, color, now + offset);
  const name = game[color];
  const boardStarted = game.status === "active" && name !== me ? game.started : undefined;
  const status = usePlayerStatus(name, boardStarted);
  return (
    <div className="seat">
      <span className="identity">
        <Avatar name={name} boardStarted={boardStarted} />
        <span>
          {name}{" "}
          {active ? (
            <small className={me === name ? "turn-badge mine" : "turn-badge"}>
              {me === name ? "Your move" : "To move"}
            </small>
          ) : (
            me === name && <small>You</small>
          )}
          <span className="seat-details">
            {boardStarted !== undefined && status && (
              <small className="board-status" data-status={status} aria-live="polite">
                {status}
              </small>
            )}
            <Material board={board} color={color} />
          </span>
        </span>
      </span>
      <span className={"clock" + (active ? " running" : "") + (left < 20000 ? " low" : "")}>
        <Clock3 size={20} />
        {clock(left)}
      </span>
    </div>
  );
}

export function Game({
  game,
  sound,
  data,
  busy,
  send,
  offset,
  close,
  review,
  covered,
  reportBoard,
}: Actions & {
  game: Match;
  sound: boolean;
  offset: number;
  close: () => void;
  review: boolean;
  covered: boolean;
  reportBoard: (started: number | null) => void;
}) {
  const [flipped, flip] = useState(game.b === data.me);
  const [confirm, ask] = useState<"resign" | "draw">();
  const [index, seek] = useState<number>();
  const [pending, preview] = useState<Step>();
  const finished = game.status === "finished";
  const boardArea = useRef<HTMLElement>(null);
  useEffect(() => {
    if (finished || covered || !boardArea.current) return;
    // Observe the stable board area. The squares remount after each move.
    const observer = new IntersectionObserver(
      ([entry]) => reportBoard(entry.intersectionRatio >= 0.2 ? game.started : null),
      { threshold: 0.2 },
    );
    observer.observe(boardArea.current);
    return () => {
      observer.disconnect();
      reportBoard(null);
    };
  }, [finished, covered, game.started, reportBoard]);
  const steps = game.moves;
  const pos = finished ? (index ?? steps.length) : steps.length;
  const board = useMemo(() => {
    const b = replay(steps, pos);
    if (pending && busy && !finished) {
      try {
        b.move(pending);
      } catch {}
    }
    return b;
  }, [steps, pos, finished, pending, busy]);
  const bottom = flipped ? "b" : "w";
  const mine = side(game, data.me) === turn(game);
  const playing = [game.w, game.b].includes(data.me);
  const moveList = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = moveList.current;
    if (!list) return;
    const row = list.querySelector(".current")?.parentElement;
    if (row) list.scrollTop = row.offsetTop - list.offsetHeight / 2;
  }, [pos]);
  const act = (action: "draw" | "decline" | "resign") => send({ action, id: game.id });
  const controls = [
    [0, "Start", ChevronFirst],
    [pos - 1, "Previous", ChevronLeft],
    [pos + 1, "Next", ChevronRight],
    [steps.length, "End", ChevronLast],
  ] as const;
  const result = game.winner ? game.winner + " wins" : "Draw";
  return (
    <main className="play live">
      <section className="board-wrap" ref={boardArea}>
        <Seat board={board} color={opposite(bottom)} game={game} me={data.me} offset={offset} />
        <Board
          board={board}
          last={pending ?? steps[pos - 1]}
          enabled={!finished && mine && !busy}
          flipped={flipped}
          onMove={async (step, capture) => {
            if (sound) {
              enableAudio();
              soundMove(capture);
            }
            preview(step);
            await send({ action: "move", id: game.id, step, ply: steps.length });
            preview(undefined);
          }}
        />
        <Seat board={board} color={bottom} game={game} me={data.me} offset={offset} />
      </section>
      <div className="rail">
        <section className="card inset game-panel">
          <div className="title">
            {finished ? (
              <Trophy className="gold-icon" />
            ) : (
              <Zap className="gold-icon" fill="currentColor" />
            )}
            <h1>{finished ? result : game.mode.replace("+", " + ") + " Blitz"}</h1>
            <Tools flip={() => flip(!flipped)} />
          </div>
          <p aria-live="polite">
            {finished
              ? game.reason + " · " + game.mode + " blitz"
              : (mine ? "Your move" : opponent(game, data.me) + " to move") +
                (board.isCheck() ? " · Check" : "")}
          </p>
          <div className="notation" ref={moveList}>
            {!steps.length && <span className="empty">No moves yet</span>}
            {steps.map(
              (_, i) =>
                i % 2 === 0 && (
                  <div key={i}>
                    <small>{i / 2 + 1}.</small>
                    {steps.slice(i, i + 2).map((step, j) => (
                      <button
                        key={j}
                        className={pos === i + j + 1 ? "current" : ""}
                        disabled={!finished}
                        onClick={() => seek(i + j + 1)}
                      >
                        {step.san}
                      </button>
                    ))}
                  </div>
                ),
            )}
          </div>
          {finished ? (
            <>
              <div className="replay-controls">
                {controls.map(([target, label, Icon]) => (
                  <button
                    className="icon"
                    key={label}
                    aria-label={label}
                    disabled={target < 0 || target > steps.length || target === pos}
                    onClick={() => seek(target)}
                  >
                    <Icon />
                  </button>
                ))}
              </div>
              {playing && !review && (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    send({ action: "challenge", mode: game.mode, opponent: opponent(game, data.me) })
                  }
                >
                  <Swords />
                  Rematch
                </button>
              )}
              <button className="plain" onClick={close}>
                {review ? <History size={18} /> : <ArrowLeft size={18} />}
                {review ? "Back to history" : "New game"}
              </button>
            </>
          ) : (
            <>
              {game.offer && (
                <div className="draw">
                  <p>{game.offer === data.me ? "Draw offered" : game.offer + " offers a draw"}</p>
                  {game.offer !== data.me && (
                    <button className="primary" disabled={busy} onClick={() => act("draw")}>
                      Accept draw
                    </button>
                  )}
                  <button className="plain" disabled={busy} onClick={() => act("decline")}>
                    {game.offer === data.me ? "Withdraw" : "Decline"}
                  </button>
                </div>
              )}
              <div className="game-actions">
                {!game.offer && (
                  <button className="secondary" disabled={busy} onClick={() => ask("draw")}>
                    <Handshake />
                    Offer draw
                  </button>
                )}
                <button className="secondary" disabled={busy} onClick={() => ask("resign")}>
                  <Flag />
                  Resign
                </button>
              </div>
            </>
          )}
        </section>
      </div>
      {confirm && !finished && (
        <Modal close={() => ask(undefined)} title="Confirm">
          <h2>{confirm === "draw" ? "Offer a draw?" : "Resign this game?"}</h2>
          <p>
            {confirm === "draw"
              ? "Your opponent can accept or decline."
              : "This will give " + opponent(game, data.me) + " the win."}
          </p>
          <button
            className="primary"
            onClick={() => {
              void act(confirm);
              ask(undefined);
            }}
          >
            {confirm === "draw" ? "Offer draw" : "Resign"}
          </button>
          <button className="plain" onClick={() => ask(undefined)}>
            Keep playing
          </button>
        </Modal>
      )}
    </main>
  );
}
