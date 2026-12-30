import type { ReactNode } from "react";
import type { AvatarId } from "../lib/avatars";

export function AvatarIcon({ id }: { id: AvatarId }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {art[id]}
    </svg>
  );
}

const art: Record<AvatarId, ReactNode> = {
  Fox: (
    <>
      <path d="M9 9 25 19H39L55 9 53 30 59 40 32 57 5 40 11 30Z" fill="#f99943" />
      <path d="M14 17 22 22 14 28ZM50 17 42 22 50 28Z" fill="#68372c" />
      <path d="M5 40Q19 31 32 51 45 31 59 40L32 58Z" fill="#fff2cc" />
      <path d="m17 32 9 2-2 4-5-1ZM47 32l-9 2 2 4 5-1ZM26 49h12l-6 7Z" fill="#362720" />
    </>
  ),
  Bear: (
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
  ),
  Raccoon: (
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
  ),
  Tiger: (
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
  ),
  Owl: (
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
  ),
  Knight: (
    <>
      <path fill="#31476d" d="M23 11Q56 5 54 44L47 50H27L38 24Z" />
      <path fill="#f7f6e5" d="M22 6L32 14Q50 18 44 47H19Q19 39 29 33L32 26L20 31L15 37L6 31L20 15Z" />
      <path fill="#cedded" d="M38 20Q42 35 32 40L28 47H44Q48 30 38 20" />
      <path fill="#31476d" d="M21 21L27 19L23 24ZM10 30L13 29V32Z" />
      <path fill="#fffcec" d="M19 45H45L51 56H13Z" />
      <path stroke="#31476d" strokeWidth="3" d="M18 46H46M12 57H52" />
    </>
  ),
  Crown: (
    <>
      <path fill="#ffb634" d="M7 19L21 31L32 12L43 31L57 19L51 47H13Z" />
      <path fill="#ffdc58" d="M7 19L21 31L32 12L43 31L57 19L51 39H13Z" />
      <path fill="#fff1a1" d="M21 31L32 12V39H18Z" />
      <path fill="#ed6651" d="M32 24L38 32L32 40L26 32Z" />
      <path fill="#ffc540" d="M13 43H51V50Q32 55 13 50Z" />
      <path stroke="#ae5c3c" strokeWidth="3" d="M14 43H50" />
      {[7, 32, 57].map((x) => (
        <circle key={x} cx={x} cy={x === 32 ? 12 : 19} r="4" fill="#fff3a0" />
      ))}
    </>
  ),
  Rook: (
    <>
      <path stroke="#39425b" strokeWidth="3" d="M32 23V6" />
      <path fill="#f85549" d="M33 5L53 11L33 17Z" />
      <path d="M12 20H20V26H28V20H36V26H44V20H52V30L46 35L49 51H15L18 35L12 30Z" fill="#fff8de" />
      <path fill="#aac6ca" d="M12 30H52L46 35L49 51H39V35H18Z" />
      <path fill="#374765" d="M27 49V43A5 5 0 0 1 37 43V49ZM14 49H50L54 56H10Z" />
    </>
  ),
  Pawn: (
    <>
      <path d="M26 27H38Q38 40 49 46H15Q26 40 26 27Z" fill="#44405b" />
      <circle cx="32" cy="19" r="13" fill="#353149" />
      <path fill="#6c6684" d="M21 20Q20 9 33 8Q26 12 26 20Z" />
      <path stroke="#fff5db" strokeWidth="3.5" d="M28 19V21M37 19V21" />
      <path stroke="#ffdc69" strokeWidth="5" d="M22 31H42" />
      <path d="M15 45H49L54 56H10Z" fill="#353149" />
      <path stroke="#fff8d0" strokeWidth="3" d="M51 6V14M47 10H55" />
    </>
  ),
  Clock: (
    <>
      <path stroke="#653637" strokeWidth="5" d="M13 53L10 57M51 53L54 57M32 12V7M26 7H38" />
      <circle cx="32" cy="33" r="24" fill="#d54642" />
      <circle cx="32" cy="32" r="19" fill="#fff6d7" />
      <path stroke="#e7aa79" strokeWidth="3" d="M32 16V18M16 32H18M46 32H48M32 46V48" />
      <path stroke="#572f38" strokeWidth="4" d="M23 26L32 33L40 22" />
      <circle cx="32" cy="33" r="3" fill="#e45240" />
    </>
  ),
  Robot: (
    <>
      <path stroke="#344262" strokeWidth="4" d="M32 20V9" />
      <circle cx="32" cy="9" r="5" fill="#ff6247" />
      <rect x="3" y="26" width="58" height="18" rx="5" fill="#e55842" />
      <rect x="9" y="16" width="46" height="39" rx="13" fill="#fff1ca" />
      <rect x="13" y="22" width="38" height="22" rx="9" fill="#253850" />
      <path stroke="#73f1e0" strokeWidth="6" d="M23 31V35M41 31V35" />
      <path stroke="#cf8d63" strokeWidth="3" d="M28 49H36" />
    </>
  ),
  Astronaut: (
    <>
      <path fill="#e3e9f6" d="M9 64Q9 43 32 43T55 64Z" />
      <path fill="#ffae48" d="M3 24H61V39H3Z" />
      <circle cx="32" cy="30" r="25" fill="#fffbef" />
      <rect x="11" y="17" width="42" height="30" rx="14" fill="#182943" />
      <path fill="#3774a3" d="M14 33Q13 16 40 20Z" />
      <path fill="#ffe677" d="M41 20L43 27L49 29L43 31L41 38L39 31L33 29L39 27Z" />
      <path stroke="#bcd9ec" strokeWidth="3" d="M23 55Q32 59 41 55" />
    </>
  ),
  Rocket: (
    <>
      <path fill="#ffe080" d="M12 37L27 52L6 59Z" />
      <path fill="#fc774b" d="M11 39L23 53L6 59Z" />
      <path fill="#ff694e" d="M34 21Q12 21 5 38L20 36L29 45L27 60Q46 53 43 29Z" />
      <path fill="#fff7df" d="M15 34Q32 5 57 7Q59 32 30 49Z" />
      <path fill="#f05947" d="M38 11Q46 7 57 7Q57 18 53 26Z" />
      <circle cx="35" cy="29" r="7" fill="#364469" />
      <circle cx="35" cy="29" r="4.5" fill="#66d5ef" />
      <path stroke="#fff4c2" strokeWidth="3" d="M14 9V17M10 13H18M53 47V51M51 49H55" />
    </>
  ),
  Alien: (
    <>
      <path fill="#a5e670" d="M8 25C8-1 56-1 56 25Q56 46 32 58Q8 46 8 25Z" />
      <path fill="#c5f595" d="M12 21Q16 5 38 10Q21 14 19 24Z" />
      <path fill="#262448" d="M12 25Q29 25 29 42Q13 42 12 25ZM52 25Q35 25 35 42Q51 42 52 25Z" />
      <path stroke="white" strokeWidth="3" d="M18 30L21 31M46 30L43 31" />
      <path stroke="#365b42" strokeWidth="2.5" d="M28 47Q32 50 36 47" />
    </>
  ),
  Saturn: (
    <>
      <circle cx="32" cy="32" r="20" fill="#f2ac58" />
      <path fill="#ffdb81" d="M12 33Q13 6 39 13Z" />
      <path stroke="#d77b53" strokeWidth="4" d="M27 49L50 36M14 27L34 15" />
      <path stroke="#f8e5c4" strokeWidth="4" d="M12 37C-16 69 80 19 50 21" />
      <path stroke="#fff7c2" strokeWidth="2.5" d="M11 7V15M7 11H15M54 46V52M51 49H57" />
    </>
  ),
  Ninja: (
    <>
      <circle cx="32" cy="33" r="24" fill="#25263c" />
      <path fill="#ffdfac" d="M13 28H51L45 41H19Z" />
      <path stroke="#181b30" strokeWidth="4" d="M21 31L26 34M43 31L38 34" />
      <path
        fill="#db353a"
        d="M10 20Q32 16 54 20V27Q32 23 10 27ZM50 20L58 7L61 13L54 22L64 23L60 29L49 24Z"
      />
      <circle cx="32" cy="21.5" r="5" fill="#ffcf57" />
      <path fill="#373851" d="M13 42L44 48L29 54Z" />
    </>
  ),
  Ghost: (
    <>
      <path
        d="M9 54Q13 49 12 32C11 1 54-2 54 31V56Q46 47 40 54Q32 62 26 54Q20 48 9 54Z"
        fill="#fffaf1"
      />
      <path d="M24 26V31M42 26V31" stroke="#3c375b" strokeWidth="6" />
      <path d="M28 36H38Q37 48 33 48Q29 48 28 36Z" fill="#523963" />
      <path stroke="#ff949d" strokeWidth="4" d="M18 36H21M45 36H48" />
      <path fill="#ffe977" d="M11 5L13 11L19 13L13 15L11 21L9 15L3 13L9 11Z" />
    </>
  ),
  Flame: (
    <>
      <path
        d="M28 4C33 20 18 21 20 31L11 22C0 52 26 59 32 59C58 58 63 36 46 18Q47 26 43 29Q44 13 28 4Z"
        fill="#ff773b"
      />
      <path d="M33 20C36 31 12 40 25 56Q39 64 46 47Q47 39 41 35L39 42Z" fill="#ffd557" />
      <path d="M31 40Q20 56 33 58Q43 56 31 40Z" fill="#fff4be" />
      <path d="M14 7L20 15Q12 19 14 7ZM49 6L53 14Q44 15 49 6Z" fill="#ffb02e" />
    </>
  ),
  Sunshine: (
    <>
      <path
        fill="#f49a38"
        d="M32 1L39 12L50 7L50 21L63 24L55 34L62 44L48 46L47 58L37 53L30 63L24 52L11 57L13 44L1 40L9 31L2 21L16 19L16 6L26 12Z"
      />
      <circle fill="#ffda52" cx="32" cy="32" r="22" />
      <path fill="#2b2940" d="M10 24H54L51 33Q48 40 39 36L34 29H30L25 36Q16 40 13 33Z" />
      <path stroke="#a2d9ef" strokeWidth="2" d="M16 31L19 27M39 31L42 27" />
      <path stroke="#663725" strokeWidth="3" d="M26 42Q33 48 40 41" />
    </>
  ),
  Pirate: (
    <>
      <path d="M11 32A21 21 0 1 1 53 32Q54 44 44 47V56H20V47Q10 44 11 32Z" fill="#fff2d5" />
      <path d="M12 21L47 35M27 54V58M37 54V58" stroke="#3d2f3c" strokeWidth="3" />
      <circle cx="41" cy="34" r="9" fill="#322738" />
      <circle cx="22" cy="34" r="5" fill="#322738" />
      <path d="M32 39L36 46H28Z" fill="#544052" />
      <path d="M8 24Q9 6 30 6Q52 6 55 24Q27 20 8 24M50 18L61 12L57 24L63 33L52 29Z" fill="#d94643" />
      <path stroke="#ffb75a" strokeWidth="3" d="M12 19Q32 16 53 19" />
    </>
  ),
  Cactus: (
    <>
      <path
        fill="#328663"
        d="M17 31H25V40H13Q5 40 5 31V22A6 6 0 0 1 17 22ZM45 26H49V19A5 5 0 0 1 59 19V28Q59 36 51 36H41Z"
      />
      <path fill="#58b96e" d="M20 49V19A13 13 0 0 1 46 19V49Z" />
      <path stroke="#193f40" strokeWidth="4.5" d="M27 23V25M39 23V25" />
      <path stroke="#193f40" strokeWidth="2" d="M30 30Q33 34 36 30" />
      <path fill="#e07046" d="M15 40H51L47 58H19Z" />
      <path stroke="#a45039" strokeWidth="6" d="M15 42H51" />
      <path fill="#f36e87" d="M39 12Q27 7 37 4Q42-4 44 6Q54 9 39 12Z" />
    </>
  ),
  Mushroom: (
    <>
      <rect x="15" y="27" width="34" height="30" rx="12" fill="#fff1cb" />
      <path fill="#db4f41" d="M5 32C8-2 56-2 59 32Q60 39 46 38H18Q4 39 5 32Z" />
      <path fill="#ff7453" d="M8 30Q12 4 41 9Q47 10 52 21Z" />
      <circle cx="31" cy="19" r="8" fill="#fff5e3" />
      <circle cx="13" cy="29" r="5" fill="#fff5e3" />
      <circle cx="50" cy="28" r="6" fill="#fff5e3" />
      <path stroke="#4c3732" strokeWidth="4" d="M25 44V46M39 44V46" />
      <path stroke="#773533" strokeWidth="2" d="M29 49Q32 52 35 49" />
    </>
  ),
  Penguin: (
    <>
      <path fill="#24364e" d="M7 43Q9 6 32 6Q55 6 57 43C59 66 5 66 7 43Z" />
      <path fill="#fff6e6" d="M32 25C7 1 0 58 32 57C64 58 57 1 32 25Z" />
      <path stroke="#24364e" strokeWidth="5" d="M21 28V31M43 28V31" />
      <path fill="#ffad34" d="M24 36L32 33L40 36L32 43Z" />
      <path stroke="#ffb691" strokeWidth="4" d="M16 37H19M45 37H48" />
      <path stroke="#ed6752" strokeWidth="7" d="M11 46Q32 53 53 46M43 49L46 58" />
    </>
  ),
  Octopus: (
    <>
      <path stroke="#bb507b" strokeWidth="8" d="M16 37Q14 57 6 46M48 37Q50 57 58 46" />
      <path fill="#ec7290" d="M11 30C10 0 54 0 53 30C53 54 11 54 11 30Z" />
      <path stroke="#ec7290" strokeWidth="9" d="M24 39Q22 57 14 53M40 39Q42 57 50 53M32 44V55" />
      <path stroke="#462844" strokeWidth="5.5" d="M21 27V29M43 27V29" />
      <circle cx="32" cy="35" r="4" fill="#803659" stroke="#ffb0bd" strokeWidth="3" />
      <path stroke="#ffb4b8" strokeWidth="4" d="M20 18L25 15" />
    </>
  ),
  Pizza: (
    <>
      <path fill="#cb6838" d="M6 15Q32 0 58 15L33 59Z" />
      <path fill="#ffd459" d="M6 15Q32 0 58 15L32 56L23 42V48A3 3 0 0 1 17 48V33Z" />
      <path stroke="#a35236" strokeWidth="10" d="M9 16Q32 4 55 16" />
      <path stroke="#ee9547" strokeWidth="8" d="M9 14Q32 2 55 14" />
      <circle cx="22" cy="24" r="6" fill="#d5483d" />
      <circle cx="41" cy="23" r="5" fill="#d5483d" />
      <circle cx="32" cy="39" r="6" fill="#d5483d" />
      <path stroke="#658e49" strokeWidth="3" d="M31 20L33 17M40 32L43 31M23 33L25 35" />
    </>
  ),
};
