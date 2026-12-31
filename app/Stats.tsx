import { useState } from "react";
import { Bot as Robot, ChevronRight, Lightbulb } from "lucide-react";
import { players, type ClubData, type Player } from "../lib/chess";
import { bots, difficulty, isBot, type Bot } from "../lib/bots";
import { Avatar, PlayerName, StatsLink, usePlayerStatus } from "./Art";
import { BotAvatar } from "./Bots";
import { Modal } from "./Notifications";

function totals(games: { winner: string | null }[], player: Player) {
  const wins = games.filter((g) => g.winner === player).length;
  const draws = games.filter((g) => g.winner === null).length;
  return [wins, draws, games.length - wins - draws];
}

export function HintTotal({ count }: { count: number }) {
  const label = count + (count === 1 ? " hint used" : " hints used");
  return (
    <span className="hint-total" title={label} aria-label={label} data-empty={!count || undefined}>
      <Lightbulb size={15} aria-hidden />
      {count}
    </span>
  );
}

export function BotStats({ data }: { data: ClubData }) {
  const results = data.botResults ?? [];
  return (
    <section className="card inset bot-stats">
      <div className="title">
        <Robot />
        <h2>Against bots</h2>
      </div>
      <p>Wins, draws and losses by difficulty. Hint totals include all three bots.</p>
      <div className="bot-scores">
        <span>Player</span>
        {bots.map((bot) => (
          <span key={bot}>
            <BotAvatar name={bot} />
            {difficulty[bot]}
          </span>
        ))}
        <span title="Hints used">Hints</span>
      </div>
      {players.map((name) => (
        <StatsLink key={name} name={name} className="bot-scores" botsOnly>
          <span className="identity">
            <Avatar name={name} />
            {name}
          </span>
          {bots.map((bot) => {
            const games = results.filter((g) => g.bot === bot && g.me === name);
            return <span key={bot}>{games.length ? totals(games, name).join("–") : "—"}</span>;
          })}
          <HintTotal
            count={results.reduce(
              (sum, g) => sum + (g.me === name ? (g.hintsUsed?.[g.white ? "w" : "b"] ?? 0) : 0),
              0,
            )}
          />
        </StatsLink>
      ))}
    </section>
  );
}

export function PlayerStats({
  data,
  name,
  botsOnly,
  close,
}: {
  data: ClubData;
  name: Player;
  botsOnly: boolean;
  close: () => void;
}) {
  const [filter, choose] = useState(botsOnly ? "Bots" : "All");
  const status = usePlayerStatus(name);
  const friends = data.history
    .filter((g) => g.w === name || g.b === name)
    .map((g) => ({
      ...g,
      rival: g.w === name ? g.b : g.w,
      white: g.w === name,
      ended: g.ended!,
    }));
  const practice = (data.botResults ?? [])
    .filter((g) => g.me === name)
    .map((g) => ({ ...g, rival: g.bot }));
  const games = [...friends, ...practice]
    .filter((g) => filter === "All" || (filter === "Bots" ? isBot(g.rival) : !isBot(g.rival)))
    .sort((a, b) => b.ended - a.ended);
  const scores = totals(games, name);
  const hintsUsed = games.reduce((sum, g) => sum + (g.hintsUsed?.[g.white ? "w" : "b"] ?? 0), 0);
  return (
    <Modal title={name + " stats"} close={close}>
      <div className="stats-player">
        <Avatar name={name} />
        <div>
          <h2>
            <PlayerName name={name} />
          </h2>
          <small>{status || "Player stats"}</small>
        </div>
      </div>
      <div className="opponent-tabs stats-tabs" role="group" aria-label="Filter results">
        {["All", "Friends", "Bots"].map((tab) => (
          <button key={tab} aria-pressed={filter === tab} onClick={() => choose(tab)}>
            {tab}
          </button>
        ))}
      </div>
      <div className="stats-totals">
        {["Wins", "Draws", "Losses"].map((label, i) => (
          <span key={label}>
            <strong>{scores[i]}</strong>
            {label}
          </span>
        ))}
        <span>
          <strong>{hintsUsed}</strong>Hints used
        </span>
      </div>
      <h3 className="results-heading">
        Results <span>{games.length}</span>
      </h3>
      {!games.length ? (
        <p className="empty">No finished games yet.</p>
      ) : (
        <div className="player-results" tabIndex={0} aria-label="Game results">
          {games.map((g) => {
            const result = !g.winner ? "Draw" : g.winner === name ? "Win" : "Loss";
            const score = result === "Draw" ? "½–½" : result === "Win" ? "1–0" : "0–1";
            const date = new Date(g.ended);
            return (
              <div className="player-result" key={g.id}>
                <div className="result-header">
                  <Rival name={g.rival} />
                  <strong data-result={result}>
                    {result} · {score}
                  </strong>
                </div>
                <small>
                  {g.reason} · {g.white ? "White" : "Black"} · {g.mode} · {Math.ceil(g.plies / 2)}{" "}
                  {g.plies > 0 && g.plies <= 2 ? "move" : "moves"}
                </small>
                {g.hintsUsed && (
                  <div className="result-hints">
                    <Lightbulb size={14} aria-hidden /> Hints used · {name}{" "}
                    {g.hintsUsed[g.white ? "w" : "b"]} · {g.rival} {g.hintsUsed[g.white ? "b" : "w"]}
                  </div>
                )}
                <time dateTime={date.toISOString()}>
                  {date.toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </time>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

function Rival({ name }: { name: Player | Bot }) {
  return isBot(name) ? (
    <span className="identity">
      <BotAvatar name={name} />
      {name} · {difficulty[name]}
    </span>
  ) : (
    <StatsLink name={name} className="identity">
      <Avatar name={name} />
      {name}
      <ChevronRight size={14} />
    </StatsLink>
  );
}
