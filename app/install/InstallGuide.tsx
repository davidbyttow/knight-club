"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  Bell,
  BellRing,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  EllipsisVertical,
  Link2,
  PanelsTopLeft,
  RefreshCw,
  Share,
  Smartphone,
  SquarePlus,
  TabletSmartphone,
  X,
} from "lucide-react";
import { Forest } from "../Art";
import styles from "./install.module.css";

const guideUrl = "https://knightclub.app/install";

type InstallPrompt = Event & {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
};

function CopyLink() {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  useEffect(() => {
    if (state !== "copied") return;
    const timer = setTimeout(() => setState("idle"), 2500);
    return () => clearTimeout(timer);
  }, [state]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(guideUrl);
      setState("copied");
    } catch {
      setState("manual");
    }
  }
  if (state === "manual")
    return (
      <input
        aria-label="Guide link"
        className={styles.manual}
        readOnly
        value={guideUrl}
        autoFocus
        onFocus={(e) => e.target.select()}
        onClick={(e) => e.currentTarget.select()}
        onBlur={() => setState("idle")}
      />
    );
  return (
    <button className={styles.copy} onClick={copy} aria-live="polite">
      {state === "copied" ? (
        <>
          <Check /> Copied!
        </>
      ) : (
        <>
          <Link2 /> Copy link
        </>
      )}
    </button>
  );
}

function AppIcon({ size = 40 }: { size?: number }) {
  return <img src="/icon-192.png" className={styles.icon} width={size} height={size} alt="" />;
}

// These are non-interactive details from the browser UI. Each illustration is
// paired with the complete instruction in text, including alternate menu labels.
function BrowserSteps({ android }: { android: boolean }) {
  return (
    <>
      <li>
        <h2>Open this page in {android ? "Chrome" : "Safari"}</h2>
        {android ? (
          <p>
            Tap the <strong>three dots</strong> to the right of the address bar.
          </p>
        ) : (
          <p>
            Tap <strong>Share</strong> (the square with an up arrow). If it’s hidden, open the page menu
            or <strong>•••</strong>, then tap <strong>Share</strong>.
          </p>
        )}
        <div className={styles.example} aria-hidden>
          <div className={styles.toolbar}>
            <ChevronLeft />
            <span className={styles.address}>
              <PanelsTopLeft size={16} />
              knightclub.app
              <RefreshCw size={14} />
            </span>
            <span className={styles.focus}>{android ? <EllipsisVertical /> : <Share />}</span>
          </div>
        </div>
      </li>
      <li>
        <h2>{android ? "Find the install option" : "Add to your Home Screen"}</h2>
        {android ? (
          <p>
            Tap <strong>Install and create shortcut</strong>. Some versions show{" "}
            <strong>Add to Home screen</strong> or <strong>Install app</strong>.
          </p>
        ) : (
          <p>
            Scroll down and tap <strong>Add to Home Screen</strong>. Missing it? Scroll to{" "}
            <strong>Edit Actions</strong> and add it there.
          </p>
        )}
        <div className={styles.example} aria-hidden>
          <div className={styles.menu}>
            <span>
              <Copy />
              Copy
            </span>
            <span className={styles.focus}>
              {android ? (
                <>
                  <Download />
                  Install and create shortcut
                  <ChevronRight />
                </>
              ) : (
                <>
                  <SquarePlus />
                  Add to Home Screen
                </>
              )}
            </span>
          </div>
        </div>
      </li>
      <li>
        <h2>{android ? "Install Knight Club" : "Confirm the app"}</h2>
        {android ? (
          <p>
            Tap <strong>Install</strong> and confirm if asked. If you get a choice, select{" "}
            <strong>Install app</strong>.
          </p>
        ) : (
          <p>
            Turn on <strong>Open as Web App</strong> if you see it. Tap <strong>Add</strong> in the top
            right.
          </p>
        )}
        <div className={styles.example} aria-hidden>
          {android ? (
            <div className={styles.androidPrompt}>
              <AppIcon />
              <span>
                Knight Club<small>knightclub.app</small>
              </span>
              <b className={styles.focus}>Install</b>
            </div>
          ) : (
            <div className={styles.sheet}>
              <div>
                <X size={17} />
                <span>Add to Home Screen</span>
                <b className={styles.focus}>Add</b>
              </div>
              <div>
                Open as Web App
                <i />
              </div>
            </div>
          )}
        </div>
      </li>
    </>
  );
}

