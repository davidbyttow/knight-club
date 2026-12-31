"use client";

import { useState, useEffect, useMemo } from "react";
import {
  Bell,
  ChessKnight,
  History,
  Layers,
  LogIn,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Board, Tools } from "./Board";
import { enableAudio, soundMove } from "./sounds";
import { Avatar, Presence } from "./Art";
import {
  chatDisplayMs,
  gameOver,
  hintTimeoutMs,
  openGames,
  opponent,
  replay,
  turn,
  turnSerial,
  type Step,
  type Player,
} from "../lib/chess";
import { useClub } from "./useClub";
import { useBotGame } from "./useBotGame";
import { canHint } from "../lib/hints";
import { Access } from "./Access";
import { AppUpdate } from "./AppUpdate";
import { GameHistory, Invitation, NewGame, Leaderboard, OngoingGames, Standings } from "./Lobby";
import { Game, useRecent } from "./Game";
import { PlayerStats } from "./Stats";
import { Settings, useAlerts } from "./Notifications";

function Practice({ sound }: { sound: boolean }) {
  const [steps, set] = useState<Step[]>([]);
  const [flipped, flip] = useState(false);
  const board = useMemo(() => replay(steps), [steps]);
  const end = gameOver(board);
  return (
    <section className="board-wrap practice" data-in-progress={!!steps.length || undefined}>
      <Board
        board={board}
        last={steps.at(-1)}
        flipped={flipped}
        enabled={!end}
        onMove={(step, capture) => {
          if (sound) {
            enableAudio();
            soundMove(capture);
          }
          set([...steps, step]);
        }}
      />
      <div className="practice-row">
        <div>
          <strong>Practice board</strong>
          <span>
            <i className={board.turn()} />
            {end || (board.turn() === "w" ? "White" : "Black") + " to move"}
            {!end && board.isCheck() ? " · Check" : ""}
          </span>
        </div>
        <Tools
          undo={() => set(steps.slice(0, -1))}
          reset={() => set([])}
          empty={!steps.length}
          flip={() => flip(!flipped)}
        />
      </div>
    </section>
  );
}

