import { createContext, useContext } from "react";
import type { ClubData, Player, PlayerSession } from "../lib/chess";

export const Presence = createContext<{
  surnames?: ClubData["surnames"];
  online?: readonly PlayerSession[];
  playingElsewhere?: Player[];
}>({});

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
  if (playingElsewhere?.includes(name)) return "In game";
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
  const status = usePlayerStatus(name, boardCreated);
  const label = status && name + " · " + status;
  return (
    <span
      className={"avatar " + name}
      data-presence={status}
      title={label}
      role={status ? "img" : undefined}
      aria-label={label}
      aria-hidden={!status}
    >
      <svg viewBox="0 0 64 64" fill="none" aria-hidden>
        {name === "David" ? (
          <>
            <path d="M9 9 25 19H39L55 9 53 30 59 40 32 57 5 40 11 30Z" fill="#f99943" />
            <path d="M14 17 22 22 14 28ZM50 17 42 22 50 28Z" fill="#68372c" />
            <path d="M5 40Q19 31 32 51 45 31 59 40L32 58Z" fill="#fff2cc" />
            <path d="m17 32 9 2-2 4-5-1ZM47 32l-9 2 2 4 5-1ZM26 49h12l-6 7Z" fill="#362720" />
          </>
        ) : name === "Carlos" ? (
          <>
            <circle cx="15" cy="19" r="10" fill="#754130" />
            <circle cx="49" cy="19" r="10" fill="#754130" />
            <path d="M8 39C8 7 56 7 56 39S8 66 8 39Z" fill="#ac6945" />
            <ellipse cx="32" cy="45" rx="15" ry="12" fill="#f2c596" />
            <path d="M25 40q7-4 14 0-2 8-7 7-5 1-7-7Z" fill="#312724" />
            <path d="M32 44v5m-5 2 5-2 5 2" stroke="#312724" strokeWidth="2" />
            <circle cx="21" cy="32" r="3" fill="#312724" />
            <circle cx="43" cy="32" r="3" fill="#312724" />
          </>
        ) : name === "Brian" ? (
          <>
            <path d="M9 29Q3 16 9 8Q19 7 26 19H38Q45 7 55 8Q61 16 55 29Z" fill="#49596b" />
            <path d="M13 24Q9 17 12 12L22 19ZM51 24Q55 17 52 12L42 19Z" fill="#f4bdad" />
            <path d="M3 40Q10 13 32 13T61 40Q51 55 32 57Q13 55 3 40Z" fill="#899cac" />
            <path d="M4 40Q15 20 32 31Q49 20 60 40Q49 55 32 57Q15 55 4 40Z" fill="#f9f4e8" />
            <path
              d="M5 39Q14 25 29 34L23 45Q13 48 5 39ZM59 39Q50 25 35 34L41 45Q51 48 59 39Z"
              fill="#344055"
            />
            {[20, 44].map((x) => (
              <g key={x}>
                <circle cx={x} cy="37" r="4" fill="#16202c" />
                <circle cx={x - 1} cy="36" r="1.4" fill="white" />
              </g>
            ))}
            <path d="M26 44Q32 41 38 44Q37 50 32 50Q27 50 26 44Z" fill="#202839" />
          </>
        ) : name === "Keagan" ? (
          <>
            <path
              d="M7 31 7 9Q8 6 11 8L25 17H39L53 8Q56 6 57 9L57 31Q62 55 32 57Q2 55 7 31Z"
              fill="#f9b04c"
            />
            <path d="M11 13 20 19 11 24ZM53 13 44 19 53 24Z" fill="#bc6843" />
            <path
              d="M25 17H30L28 26ZM34 17H39L36 26ZM7 31 17 35 6 37ZM57 31 47 35 58 37ZM7 40 17 42 9 46ZM57 40 47 42 55 46Z"
              fill="#87442b"
            />
            <path d="M15 47Q17 36 32 40Q47 36 49 47Q46 56 32 57Q18 56 15 47Z" fill="#fff2cf" />
            <path d="M20 31v4m24-4v4" stroke="#3b2520" strokeWidth="5" strokeLinecap="round" />
            <path d="M27 40H37L32 45Z" fill="#633224" />
            <path
              d="M32 44V47M25 47Q28 51 32 47Q36 51 39 47"
              stroke="#633224"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            <path d="M7 11 22 17H42L57 11 53 27Q61 55 32 59 3 55 11 27Z" fill="#515681" />
            <path d="M32 29C6 9 3 47 32 54 61 47 58 9 32 29Z" fill="#f9f6e3" />
            {[21, 43].map((x) => (
              <g key={x}>
                <circle cx={x} cy="34" r="7" fill="#eaa842" />
                <circle cx={x} cy="34" r="4" fill="#24233b" />
              </g>
            ))}
            <path d="m32 37 5 5-5 7-5-7Z" fill="#e4a633" />
          </>
        )}
      </svg>
    </span>
  );
}
