import { useEffect, useRef, useState } from "react";
import type { Reason } from "../lib/chess";
import { soundVictory } from "./sounds";

// The result screen can remount when a player switches tabs or reviews a move.
// Remember only the latest live victory in this browser tab.
let celebrated: string | undefined;

export function Victory({ id, reason, sound }: { id: string; reason: Reason | null; sound: boolean }) {
  const [visible, show] = useState(false);
  const heard = useRef(false);
  useEffect(() => {
    if (celebrated === id) return;
    let timer: ReturnType<typeof setTimeout>;
    function update() {
      clearTimeout(timer);
      if (document.hidden || celebrated === id) {
        show(false);
        return;
      }
      // Let the last piece land, and wait for a backgrounded game to be visible.
      timer = setTimeout(() => {
        celebrated = id;
        show(true);
        timer = setTimeout(() => show(false), 2500);
      }, 150);
    }
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [id]);
  useEffect(() => {
    if (!visible || heard.current) return;
    heard.current = true;
    if (sound) return soundVictory();
  }, [visible, sound]);

  if (!visible) return null;
  return (
    <div className="victory" role="status">
      <Confetti />
      <div className="victory-banner">
        <svg viewBox="0 0 86 80" aria-hidden="true">
          <path
            d="M24 15H9q0 27 25 27m28-27h15q0 27-25 27"
            fill="none"
            stroke="#ffbd43"
            strokeWidth="6"
            strokeLinejoin="round"
          />
          <path fill="#dc831e" d="M38 43h10v9q0 7 10 9H28q10-2 10-9z" />
          <path fill="#ffbf3c" d="M22 11h42c0 23-7 39-21 39S22 34 22 11" />
          <path fill="#ffd869" d="M22 11h32q0 32-15 38Q22 44 22 11" />
          <path fill="#fff0a9" d="M26 13h7q0 22 5 30-11-8-12-30" />
          <rect x="19" y="7" width="48" height="7" rx="3.5" fill="#ffe789" />
          <path
            fill="#b96716"
            d="m43 18 3.5 7.1 7.8 1.1-5.7 5.6 1.4 7.8-7-3.7-7 3.7 1.4-7.8-5.7-5.6 7.8-1.1z"
          />
          <rect x="26" y="59" width="34" height="6" rx="3" fill="#ffda6d" />
          <rect x="23" y="64" width="40" height="10" rx="3" fill="#a55b27" />
          <rect x="31" y="66" width="24" height="5" rx="1" fill="#ffcf50" />
          <path
            fill="#fff4b4"
            d="m15 41 2 7 7 2-7 2-2 7-2-7-7-2 7-2zm56 4 1.5 5.5L78 52l-5.5 1.5L71 59l-1.5-5.5L64 52l5.5-1.5zM70 1l1 4 4 1-4 1-1 4-1-4-4-1 4-1z"
          />
        </svg>
        <div>
          <strong>You won!</strong>
          <span>{reason === "Time" ? "On time" : reason}</span>
        </div>
      </div>
    </div>
  );
}

function Confetti() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const surface = canvas.current;
    const pen = surface?.getContext("2d");
    if (!surface || !pen || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const size = Math.round(surface.clientWidth * Math.min(devicePixelRatio, 2));
    surface.width = surface.height = size;
    pen.scale(size / 500, size / 500);
    const colors = ["#ffd453", "#fff6c6", "#b6f25d", "#ff8769", "#76dbff", "#b296ff"];
    const pieces = Array.from({ length: 96 }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      return {
        x: 250 - side * 182,
        vx: side * (Math.random() * 280 - 40),
        vy: 390 + Math.random() * 240,
        spin: Math.random() * 12 - 6,
        delay: Math.random() * 0.16,
        color: colors[i % colors.length],
      };
    });
    const start = performance.now();
    let frame: number;
    const draw = (now: number) => {
      const elapsed = (now - start) / 1000;
      pen.clearRect(0, 0, 500, 500);
      for (const p of pieces) {
        const t = elapsed - p.delay;
        if (t < 0) continue;
        const y = 380 - p.vy * t + 258 * t * t;
        if (y > 510) continue;
        pen.save();
        pen.translate(p.x + p.vx * t, y);
        pen.rotate(t * p.spin);
        pen.fillStyle = p.color;
        pen.fillRect(-5, -2.5, 10, 5 * Math.cos(t * 11 + p.spin));
        pen.restore();
      }
      if (elapsed < 2.5) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas ref={canvas} aria-hidden="true" />;
}
