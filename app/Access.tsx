import { useEffect, useRef, useState } from "react";
import { Delete, LockKeyhole } from "lucide-react";
import { Forest } from "./Art";

export function Access({
  login,
  busy,
  error,
  clear,
}: {
  login: (code: string) => Promise<unknown>;
  busy: boolean;
  error: string;
  clear: () => void;
}) {
  const [code, setCode] = useState("");
  const input = useRef<HTMLInputElement>(null);
  function type(digit: string) {
    if (busy) return;
    clear();
    const value =
      digit === "clear"
        ? ""
        : digit === "back"
          ? code.slice(0, -1)
          : (code + digit).replace(/\D/g, "").slice(0, 4);
    setCode(value);
    if (value.length === 4) void login(value).then(() => setCode(""));
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.querySelector("dialog[open]"))
        return;
      if (/^\d$/.test(e.key) || e.key === "Backspace" || e.key === "Escape") {
        e.preventDefault();
        type(e.key === "Backspace" ? "back" : e.key === "Escape" ? "clear" : e.key);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <section className="access card">
      <Forest />
      <div className="access-body">
        <h1>Enter your code</h1>
        <p className={error ? "error" : ""} aria-live="polite">
          {busy ? "Signing in…" : error || "Use your 4-digit access code to play."}
        </p>
        <label className="digits" onClick={() => input.current?.focus()}>
          <input
            type="password"
            ref={input}
            aria-label="Access code"
            autoComplete="current-password"
            inputMode="none"
            maxLength={4}
            value={code}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "");
              if (v.length < code.length) setCode(v);
              else type(v.slice(code.length));
            }}
          />
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className={code.length === i ? "current" : ""}>
              {i < code.length && <b />}
            </i>
          ))}
        </label>
        <div className="keypad">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back"].map((key) => (
            <button
              key={key}
              disabled={busy}
              className={key.length > 1 ? "textkey" : ""}
              aria-label={key === "back" ? "Delete digit" : key}
              onClick={() => type(key)}
            >
              {key === "back" ? <Delete /> : key === "clear" ? "Clear" : key}
            </button>
          ))}
        </div>
        <small>
          <LockKeyhole size={14} /> Private club
          <a className="install-link" href="/install">
            Install app
          </a>
        </small>
      </div>
    </section>
  );
}
