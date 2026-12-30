import { useState } from "react";
import {
  Bot as Robot,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  History,
  Hourglass,
  Share2,
  Swords,
  Trophy,
  UsersRound,
  Zap,
} from "lucide-react";
import {
  modes,
  players,
  ranking,
  opponent,
  type Command,
  type ClubData,
  type Player,
  type Mode,
  type Summary,
} from "../lib/chess";
import { Avatar, PlayerName, usePlayerStatus } from "./Art";
import { BotPicker, type StartBot } from "./Bots";

export type Actions = { data: ClubData; busy: boolean; send: (cmd: Command) => Promise<unknown> };

function OpponentName({ name }: { name: Player }) {
  const status = usePlayerStatus(name);
  return (
    <span className="opponent-name">
      <PlayerName name={name} />
      <small id={"status-" + name} data-status={status} hidden={!status}>
        {status}
      </small>
    </span>
  );
}

export function NewGame({
  data,
  busy,
  send,
  startBot,
  botMode,
  setBotMode,
}: Actions & {
  startBot: StartBot;
  botMode: boolean;
  setBotMode: (value: boolean) => void;
}) {
  const others = players.filter((p) => p !== data.me);
  const [rival, choose] = useState<Player>(others[0]);
  const inGame = usePlayerStatus(rival) === "In game";
  const [mode, time] = useState<Mode>("3+2");
  return (
    <section className="card inset new-game">
      <div className="title">
        <Swords />
        <h1>New game</h1>
      </div>
      <div className="opponent-tabs" role="group" aria-label="Play against">
        <button aria-pressed={!botMode} onClick={() => setBotMode(false)}>
          <UsersRound size={17} />
          Friends
        </button>
        <button aria-pressed={botMode} onClick={() => setBotMode(true)}>
          <Robot size={18} />
          Bots
        </button>
      </div>
      {botMode ? (
        <BotPicker start={startBot} />
      ) : (
        <>
          <h3>Opponent</h3>
          <div className="choices friends">
            {others.map((p) => (
              <button
                key={p}
                aria-label={p}
                aria-describedby={"status-" + p}
                aria-pressed={p === rival}
                onClick={() => choose(p)}
              >
                <Avatar name={p} />
                <OpponentName name={p} />
                {p === rival && <Check className="tick" size={17} />}
              </button>
            ))}
          </div>
          <h3>Time control</h3>
          <div className="choices clocks">
            {(Object.keys(modes) as Mode[]).map((m) => (
              <button key={m} aria-pressed={mode === m} onClick={() => time(m)}>
                <span>
                  {m === "3+2" ? <Zap size={21} fill="currentColor" /> : <Clock3 size={21} />}
                  {m.replace("+", " + ")}
                </span>
                <small>
                  {modes[m][0]} min + {modes[m][1]} sec
                </small>
              </button>
            ))}
          </div>
          <button
            disabled={busy || inGame}
            className="primary"
            onClick={() => send({ action: "challenge", opponent: rival, mode })}
          >
            <Swords size={22} />
            Challenge {rival}
          </button>
        </>
      )}
    </section>
  );
}

export function Invitation({ data, busy, send }: Actions) {
  const g = data.match!,
    them = opponent(g, data.me);
  const sent = g.creator === data.me,
    ready = g.status === "ready";
  const [copied, setCopied] = useState(false),
    [manual, setManual] = useState(false);
  const link = location.origin + "/?match=" + g.id;
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setManual(true);
    }
  }
  async function share() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "Knight Club",
          text: data.me + " challenged you to " + g.mode + " chess.",
          url: link,
        });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    await copy();
  }
  return (
    <section className="card inset invite">
      <div className="duel">
        <Avatar name={data.me} />
        <Swords />
        <Avatar name={them} />
      </div>
      <span className="format">
        <Zap size={16} fill="currentColor" /> {g.mode.replace("+", " + ")} Blitz
      </span>
      <h1>
        {ready || sent ? (
          <>
            Waiting for <PlayerName name={them} />
          </>
        ) : (
          <>
            <PlayerName name={them} /> challenged you
          </>
        )}
      </h1>
      <p>
        {ready
          ? "The board opens when the challenger returns. Clocks start on White’s first move."
          : sent
            ? "Practice while you wait. Clocks start on White’s first move."
            : "Accept to join the board. Clocks start on White’s first move."}
      </p>
      {!ready &&
        (sent ? (
          <div className="share-row">
            <button className="primary" onClick={share}>
              <Share2 size={20} />
              {copied ? "Link copied" : "Share link"}
            </button>
            <button className="secondary" onClick={copy} title="Copy link" aria-label="Copy link">
              {copied ? <Check /> : <Copy size={20} />}
            </button>
          </div>
        ) : (
          <button
            className="primary"
            disabled={busy}
            onClick={() => send({ action: "accept", id: g.id })}
          >
            <Swords />
            Accept challenge
          </button>
        ))}
      {manual && (
        <input readOnly value={link} aria-label="Challenge link" onFocus={(e) => e.target.select()} />
      )}
      {ready && (
        <span className="pending">
          <Hourglass size={18} />
          Game accepted
        </span>
      )}
      <button className="plain" disabled={busy} onClick={() => send({ action: "cancel", id: g.id })}>
        {sent || ready ? "Cancel challenge" : "Decline"}
      </button>
    </section>
  );
}