function FinishSteps() {
  return (
    <>
      <li>
        <h2>Open the app and sign in</h2>
        <p>
          Go to your Home Screen, tap the <strong>Knight Club</strong> icon and enter the four-digit
          code you received privately.
        </p>
        <div className={styles.finish} aria-hidden>
          <AppIcon size={54} />
          <ArrowRight size={19} />
          <span className={styles.digits}>
            <i />
            <i />
            <i />
            <i />
          </span>
        </div>
      </li>
      <li>
        <h2>Enable game alerts</h2>
        <p>
          Tap <strong>Turn on alerts</strong>, then <strong>Allow</strong> so you’ll know when someone
          challenges you or it’s your move.
        </p>
        <div className={styles.finish} aria-hidden>
          <b>
            <BellRing size={16} />
            Turn on alerts
          </b>
          <ArrowRight size={19} />
          <b>Allow</b>
        </div>
        <p className={styles.tip}>
          To check alerts, tap the bell <Bell size={15} aria-hidden /> in the app and choose{" "}
          <strong>Send test notification</strong>.
        </p>
      </li>
    </>
  );
}

export function InstallGuide() {
  const [android, setAndroid] = useState(false);
  const [prompt, setPrompt] = useState<InstallPrompt>();
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    // A Home Screen shortcut can preserve /install instead of the manifest start URL.
    if (
      matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone
    ) {
      location.replace("/");
      return;
    }
    if (!/Android/i.test(navigator.userAgent)) return;
    setAndroid(true);
    function ready(event: Event) {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    }
    const added = () => {
      setInstalled(true);
      setPrompt(undefined);
    };
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", added);
    return () => {
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", added);
    };
  }, []);
  async function install() {
    if (!prompt) return;
    setPrompt(undefined);
    try {
      const result = await prompt.prompt();
      if (result?.outcome === "accepted") setInstalled(true);
    } catch {
      // Chrome can withdraw the prompt. The menu steps remain available.
    }
  }
  return (
    <>
      <header>
        <div className={styles.bar}>
          <a href="/" className={styles.brand}>
            <img src="/knight.svg" width="37" height="37" alt="" />
            Knight Club
          </a>
          <CopyLink />
        </div>
      </header>
      <main className={styles.guide}>
        <div className={styles.intro}>
          <div className={styles.cover}>
            <Forest />
            <div className={styles.summary}>
              <h1>Install Knight Club</h1>
              <p>Play from your Home Screen and get alerts for challenges and moves.</p>
              <div className={styles.switcher} role="group" aria-label="Your device">
                <button aria-pressed={!android} onClick={() => setAndroid(false)}>
                  <TabletSmartphone />
                  iPhone &amp; iPad
                </button>
                <button aria-pressed={android} onClick={() => setAndroid(true)}>
                  <Smartphone />
                  Android
                </button>
              </div>
              {android && prompt && (
                <button className={styles.install} onClick={install}>
                  <Download size={19} />
                  Install app
                </button>
              )}
              {android && installed && (
                <p role="status">Installation started. Finish setup from your Home Screen.</p>
              )}
            </div>
          </div>
          <div className={styles.qr}>
            <img
              src="/install-qr.svg"
              alt="QR code for knightclub.app/install"
              width="111"
              height="111"
            />
            <div>
              <strong>Continue on your phone</strong>
              <p>Scan with your camera to open this guide.</p>
              <span>knightclub.app/install</span>
            </div>
          </div>
        </div>
        <div className={styles.steps}>
          <ol aria-label={android ? "Android installation" : "iPhone and iPad installation"}>
            {!(android && installed) && <BrowserSteps android={android} />}
            <FinishSteps />
          </ol>
          <details className={styles.help}>
            <summary>
              Need help?
              <ChevronDown size={19} />
            </summary>
            <p>
              <strong>Can’t find the menu?</strong> If you’re in another app, tap{" "}
              <strong>Copy link</strong> at the top of this guide. Paste the link into{" "}
              {android ? "Chrome" : "Safari"} and open it.
            </p>
            <p>
              <strong>Missing your code?</strong> Ask the friend who invited you.
            </p>
            <p>
              <strong>Alerts blocked?</strong>{" "}
              {android
                ? "Allow notifications for Knight Club in Chrome and your phone’s notification settings, then reopen the app."
                : "On iOS or iPadOS 16.4 or later, launch the Home Screen app. In Settings → Notifications → Knight Club, enable Allow Notifications and Badges."}
            </p>
          </details>
          <p className={styles.after}>
            Once you’re in, tap your profile and choose <strong>Change avatar</strong>, then pick a
            friend under <strong>Play</strong> to send a challenge.
          </p>
        </div>
      </main>
    </>
  );
}