export default function Club({ remembered, version }: { remembered: boolean; version: string | null }) {
  const [sound, toggle] = useState(true);
  const {
    data,
    busy,
    loading,
    offline,
    error,
    setError,
    sync,
    sendQuick,
    sendHint,
    findingHint,
    refresh,
    result,
    setResult,
    selectGame,
    timeOffset,
    online,
    reportBoard,
  } = useClub(remembered, sound);
  const [tab, go] = useState<"Play" | "Games" | "Leaderboard" | "History">("Play");
  const [review, reviewing] = useState(false);
  const [guestPractice, practice] = useState(false);
  const [botMode, setBotMode] = useState(false);
  const [modal, show] = useState<"profile" | "alerts" | { name: Player; botsOnly: boolean }>();
  const alerts = useAlerts(data);
  const match = data?.match;
  const pendingHint = useRecent(match?.hintStarted, timeOffset, hintTimeoutMs);
  const analyzing = findingHint || pendingHint;
  const showChat = useRecent(
    tab !== "Play" || alerts.chatGame?.id !== match?.id ? alerts.chat?.at : undefined,
    timeOffset,
    chatDisplayMs,
  );
  const live = match?.status === "active";
  const [parkBot, setParkBot] = useState(false);
  const computer = useBotGame(data?.me, !!match || !!result || parkBot, sound, refresh);
  const botGame = computer.local?.status === "active" ? computer.local : undefined;
  const games = data ? openGames(data) : [];
  const total = games.length + Number(!!botGame);
  const humanGame = live ? match : result;
  const game = humanGame ?? computer.game;
  const needsAlerts =
    !!data?.pushKey && !game && !modal && alerts.status !== "checking" && alerts.status !== "on";
  const toMove = game?.status === "active" ? game[turn(game)] : undefined;
  const myTurn = !!toMove && toMove === data?.me;
  useEffect(() => {
    const status = myTurn ? "Your move" : toMove && toMove + " to move";
    document.title =
      (alerts.count > 1 ? "(" + alerts.count + ") " : "") +
      (status ? status + " · Knight Club" : "Knight Club");
  }, [myTurn, toMove, alerts.count]);
  useEffect(() => {
    toggle(localStorage.getItem("sound") !== "off");
    function open(event: MessageEvent) {
      if (event.data?.type === "test-received") return;
      if (event.data?.type === "game-update") {
        refresh();
        return;
      }
      if (event.data?.type !== "open-game") return;
      if (event.data.id) history.replaceState(null, "", "/?match=" + encodeURIComponent(event.data.id));
      go("Play");
      show(undefined);
      refresh();
    }
    function audio() {
      if (localStorage.getItem("sound") !== "off") enableAudio();
    }
    document.addEventListener("pointerdown", audio, { once: true });
    navigator.serviceWorker?.addEventListener("message", open);
    return () => {
      navigator.serviceWorker?.removeEventListener("message", open);
      document.removeEventListener("pointerdown", audio);
    };
  }, [refresh]);
  useEffect(() => {
    if (match?.id || result?.id) {
      go("Play");
      if (match?.id) reviewing(false);
      if (live) show(undefined);
      window.scrollTo(0, 0);
    }
  }, [match?.id, result?.id, live]);
  useEffect(() => {
    if (error && data) {
      const timer = setTimeout(() => setError(""), 5000);
      return () => clearTimeout(timer);
    }
  }, [error, data, setError]);
  const actions = data && { data, busy, send: sync };
  const navigate = (page: typeof tab) => {
    if (review && page !== "Play") setResult(undefined);
    go(page);
    window.scrollTo(0, 0);
  };
  function openGame(id?: string) {
    if (busy) return;
    reviewing(false);
    if (computer.local?.status === "finished") computer.close();
    setParkBot(!!botGame && id !== botGame.id);
    if (!id) setBotMode(false);
    selectGame(id);
    navigate("Play");
    show(undefined);
  }
  const icon = sound ? <Volume2 /> : <VolumeX />;
  return (
    <Presence
      value={{
        surnames: data?.surnames,
        avatars: data?.avatars,
        stats: (name, botsOnly) => show({ name, botsOnly }),
        online: offline ? undefined : online,
        playingElsewhere: offline ? undefined : data?.playingElsewhere,
      }}
    >
      <header>
        <div className="bar">
          <button
            className="brand"
            onClick={() => {
              navigate("Play");
              practice(false);
            }}
          >
            <img src="/knight.svg" width="42" height="42" alt="" />
            Knight Club
          </button>
          {data && (
            <nav>
              {(["Play", "Games", "Leaderboard", "History"] as const).map((name, i) => {
                const Icon = [Swords, Layers, Trophy, History][i];
                return (
                  <button
                    key={name}
                    aria-current={tab === name ? "page" : undefined}
                    className={name === "Play" && myTurn && tab !== "Play" ? "turn-link" : undefined}
                    onClick={() => navigate(name)}
                  >
                    <Icon size={19} />
                    {name === "Play" && toMove && tab !== "Play"
                      ? myTurn
                        ? "Your move"
                        : "Resume"
                      : name}
                    {name === "Games" && total > 0 && (
                      <span
                        className="games-count"
                        aria-hidden
                        data-attention={alerts.count > 0 || undefined}
                      >
                        {total}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}
          <div className="actions">
            {!data && (
              <button className="mobile-toggle" onClick={() => practice(!guestPractice)}>
                {guestPractice ? (
                  <>
                    <LogIn size={17} />
                    Sign in
                  </>
                ) : (
                  <>
                    <ChessKnight size={18} />
                    Practice
                  </>
                )}
              </button>
            )}
            <button
              className="icon sound"
              title={sound ? "Mute sounds" : "Enable sounds"}
              aria-label={sound ? "Mute sounds" : "Enable sounds"}
              onClick={() => {
                toggle(!sound);
                localStorage.setItem("sound", !sound ? "on" : "off");
                if (!sound) {
                  enableAudio();
                  soundMove();
                }
              }}
            >
              {icon}
            </button>
            {data && (
              <>
                <button
                  className="icon game-bell"
                  title="Game alerts"
                  aria-label="Game alerts"
                  onClick={() => show("alerts")}
                >
                  <Bell />
                  {alerts.attention && <span className="bell-count">{alerts.count}</span>}
                </button>
                <button className="profile-btn" aria-label="Profile" onClick={() => show("profile")}>
                  <Avatar name={data.me} />
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      {loading ? (
        <div className="loader" aria-label="Loading" />
      ) : !data || !actions ? (
        <main className={"play guest" + (guestPractice ? " guest-practice" : "")}>
          <Practice sound={sound} />
          <Access
            busy={busy}
            error={error}
            clear={() => setError("")}
            login={(code) => {
              if (sound) enableAudio();
              return sync({ action: "login", code });
            }}
          />
        </main>
      ) : tab === "Games" ? (
        <OngoingGames data={data} busy={busy} offset={timeOffset} open={openGame} bot={botGame} />
      ) : tab === "Leaderboard" ? (
        <Leaderboard data={data} />
      ) : tab === "History" ? (
        <main className="archive">
          <GameHistory
            data={data}
            open={async (g) => {
              reviewing(true);
              await sync({ action: "review", id: g.id });
              go("Play");
            }}
          />
        </main>
      ) : game ? (
        <Game
          key={game.id + ":" + (humanGame?.rewinds ?? 0)}
          me={data.me}
          busy={!!humanGame && busy}
          controls={
            humanGame
              ? {
                  move: (step) =>
                    sync({ action: "move", id: humanGame.id, step, ply: turnSerial(humanGame) }),
                  quick: (action) => sendQuick(humanGame.id, action),
                  hint:
                    myTurn && !analyzing && canHint(humanGame) ? () => sendHint(humanGame) : undefined,
                  hintStatus: analyzing ? "thinking" : undefined,
                  requestTakeback: () =>
                    sync({ action: "request-takeback", id: humanGame.id, ply: turnSerial(humanGame) }),
                  replyTakeback: (action, requestId) => sync({ action, id: humanGame.id, requestId }),
                  rematch: () =>
                    sync({
                      action: "challenge",
                      mode: humanGame.mode,
                      hints: humanGame.hints?.limit,
                      opponent: opponent(humanGame, data.me),
                    }),
                  resign: () => sync({ action: "resign", id: humanGame.id }),
                  cancel: () => sync({ action: "cancel", id: humanGame.id }),
                  draw: (action) => sync({ action, id: humanGame.id }),
                }
              : computer
          }
          game={game}
          reportBoard={reportBoard}
          covered={!!modal}
          sound={sound}
          offset={humanGame ? timeOffset : 0}
          review={!!humanGame && review}
          close={() => {
            if (!humanGame) {
              setBotMode(true);
              computer.close();
              return;
            }
            setResult(undefined);
            if (review) navigate("History");
            reviewing(false);
          }}
        />
      ) : (
        <main className="play lobby">
          <Practice sound={sound} />
          <div className="rail">
            {match ? (
              <Invitation key={match.id} {...actions} />
            ) : (
              <NewGame
                {...actions}
                startBot={(...args) => {
                  setParkBot(false);
                  computer.start(...args);
                }}
                resumeBot={botGame && (() => openGame(botGame.id))}
                botMode={botMode}
                setBotMode={setBotMode}
              />
            )}
            <Standings data={data} more={() => navigate("Leaderboard")} />
          </div>
        </main>
      )}
      {data && version && (
        <AppUpdate
          key={data.me}
          version={version}
          blocked={
            (!!match && (match.mode !== "24h" || tab === "Play")) ||
            (!!game && (game.mode !== "24h" || tab === "Play")) ||
            !!modal ||
            needsAlerts ||
            busy ||
            alerts.busy ||
            offline ||
            !!error
          }
        />
      )}
      {showChat && data && alerts.chatGame && !error && !offline && (
        <div role="status" className="toast">
          <strong>{opponent(alerts.chatGame, data.me)}</strong> {alerts.chat?.text}
          <button className="link" onClick={() => openGame(alerts.chatGame?.id)}>
            Open
          </button>
        </div>
      )}
      {data && (error || offline) && (
        <div role="alert" className="toast">
          {error || "Reconnecting…"}
          <button
            className="icon"
            onClick={() => {
              setError("");
              refresh();
            }}
            aria-label="Dismiss"
          >
            <X />
          </button>
        </div>
      )}
      {data && typeof modal === "object" ? (
        <PlayerStats key={modal.name} data={data} {...modal} close={() => show(undefined)} />
      ) : (
        data &&
        (modal || needsAlerts) && (
          <Settings
            required={needsAlerts}
            alerts={alerts}
            viewGame={() => {
              if (alerts.count === 1) openGame(alerts.attention?.id);
              else navigate("Games");
              show(undefined);
            }}
            saveAvatar={(avatar) => sync({ action: "avatar", avatar })}
            saving={busy}
            data={data}
            profile={modal === "profile"}
            close={() => show(undefined)}
            logout={async (sub) => {
              const ok = await sync({ action: "logout", sub });
              if (ok) {
                practice(false);
                setParkBot(false);
                navigate("Play");
                reviewing(false);
              }
              return ok;
            }}
          />
        )
      )}
    </Presence>
  );
}