export function Leaderboard({ data }: { data: ClubData }) {
  const [mode, setMode] = useState("all");
  const [fastest, setFastest] = useState(false);
  const games = mode === "all" ? data.history : data.history.filter((g) => g.mode === mode);
  return (
    <main className="stats">
      <div className="filters">
        <select
          aria-label="Leaderboard time control"
          onChange={(e) => setMode(e.target.value)}
          value={mode}
        >
          <option value="all">All games</option>
          <option value="3+2">3 + 2</option>
          <option value="5+3">5 + 3</option>
        </select>
        <select
          aria-label="Rank players by"
          onChange={(e) => setFastest(e.target.value === "time")}
          value={fastest ? "time" : "wins"}
        >
          <option value="wins">Most wins</option>
          <option value="time">Fastest win</option>
        </select>
      </div>
      <Standings data={{ ...data, history: games }} fastest={fastest} />
      <Rivalries history={games} />
    </main>
  );
}

export function Standings({
  data,
  more,
  fastest,
}: {
  data: ClubData;
  more?: () => void;
  fastest?: boolean;
}) {
  const rows = ranking(data.history).map((row) => {
    const wins = data.history.filter((g) => g.winner === row.name);
    const best = wins.reduce<Summary | undefined>(
      (best, g) => (!best || duration(g) < duration(best) ? g : best),
      undefined,
    );
    return { ...row, best };
  });
  if (fastest)
    rows.sort(
      (a, b) => (a.best ? duration(a.best) : Infinity) - (b.best ? duration(b.best) : Infinity),
    );
  return (
    <section className={"card inset standings" + (more ? " mini" : "")}>
      <div className="title gold">
        <Trophy />
        <h2>Leaderboard</h2>
        {more && (
          <button className="link" onClick={more}>
            View all
            <ChevronRight size={16} />
          </button>
        )}
      </div>
      <div className={fastest ? "table ranked-time" : "table"}>
        <div className="table-row labels">
          <span>#</span>
          <span>Player</span>
          {fastest ? (
            <span>Fastest win</span>
          ) : (
            <>
              <span title="Wins">W</span>
              <span title="Draws">D</span>
              <span title="Losses">L</span>
            </>
          )}
        </div>
        {rows.map(({ name, wins, draws, losses, best }, i) => (
          <div key={name} className="table-row">
            <span>{i + 1}</span>
            <span className="identity">
              <Avatar name={name} />
              <PlayerName name={name} />
              {name === data.me && <small>You</small>}
            </span>
            {fastest ? (
              <strong>{best ? elapsed(best) : "—"}</strong>
            ) : (
              <>
                <strong>{wins}</strong>
                <span>{draws}</span>
                <span>{losses}</span>
              </>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export function Rivalries({ history }: { history: Summary[] }) {
  return (
    <section className="card inset rivalries">
      <div className="title">
        <Swords />
        <h2>Head-to-head</h2>
      </div>
      {players.flatMap((p, i) =>
        players.slice(i + 1).map((q) => {
          const games = history.filter((g) => (p === g.w && q === g.b) || (q === g.w && p === g.b));
          const count = (player: Player | null) => games.filter((g) => g.winner === player).length;
          return (
            <div className="pair" key={p + q}>
              <span className="identity">
                <Avatar name={p} />
                <PlayerName name={p} />
              </span>
              <div>
                <b>
                  {count(p)} – {count(q)}
                </b>
                <small>
                  {count(null)} {count(null) === 1 ? "draw" : "draws"}
                </small>
              </div>
              <span className="identity">
                <PlayerName name={q} />
                <Avatar name={q} />
              </span>
            </div>
          );
        }),
      )}
    </section>
  );
}

function duration(g: Summary) {
  return g.ended! - g.started;
}
function elapsed(g: Summary) {
  const secs = Math.floor(duration(g) / 1000);
  return Math.floor(secs / 60) + ":" + String(secs % 60).padStart(2, "0");
}
export function GameHistory({ data, open }: { data: ClubData; open: (g: Summary) => void }) {
  const [sort, change] = useState("latest");
  const [mode, filter] = useState("all");
  const games = data.history.filter((g) => mode === "all" || g.mode === mode);
  if (sort === "fastest") games.sort((a, b) => duration(a) - duration(b));
  if (sort === "oldest") games.reverse();
  return (
    <section className="card inset history">
      <div className="title">
        <History />
        <h2>Match history</h2>
      </div>
      <div className="filters">
        <select aria-label="Time control" onChange={(e) => filter(e.target.value)} value={mode}>
          <option value="all">All games</option>
          <option value="3+2">3 + 2</option>
          <option value="5+3">5 + 3</option>
        </select>
        <select aria-label="Sort matches" onChange={(e) => change(e.target.value)} value={sort}>
          <option value="latest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="fastest">Fastest first</option>
        </select>
      </div>
      {games.length === 0 && <p className="empty">No finished games yet.</p>}
      {games.map((g) => (
        <button className="record" key={g.id} onClick={() => open(g)}>
          <span>
            <strong>
              <PlayerName name={g.w} /> <em>vs</em> <PlayerName name={g.b} />
            </strong>
            <small>
              {new Date(g.ended!).toLocaleString(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })}
            </small>
          </span>
          <span>
            {g.mode}
            <small>{elapsed(g)}</small>
          </span>
          <span>
            <b>{g.winner ? g.winner + " won" : "Draw"}</b>
            <small>{g.reason}</small>
          </span>
          <ChevronRight size={18} />
        </button>
      ))}
    </section>
  );
}
