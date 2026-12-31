import { useState } from "react";
import { Bot as Robot, Check, Lightbulb, Shuffle, Swords } from "lucide-react";
import type { Color } from "chess.js";
import { bots, difficulty, type Bot, type BotMode } from "../lib/bots";
import { hintLimits, type HintLimit } from "../lib/hints";

export function BotAvatar({ name }: { name: Bot }) {
  const pip = name === "Pip",
    bolt = name === "Bolt";
  const shell = pip ? "#75ddc2" : bolt ? "#ffc364" : "#b8a1ff";
  const shade = pip ? "#278672" : bolt ? "#ca662e" : "#7056bf";
  return (
    <span className={"avatar robot " + name} aria-hidden>
      <svg viewBox="0 0 64 64" fill="none">
        {pip ? (
          <>
            <path d="M32 19V8" stroke={shade} strokeWidth="4" />
            <circle cx="32" cy="8" r="5" fill={shell} />
          </>
        ) : bolt ? (
          <path d="M19 19 12 5l17 11h6L52 5l-7 14" fill={shell} />
        ) : (
          <path d="m31 2 4 7 7 3-7 3-4 7-3-7-7-3 7-3z" fill="#f2e8ff" />
        )}
        <rect x="3" y="27" width="58" height="17" rx="6" fill={shade} />
        <rect x="8" y="16" width="48" height="40" rx={bolt ? 10 : 17} fill={shade} />
        <rect x="8" y="14" width="48" height="39" rx={bolt ? 10 : 17} fill={shell} />
        <rect x="13" y="22" width="38" height="23" rx={bolt ? 6 : 11} fill="#242439" />
        {pip ? (
          <path
            d="M20 34q3-7 7 0m10 0q4-7 7 0m-15 3q3 4 6 0"
            stroke={shell}
            strokeWidth="2.7"
            strokeLinecap="round"
          />
        ) : bolt ? (
          <path d="m18 29 11 3-3 5h-5Zm28 0-11 3 3 5h5Z" fill={shell} />
        ) : (
          <>
            <circle cx="24" cy="33" r="5" fill={shell} />
            <circle cx="40" cy="33" r="5" fill={shell} />
            <path d="M22 33h4m12 0h4" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          </>
        )}
        <path d="M28 49h8" stroke={shade} strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export type StartBot = (bot: Bot, color: Color, mode: BotMode, hints: HintLimit) => void;
const colors = ["White", "Random", "Black"] as const;
export function BotPicker({ start, previewHints }: { start: StartBot; previewHints: boolean }) {
  const [bot, choose] = useState<Bot>("Pip");
  const [color, side] = useState<(typeof colors)[number]>("White");
  const [mode, time] = useState<BotMode>("Untimed");
  const [hints, setHints] = useState<HintLimit>(0);
  return (
    <div className="bot-picker">
      <h3>Opponent</h3>
      <div className="choices robots">
        {bots.map((name) => (
          <button key={name} aria-pressed={bot === name} onClick={() => choose(name)}>
            <BotAvatar name={name} />
            {name}
            <small>{difficulty[name]}</small>
            {bot === name && <Check className="tick" size={16} />}
          </button>
        ))}
      </div>
      <h3>Play as</h3>
      <div className="choices side-picker">
        {colors.map((c) => (
          <button key={c} aria-pressed={c === color} onClick={() => side(c)}>
            {c === "Random" ? <Shuffle size={15} /> : <i className={c === "White" ? "w" : "b"} />} {c}
          </button>
        ))}
      </div>
      <h3>Time control</h3>
      <div className="choices bot-times">
        {(["Untimed", "3+2", "5+3"] as const).map((m) => (
          <button key={m} aria-pressed={m === mode} onClick={() => time(m)}>
            {m.replace("+", " + ")}
          </button>
        ))}
      </div>
      {previewHints && (
        <>
          <h3 className="hint-heading">
            <Lightbulb size={16} /> Hints per player
          </h3>
          <div className="choices hint-picker" role="group" aria-label="Hints per player">
            {hintLimits.map((n) => (
              <button key={n} aria-pressed={hints === n} onClick={() => setHints(n)}>
                {n || "Off"}
              </button>
            ))}
          </div>
          {hints > 0 && (
            <p className="hint-note">
              Tap the bulb for up to three unranked moves from{" "}
              <a href="/stockfish/NOTICE.txt" target="_blank" rel="noreferrer">
                Stockfish
              </a>
              . Both sides see the arrows. {bot} uses a hint after you do.
            </p>
          )}
        </>
      )}
      <button
        className="primary"
        onClick={() => {
          const white = color === "Random" ? Math.random() < 0.5 : color === "White";
          start(bot, white ? "w" : "b", mode, hints);
        }}
      >
        <Swords size={22} />
        Play {bot}
      </button>
      <small className="bot-note">
        <Robot size={16} /> Practice games don’t affect standings
      </small>
    </div>
  );
}
