import { createContext, useContext, type ReactNode } from "react";
import type { ClubData, Player, PlayerSession } from "../lib/chess";

import { AvatarIcon } from "./AvatarIcon";
import { avatarColors, avatarFor } from "../lib/avatars";
import { isBot } from "../lib/bots";

export const Presence = createContext<{
  stats?: (name: Player, botsOnly: boolean) => void;
  avatars?: ClubData["avatars"];
  surnames?: ClubData["surnames"];
  online?: readonly PlayerSession[];
  playingElsewhere?: Player[];
}>({});

export function StatsLink({
  name,
  children,
  className,
  botsOnly = false,
}: {
  name: Player;
  children: ReactNode;
  className?: string;
  botsOnly?: boolean;
}) {
  const { stats } = useContext(Presence);
  const label = "View " + name + (botsOnly ? " bot stats" : " stats");
  return (
    <button
      aria-label={label}
      title={label}
      className={"stats-link " + (className ?? "")}
      onClick={() => stats?.(name, botsOnly)}
    >
      {children}
    </button>
  );
}

export function PlayerName({ name }: { name: Player }) {
  const surname = useContext(Presence).surnames?.[name];
  return (
    <span className="player-name">
      {name}
      {surname && <span className="surname"> {surname}</span>}
    </span>
  );
}

export function usePlayerStatus(name: Player | undefined, boardCreated?: number) {
  const { online, playingElsewhere } = useContext(Presence);
  if (!name) return;
  const bot = online?.find(
    (s) => s.player === name && typeof s.board === "string" && isBot(s.board),
  )?.board;
  if (boardCreated === undefined && bot) return "Playing " + bot;
  if (boardCreated === undefined && playingElsewhere?.includes(name)) return "In game";
  if (!online) return;
  const tabs = online.filter((s) => s.player === name);
  if (!tabs.length) return "Offline";
  if (boardCreated !== undefined) {
    if (tabs.some((s) => s.board === boardCreated)) return "At board";
    if (tabs.every((s) => s.board !== undefined)) return "Away";
  }
  return "Online";
}

export function Forest() {
  return (
    <svg className="forest" viewBox="0 0 420 160" aria-hidden preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#24362e" />
          <stop offset=".62" stopColor="#728d55" />
          <stop offset="1" stopColor="#c5cc72" />
        </linearGradient>
        <linearGradient id="moon" x2="0" y2="1">
          <stop stopColor="#fff5c1" />
          <stop offset="1" stopColor="#f8d784" />
        </linearGradient>
        <path
          id="fir"
          d="M0 0 -6 17 -3 16 -10 29 -5 28 -14 42 -7 40 -17 55 -9 53 -20 71 -2 68 -2 82 2 82 2 68 20 71 9 53 17 55 7 40 14 42 5 28 10 29 3 16 6 17Z"
        />
        <path id="star" d="M0-4 1-1 4 0 1 1 0 4-1 1-4 0-1-1Z" />
      </defs>
      <path fill="url(#sky)" d="M0 0h420v160H0z" />
      <circle cx="210" cy="84" r="59" fill="#fff098" opacity=".09" />
      <circle cx="210" cy="84" r="49" fill="url(#moon)" />
      <g fill="#fff8c9">
        {[
          [63, 44],
          [129, 59],
          [300, 29],
          [341, 60],
          [173, 21],
          [274, 72],
        ].map(([x, y]) => (
          <use key={x} href="#star" x={x} y={y} />
        ))}
        {Array.from({ length: 42 }, (_, i) => (
          <circle
            key={i}
            cx={(i * 167) % 420}
            cy={9 + ((i * i * 111) % 66)}
            r={i % 3 === 0 ? 1 : 0.55}
            opacity=".8"
          />
        ))}
      </g>
      <path
        fill="#adae68"
        opacity=".5"
        d="M0 96h64l20-5h93l-19 5h-57l-14 5H0ZM221 87h80l14-5h83l-20 6h-42l-25 4h-74Z"
      />
      <path
        fill="#526f4a"
        d="M0 108 65 64 98 87 112 80 158 110 195 126 246 114 273 90 293 101 357 58 420 85V160H0Z"
      />
      <path
        fill="#36553d"
        d="M0 77 39 84 103 113 131 105 215 151 289 119 315 105 373 95 420 69V160H0Z"
      />
      {Array.from({ length: 48 }, (_, i) => {
        const x = i < 24 ? i * 7 : 420 - (i - 24) * 7;
        const h = 24 + ((i * 79) % 25);
        return (
          <use
            key={i}
            href="#fir"
            transform={`translate(${x} ${119 + Math.min(x, 420 - x) * 0.28 - h}) scale(${h / 66})`}
            fill="#284333"
          />
        );
      })}
      <path fill="#1d3028" d="M0 105q95 7 160 45l100 2q80-38 160-48v56H0Z" />
      {[
        [0, 20, 1.58],
        [24, 46, 1.3],
        [51, 77, 1],
        [83, 88, 0.84],
        [105, 110, 0.6],
        [126, 120, 0.5],
        [413, 40, 1.5],
        [379, 55, 1.17],
        [346, 102, 0.77],
        [323, 96, 0.93],
        [291, 122, 0.57],
      ].map(([x, y, s]) => (
        <use key={x} href="#fir" transform={`translate(${x} ${y}) scale(${s})`} fill="#182921" />
      ))}
      <g transform="translate(162 37) scale(1.2)" fill="#202920">
        <path d="M20 7 32 12C58 8 73 31 66 62H22C24 45 46 45 44 27 41 39 33 36 26 39L19 46Q16 48 13 45L7 39Q5 37 8 33L20 17Z" />
        <path
          d="M25 21l-5 6q7 0 8-6ZM39 15Q63 24 57 60h7Q70 23 39 15ZM24 58Q26 51 37 45q-7 7-8 13Z"
          fill="#778749"
        />
        <path d="m21 63-5 9h56l-5-9Z" />
        <path d="M20 62h49" stroke="#9a9e60" strokeWidth="1.3" />
      </g>
      <path
        d="M0 138 71 146 133 140 156 134 168 127 191 124H252L277 137 326 144 420 137V160H0Z"
        fill="var(--panel)"
      />
      <path d="M152 137 170 127 219 126 185 130 168 139 177 131Z" fill="#4b583c" />
    </svg>
  );
}

export function Avatar({ name, boardCreated }: { name: Player; boardCreated?: number }) {
  const id = avatarFor(name, useContext(Presence).avatars);
  const status = usePlayerStatus(name, boardCreated);
  const label = status && name + " · " + status;
  return (
    <span
      className={"avatar " + name}
      data-avatar={id}
      style={{ backgroundColor: avatarColors[id] }}
      data-presence={status}
      title={label}
      role={status ? "img" : undefined}
      aria-label={label}
      aria-hidden={!status}
    >
      <AvatarIcon id={id} />
    </span>
  );
}
