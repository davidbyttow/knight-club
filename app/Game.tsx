import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bot as Robot,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CalendarDays,
  Flag,
  Handshake,
  History,
  Lightbulb,
  LoaderCircle,
  MessageCircle,
  Swords,
  Trophy,
  Undo2,
  X,
  Zap,
} from "lucide-react";
import type { Chess, Color, PieceSymbol } from "chess.js";
import {
  type Match,
  type Step,
  type Player,
  type QuickAction,
  type TakebackReply,
  giftSeconds,
  giftDisplayMs,
  chatDisplayMs,
  quickChats,
  turn,
  remaining,
  replay,
  opposite,
  runningClock,
  formatClock,
  formatMode,
} from "../lib/chess";
import { legalPremove } from "../lib/premove";
import { Piece } from "./Piece";
import { Avatar, PlayerName, usePlayerStatus, StatsLink } from "./Art";
import { Board, Tools } from "./Board";
import { enableAudio, prepareVictory, soundMove } from "./sounds";
import { Victory } from "./Victory";
import { Modal } from "./Notifications";
import { difficulty, isBot, type BotMatch, type Bot } from "../lib/bots";
import { BotAvatar } from "./Bots";
import { hintCounts, hintsAt, hintsLeft, playedHint } from "../lib/hints";
import { HintRecap } from "./HintRecap";

// Use the server timestamp so a refresh doesn't replay old messages or gifts.
export function useRecent(at: number | undefined, offset: number, duration: number) {
  const [expired, expire] = useState<number>();
  const until = (at ?? 0) + duration - offset;
  useEffect(() => {
    if (at === undefined || expired === at) return;
    const timer = setTimeout(() => expire(at), Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [at, expired, until]);
  return at !== undefined && expired !== at && Date.now() < until;
}

function QuickChats({ send }: { send: (action: QuickAction) => void }) {
  const [open, show] = useState(false);
  return (
    <>
      <button
        className="icon chat-trigger"
        aria-label="Quick chat"
        title="Quick chat"
        onClick={() => show(true)}
      >
        <MessageCircle size={21} />
      </button>
      {open && (
        <Modal title="Quick chat" close={() => show(false)}>
          <h2>Quick chat</h2>
          <div className="chat-options">
            {quickChats.map((text) => (
              <button
                key={text}
                className="secondary"
                onClick={() => {
                  show(false);
                  send({ action: "chat", text });
                }}
              >
                {text}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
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
  quick,
  hint,
  searching,
}: {
  game: Match | BotMatch;
  board: Chess;
  color: Color;
  me: Player;
  offset: number;
  quick?: (action: QuickAction) => void;
  hint?: () => void;
  searching?: boolean;
}) {
  const active = game.status === "active" && color === turn(game);
  const running = runningClock(game) === color;
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    if (running) {
      tick(Date.now());
      const timer = setInterval(() => tick(Date.now()), 100);
      return () => clearInterval(timer);
    }
  }, [running]);
  const left = remaining(game, color, now + offset);
  const name = game[color];
  const boardCreated =
    "created" in game && game.status === "active" && name !== me ? game.created : undefined;
  const robot = isBot(name);
  const status = usePlayerStatus(robot ? undefined : name, boardCreated);
  const message = "chat" in game ? game.chat?.[color] : undefined;
  const speaking = useRecent(message?.at, offset, chatDisplayMs);
  const gift = "gifts" in game ? game.gifts?.[color] : undefined;
  const gifted = useRecent(gift?.at, offset, giftDisplayMs);
  const giveLabel = "Give " + name + " " + giftSeconds + " seconds";
  const count = game.status === "active" && game.hints ? hintsLeft(game.hints, color) : undefined;
  const hintLabel = count + (count === 1 ? " hint left" : " hints left");
  return (
    <div className="seat">
      <span className="identity">
        {robot ? (
          <BotAvatar name={name} />
        ) : (
          <StatsLink name={name}>
            <Avatar name={name} boardCreated={boardCreated} />
          </StatsLink>
        )}
        <span>
          {robot ? (
            name
          ) : (
            <StatsLink name={name}>
              <PlayerName name={name} />
            </StatsLink>
          )}{" "}
          {active ? (
            <small className={me === name ? "turn-badge mine" : "turn-badge"}>
              {me === name ? "Your move" : robot ? "Thinking…" : "To move"}
            </small>
          ) : game.winner === name ? (
            <small className="winner-badge">
              <Trophy size={14} /> Winner
            </small>
          ) : (
            me === name && <small>You</small>
          )}
          <span className="seat-details">
            {speaking && (
              <span className="chat-bubble" role="status" aria-label={name + " says"}>
                {message?.text}
              </span>
            )}
            {robot && <small>{difficulty[name]}</small>}
            {boardCreated !== undefined && status && (
              <small className="board-status" data-status={status} aria-live="polite">
                {status}
              </small>
            )}
            <Material board={board} color={color} />
          </span>
        </span>
      </span>
      {(game.mode !== "Untimed" || count !== undefined) && (
        <div className="clock-group" data-gifted={gifted || undefined}>
          {count !== undefined &&
            (name === me ? (
              <button
                className="hint-count"
                disabled={!hint}
                aria-label={searching && active ? "Finding hints" : "Use hint, " + hintLabel}
                title={hintLabel}
                onClick={hint}
              >
                {searching && active ? <LoaderCircle size={18} /> : <Lightbulb size={18} />}
                <span>Hint</span> {count}
              </button>
            ) : (
              <span className="hint-count" aria-label={name + ", " + hintLabel} title={hintLabel}>
                {searching && active ? <LoaderCircle size={18} /> : <Lightbulb size={18} />}
                {count}
              </span>
            ))}
          {quick && name !== me && (
            <button
              className="give-time"
              aria-label={giveLabel}
              title={giveLabel}
              onClick={() => quick({ action: "give-time" })}
            >
              +{giftSeconds}s
            </button>
          )}
          {gifted && name === me && (
            <span className="gift-flash" role="status">
              +{gift?.seconds}s
            </span>
          )}
          {game.mode !== "Untimed" && (
            <span className={"clock" + (running ? " running" : "") + (left < 20000 ? " low" : "")}>
              <Clock3 size={20} />
              {formatClock(left)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function Game({
  game,
  sound,
  me,
  busy,
  controls,
  offset,
  close,
  review,
  covered,
  reportBoard,
}: {
  game: Match | BotMatch;
  me: Player;
  busy: boolean;
  controls: {
    move: (step: Step) => void | Promise<unknown>;
    resign: () => void;
    cancel?: () => void;
    rematch: () => void;
    draw?: (action: "draw" | "decline") => void;
    undo?: () => void;
    hint?: () => void;
    hintStatus?: "thinking" | "failed";
    retryBot?: () => void;
    quick?: (action: QuickAction) => void;
    requestTakeback?: () => void;
    replyTakeback?: (action: TakebackReply, requestId: string) => void;
  };
  sound: boolean;
  offset: number;
  close: () => void;
  review: boolean;
  covered: boolean;
  reportBoard: (created: number | Bot | null) => void;
}) {
  const [flipped, flip] = useState(game.b === me);
  const [confirm, ask] = useState<"resign" | "draw">();
  const [cursor, seek] = useState<{ index: number; slide: Step | null }>();
  const [pending, preview] = useState<Step>();
  const [queued, queue] = useState<{ step: Step; ply: number }>();
  const cancelPremove = useCallback(() => queue(undefined), []);
  const finished = game.status === "finished";
  const bot = "bot" in game ? game.bot : undefined;
  // The board is visible before White moves. Its creation time stays stable across that move.
  const created = "created" in game ? game.created : game.bot;
  const rival = game.w === me ? game.b : game.w;
  const boardArea = useRef<HTMLElement>(null);
  useEffect(() => {
    if (finished || covered || !boardArea.current) return;
    // Observe the stable board area. The squares remount after each move.
    const observer = new IntersectionObserver(
      ([entry]) => reportBoard(entry.intersectionRatio >= 0.2 ? created : null),
      { threshold: 0.2 },
    );
    observer.observe(boardArea.current);
    return () => {
      observer.disconnect();
      reportBoard(null);
    };
  }, [finished, covered, created, reportBoard]);
  const steps = game.moves;
  // An unset cursor follows new moves. An explicit cursor stays on the
  // selected position, even if another move arrives while looking back.
  const pos = Math.min(cursor?.index ?? steps.length, steps.length);
  const lookingBack = pos < steps.length;
  const saving = !!pending && busy && !finished;
  const hints =
    game.hints && !saving
      ? {
          choices: finished && !lookingBack ? undefined : hintsAt(game, pos),
          played: playedHint(game, pos),
        }
      : undefined;
  const hint = !lookingBack && !covered && !confirm && !busy ? controls.hint : undefined;
  const searching = !lookingBack && !saving && !hints?.choices && controls.hintStatus === "thinking";
  const liveBoard = useMemo(() => {
    const b = replay(steps);
    if (pending && saving) {
      try {
        b.move(pending);
      } catch {}
    }
    return b;
  }, [steps, pending, saving]);
  const board = useMemo(
    () => (lookingBack ? replay(steps, pos) : liveBoard),
    [lookingBack, steps, pos, liveBoard],
  );
  const navigate = useCallback(
    (target: number) => {
      if (saving || target < 0 || target === pos) return;
      if (target >= steps.length) return seek(undefined);
      const undone = steps[target];
      let slide: Step | null = null;
      if (target === pos - 1) slide = { from: undone.to, to: undone.from };
      if (target === pos + 1) slide = steps[pos];
      seek({ index: target, slide });
    },
    [steps, pos, saving],
  );
  useEffect(() => {
    if (covered || confirm) return;
    function keydown(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        (e.target instanceof HTMLElement &&
          (e.target.isContentEditable || e.target.closest("input,textarea,select"))) ||
        document.querySelector("dialog[open], .promote, .square[data-held]")
      )
        return;
      switch (e.key) {
        case "ArrowLeft":
          navigate(pos - 1);
          break;
        case "ArrowRight":
          navigate(pos + 1);
          break;
        case "Home":
          navigate(0);
          break;
        case "End":
          navigate(steps.length);
          break;
        default:
          return;
      }
      e.preventDefault();
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [covered, confirm, pos, steps.length, navigate]);
  const bottom = flipped ? "b" : "w";
  const playing = [game.w, game.b].includes(me);
  const player = game.w === me ? "w" : "b";
  const active = playing && game.status === "active";
  useEffect(() => {
    if (active && sound) void prepareVictory();
  }, [active, sound]);
  const mine = liveBoard.turn() === player;
  const waitingForHint = mine && searching;
  // A player can queue the next move while the preceding move is saving.
  const ply = steps.length + Number(liveBoard.turn() !== turn(game));
  const premove = active && !mine && queued?.ply === ply ? queued.step : undefined;
  async function play(step: Step, capture: boolean) {
    if (waitingForHint) return;
    if (sound) {
      enableAudio();
      soundMove(capture);
    }
    if (bot) return void controls.move(step);
    preview(step);
    await controls.move(step);
    preview(undefined);
  }
  const runPremove = useEffectEvent((step: Step) => {
    const move = legalPremove(liveBoard, step);
    if (move) void play(step, !!move.captured);
  });
  useEffect(() => {
    if (!queued) return;
    if (active && !mine && ply === queued.ply) return;
    // Consume it once, only for the very next reply. An undo, a missed
    // turn on another device or a failed optimistic move invalidates it.
    if (active && mine && ply === queued.ply + 1) {
      if (busy) return;
      runPremove(queued.step);
    }
    cancelPremove();
  }, [active, mine, queued, ply, busy, cancelPremove]);
  const moveList = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = moveList.current;
    if (!list) return;
    const row = list.querySelector(".current")?.parentElement;
    list.scrollTop = row ? row.offsetTop - list.offsetHeight / 2 : 0;
  }, [pos]);
  const offer = "offer" in game ? game.offer : null;
  const quick = active ? controls.quick : undefined;
  const takeback = "takeback" in game ? game.takeback : undefined;
  const reply = "takebackResult" in game ? game.takebackResult : undefined;
  const showReply = useRecent(reply?.at, offset, 3200);
  const canRequest =
    active &&
    controls.requestTakeback &&
    steps.length > 0 &&
    !takeback &&
    !lookingBack &&
    game[turn(game)] !== me;
  const replayControls = [
    [0, "Start", ChevronFirst, "Home"],
    [pos - 1, "Previous", ChevronLeft, "ArrowLeft"],
    [pos + 1, "Next", ChevronRight, "ArrowRight"],
    [steps.length, finished ? "End" : "Back to live", ChevronLast, "End"],
  ] as const;
  const positionLabel =
    pos === 0
      ? "Starting position"
      : "Reviewing " + Math.ceil(pos / 2) + (pos % 2 ? ". " : "... ") + steps[pos - 1].san;
  const result = game.winner ? game.winner + " wins" : "Draw";
  return (
    <main className="play live">
      <section
        className="board-wrap"
        data-reviewing={(lookingBack && !finished) || undefined}
        ref={boardArea}
      >
        <Seat
          board={board}
          color={opposite(bottom)}
          game={game}
          me={me}
          offset={offset}
          quick={quick}
          hint={hint}
          searching={searching}
        />
        <Board
          board={board}
          last={lookingBack ? steps[pos - 1] : (pending ?? steps[pos - 1])}
          slide={lookingBack ? cursor?.slide : undefined}
          enabled={active && !lookingBack && !waitingForHint && (!busy || !mine)}
          player={active && !lookingBack ? player : undefined}
          queued={lookingBack ? undefined : premove}
          hints={hints}
          cancelPremove={cancelPremove}
          flipped={flipped}
          onMove={(step, capture) => {
            if (!mine) queue({ step, ply });
            else void play(step, capture);
          }}
        />
        {finished && game.winner === me && !review && !lookingBack && !covered && (
          <Victory id={game.id} reason={game.reason} sound={sound} />
        )}
        <Seat
          board={board}
          color={bottom}
          game={game}
          me={me}
          offset={offset}
          quick={quick}
          hint={hint}
          searching={searching}
        />
      </section>
      <div className="rail">
        <section className="card inset game-panel">
          <div className="title">
            {finished ? (
              <Trophy className="gold-icon" />
            ) : bot ? (
              <Robot />
            ) : game.mode === "24h" ? (
              <CalendarDays className="gold-icon" />
            ) : (
              <Zap className="gold-icon" fill="currentColor" />
            )}
            <h1>
              {finished ? result : game.mode === "Untimed" ? "Bot practice" : formatMode(game.mode)}
            </h1>
            {quick && <QuickChats send={quick} />}
            <Tools flip={() => flip(!flipped)} />
          </div>
          <div className="turn-info">
            <p aria-live="polite">
              {lookingBack && !finished && <span className="viewing-move">{positionLabel} · </span>}
              {controls.retryBot ? (
                <>
                  IM couldn’t move.{" "}
                  <button className="link" onClick={controls.retryBot}>
                    Retry
                  </button>
                </>
              ) : premove ? (
                <button
                  type="button"
                  className="cancel-premove"
                  aria-label="Cancel premove"
                  onClick={cancelPremove}
                >
                  Premove {premove.from} → {premove.to}
                  {premove.promotion?.toUpperCase()}
                  <X size={16} />
                </button>
              ) : finished ? (
                game.reason +
                " · " +
                (bot || game.mode === "Untimed" ? "Bot practice" : formatMode(game.mode))
              ) : (
                (mine ? "Your move" : bot ? bot + " is thinking…" : rival + " to move") +
                (liveBoard.isCheck() ? " · Check" : "")
              )}
            </p>
            {canRequest && (
              <button
                className="request-takeback"
                aria-label="Request takeback"
                title="Request takeback"
                disabled={busy}
                onClick={() => {
                  cancelPremove();
                  controls.requestTakeback?.();
                }}
              >
                <Undo2 size={17} /> Takeback
              </button>
            )}
          </div>
          {finished && <HintRecap first={game.w} second={game.b} used={hintCounts(game.hints)} />}
          {hints &&
            (searching || hints.choices || (!lookingBack && controls.hintStatus === "failed")) && (
              <div className="hint-line" role="status">
                <Lightbulb size={17} />
                {searching ? (
                  mine ? (
                    "Finding moves…"
                  ) : (
                    rival + " is using a hint…"
                  )
                ) : hints.choices ? (
                  <>
                    {lookingBack
                      ? game[board.turn()] + " saw"
                      : game[board.turn()] === me
                        ? "Try"
                        : game[board.turn()] + " sees"}
                    {hints.choices.map((choice) => (
                      <b key={choice.san}>{choice.san}</b>
                    ))}
                  </>
                ) : (
                  "Hint unavailable. No hint spent."
                )}
              </div>
            )}
          {showReply && (
            <div className="takeback-result" role="status">
              {reply?.accepted ? "Takeback accepted" : "Takeback declined"}
            </div>
          )}
          {active && takeback && (
            <div className="takeback">
              <strong role="status">
                {takeback.by === me
                  ? "Takeback requested for " + steps.at(-1)?.san
                  : takeback.by + " wants to take back " + steps.at(-1)?.san}
              </strong>
              {takeback.by === me ? (
                <button
                  disabled={busy}
                  onClick={() => controls.replyTakeback?.("withdraw-takeback", takeback.id)}
                >
                  Withdraw
                </button>
              ) : (
                <div>
                  <button
                    className="accept"
                    disabled={busy}
                    aria-label="Accept takeback"
                    onClick={() => controls.replyTakeback?.("accept-takeback", takeback.id)}
                  >
                    Accept
                  </button>
                  <button
                    disabled={busy}
                    aria-label="Decline takeback"
                    onClick={() => controls.replyTakeback?.("decline-takeback", takeback.id)}
                  >
                    Decline
                  </button>
                </div>
              )}
            </div>
          )}
          <div className="notation" ref={moveList}>
            {!steps.length && (
              <span className="empty">
                {!finished && game.mode !== "Untimed"
                  ? "Clocks start on White’s first move"
                  : "No moves yet"}
              </span>
            )}
            {steps.map(
              (_, i) =>
                i % 2 === 0 && (
                  <div key={i}>
                    <small>{i / 2 + 1}.</small>
                    {steps.slice(i, i + 2).map((step, j) => (
                      <button
                        key={j}
                        className={pos === i + j + 1 ? "current" : ""}
                        aria-current={pos === i + j + 1 ? "step" : undefined}
                        disabled={saving}
                        onClick={() => navigate(i + j + 1)}
                      >
                        {step.san}
                      </button>
                    ))}
                  </div>
                ),
            )}
          </div>
          <div className="replay-controls" role="group" aria-label="Move history">
            {replayControls.map(([target, label, Icon, key]) => (
              <button
                className={key === "End" && !finished ? "go-live" : "icon"}
                key={key}
                aria-label={label}
                aria-keyshortcuts={key}
                title={label + " (" + key + ")"}
                disabled={saving || target < 0 || target > steps.length || target === pos}
                onClick={() => navigate(target)}
              >
                {key === "End" && !finished ? lookingBack ? "Back to live" : "Live" : <Icon />}
              </button>
            ))}
          </div>
          {finished ? (
            <>
              {playing && !review && (
                <button className="primary" disabled={busy} onClick={controls.rematch}>
                  <Swords />
                  Rematch
                </button>
              )}
              <button className="plain" onClick={close}>
                {review ? <History size={18} /> : <ArrowLeft size={18} />}
                {review ? "Back to history" : "New game"}
              </button>
            </>
          ) : !steps.length && controls.cancel ? (
            <button className="plain" disabled={busy} onClick={controls.cancel}>
              Cancel game
            </button>
          ) : (
            <>
              {offer && (
                <div className="draw">
                  <p>{offer === me ? "Draw offered" : offer + " offers a draw"}</p>
                  {offer !== me && (
                    <button className="primary" disabled={busy} onClick={() => controls.draw?.("draw")}>
                      Accept draw
                    </button>
                  )}
                  <button className="plain" disabled={busy} onClick={() => controls.draw?.("decline")}>
                    {offer === me ? "Withdraw" : "Decline"}
                  </button>
                </div>
              )}
              <div className="game-actions">
                {game.mode === "Untimed" && (
                  <button
                    className="secondary"
                    disabled={lookingBack || !controls.undo}
                    onClick={controls.undo}
                  >
                    <Undo2 /> Undo
                  </button>
                )}
                {!bot && !offer && (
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
              : bot
                ? "This ends your practice game against " + bot + "."
                : "This will give " + rival + " the win."}
          </p>
          <button
            className="primary"
            onClick={() => {
              if (confirm === "draw") controls.draw?.("draw");
              else controls.resign();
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
