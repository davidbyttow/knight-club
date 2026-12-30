import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, BellRing, Check, LogOut, Pencil, X } from "lucide-react";
import { Avatar, PlayerName, StatsLink } from "./Art";
import { AvatarIcon } from "./AvatarIcon";
import { avatarColors, avatarFor, avatarIds, type AvatarId } from "../lib/avatars";
import { actionPlayer, incomingChat, openGames, turnSerial, type ClubData } from "../lib/chess";
import { request, RequestError } from "./useClub";

export function Modal({
  children,
  close,
  onTap,
  title,
}: {
  children: ReactNode;
  close?: () => void;
  onTap?: (dialog: HTMLDialogElement) => void;
  title: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close?.();
      }}
      onClick={(e) => {
        if (onTap) onTap(e.currentTarget);
        else if (e.target === ref.current) close?.();
      }}
    >
      <div className="dialog-inner">
        {close && (
          <button className="icon close" onClick={close} aria-label="Close">
            <X />
          </button>
        )}
        {children}
      </div>
    </dialog>
  );
}

export async function currentSub() {
  if (!("serviceWorker" in navigator && "PushManager" in window)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return await reg?.pushManager?.getSubscription();
}

type Status = "checking" | "install" | "unsupported" | "blocked" | "off" | "on";

function onAppleMobile() {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function deviceStatus(pushKey?: string): Status {
  const standalone =
    matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone;
  if (onAppleMobile() && !standalone) return "install";
  if (
    !pushKey ||
    !("Notification" in window && "serviceWorker" in navigator && "PushManager" in window)
  )
    return "unsupported";
  return Notification.permission === "denied" ? "blocked" : "off";
}

async function updateBadge(count: number) {
  if (count) await navigator.setAppBadge?.(count).catch(() => {});
  else await navigator.clearAppBadge?.().catch(() => {});
}

// A hidden tab still syncs the game. Only a visible session should silence
// alerts for the player's other devices, even when both updates arrive together.
function useVisibleReceipts(data?: ClubData) {
  const sent = useRef(new Set<string>());
  useEffect(() => {
    if (!data) {
      sent.current.clear();
      return;
    }
    const { me } = data;
    const receipts = new Map<string, object>();
    for (const game of openGames(data)) {
      const { id } = game;
      if (game.status === "active" && actionPlayer(game) === me) {
        const ply = turnSerial(game);
        receipts.set(id + ":turn:" + ply, { action: "seen-turn", id, ply });
      }
      const chat = incomingChat(game, me);
      if (chat && !chat.seen)
        receipts.set(id + ":chat:" + chat.at, { action: "seen-chat", id, at: chat.at });
    }
    for (const key of sent.current) if (!receipts.has(key)) sent.current.delete(key);
    function acknowledge() {
      if (document.hidden) return;
      for (const [key, body] of receipts) {
        if (sent.current.has(key)) continue;
        sent.current.add(key);
        void request(body).catch(() => sent.current.delete(key));
      }
    }
    acknowledge();
    document.addEventListener("visibilitychange", acknowledge);
    return () => document.removeEventListener("visibilitychange", acknowledge);
  }, [data]);
}

export function useAlerts(data?: ClubData) {
  const me = data?.me,
    pushKey = data?.pushKey;
  const [status, setStatus] = useState<Status>("checking");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [test, setTest] = useState<"sent" | "received" | "unconfirmed">();
  const changing = useRef(false);
  const games = data ? openGames(data) : [];
  const actions = games.filter((g) => actionPlayer(g) === me);
  const attention = actions[0];
  const count = actions.length;
  const chatGame =
    me &&
    games.reduce<(typeof games)[number] | undefined>(
      (latest, g) =>
        (incomingChat(g, me)?.at ?? 0) > (latest ? (incomingChat(latest, me)?.at ?? 0) : 0)
          ? g
          : latest,
      undefined,
    );
  const chat = chatGame && incomingChat(chatGame, me);
  useVisibleReceipts(data);

  // Retire only resolved game alerts. Reading one board must not clear the rest.
  const outstanding = actions.map((g) => g.id).join(",");
  const lastChat = chat?.at;
  useEffect(() => {
    if (!me || status === "checking") return;
    void updateBadge(status === "on" ? count : 0);
    if (status !== "on") return;
    const ids = new Set(outstanding.split(","));
    async function clearRead() {
      if (document.hidden) return;
      const reg = await navigator.serviceWorker.getRegistration();
      for (const n of (await reg?.getNotifications?.()) ?? []) {
        if (!n.data?.id) continue;
        if (n.data.chatAt !== undefined ? !lastChat || n.data.chatAt <= lastChat : !ids.has(n.data.id))
          n.close();
      }
    }
    const clear = () => void clearRead().catch(() => {});
    clear();
    document.addEventListener("visibilitychange", clear);
    return () => document.removeEventListener("visibilitychange", clear);
  }, [status, me, count, outstanding, lastChat]);

  useEffect(() => {
    setStatus("checking");
    if (!me) return;
    let active = true;
    let generation = 0;
    fail("");
    setTest(undefined);
    async function inspect() {
      if (!me || changing.current || document.hidden) return;
      const current = ++generation;
      const state = deviceStatus(pushKey);
      if (
        state !== "off" ||
        Notification.permission !== "granted" ||
        localStorage.getItem("push") !== me
      ) {
        setStatus(state);
        return;
      }
      try {
        const sub = await currentSub();
        if (!active || generation !== current || changing.current) return;
        // Restore the device record if the browser still owns an opted-in subscription.
        if (sub) await request({ action: "subscribe", sub });
        if (active && generation === current && !changing.current) setStatus(sub ? "on" : "off");
      } catch {
        if (active && generation === current && !changing.current) {
          setStatus("off");
          fail("Couldn’t confirm registration. Turn on alerts to reconnect.");
        }
      }
    }
    function received(e: MessageEvent) {
      if (e.data?.type === "test-received") setTest("received");
    }
    void inspect();
    document.addEventListener("visibilitychange", inspect);
    window.addEventListener("focus", inspect);
    window.addEventListener("pageshow", inspect);
    navigator.serviceWorker?.addEventListener("message", received);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", inspect);
      window.removeEventListener("focus", inspect);
      window.removeEventListener("pageshow", inspect);
      navigator.serviceWorker?.removeEventListener("message", received);
    };
  }, [me, pushKey]);

  useEffect(() => {
    if (test !== "sent") return;
    const timer = setTimeout(() => setTest("unconfirmed"), 15000);
    return () => clearTimeout(timer);
  }, [test]);

  async function run(action: "enable" | "disable" | "test") {
    if (!me || !pushKey || changing.current) return;
    changing.current = true;
    wait(true);
    fail("");
    setTest(undefined);
    try {
      if (action === "enable") {
        // This must precede any asynchronous work. Safari requires a direct tap.
        const permission =
          Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
        if (permission !== "granted") {
          setStatus(deviceStatus(pushKey));
          if (permission === "default")
            fail("Permission wasn’t granted. Tap Turn on alerts to try again.");
          return;
        }
        await navigator.serviceWorker.register("/sw.js");
        const reg = await navigator.serviceWorker.ready;
        const key = Uint8Array.from(atob(pushKey.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
          c.charCodeAt(0),
        );
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: key,
          }));
        await request({ action: "subscribe", sub });
        localStorage.setItem("push", me);
        setStatus("on");
      } else {
        const sub = await currentSub();
        if (action === "test") {
          if (!sub) throw new RequestError("Turn on alerts again to reconnect.", 410);
          await request({ action: "test-alert", sub });
          setTest((prev) => (prev === "received" ? prev : "sent"));
        } else {
          if (sub) {
            await request({ action: "unsubscribe", sub });
            await sub.unsubscribe();
          }
          localStorage.removeItem("push");
          setStatus("off");
        }
      }
    } catch (e) {
      if (e instanceof RequestError && e.status === 410) {
        const stale = await currentSub().catch(() => null);
        await stale?.unsubscribe().catch(() => {});
        localStorage.removeItem("push");
        setStatus("off");
      }
      if (Notification.permission === "denied") setStatus("blocked");
      else
        fail(
          e instanceof RequestError
            ? e.message
            : "Couldn’t connect to notifications. Check your network and use a regular browser window.",
        );
    } finally {
      changing.current = false;
      wait(false);
    }
  }
  return { status, busy, error, test, attention, count, chatGame, chat, run };
}
type Alerts = ReturnType<typeof useAlerts>;

export function Settings({
  required,
  data,
  profile,
  close,
  logout,
  alerts,
  viewGame,
  saveAvatar,
  saving,
}: {
  required: boolean;
  data: ClubData;
  profile: boolean;
  close: () => void;
  logout: (sub?: PushSubscription | null) => Promise<unknown>;
  alerts: Alerts;
  viewGame: () => void;
  saveAvatar: (id: AvatarId) => Promise<boolean | undefined>;
  saving: boolean;
}) {
  const { status, busy, error, test, run, attention } = alerts;
  const ios = onAppleMobile();
  const [choice, choose] = useState<AvatarId>();
  const [failed, fail] = useState(false);
  const current = avatarFor(data.me, data.avatars);
  if (profile && !required && choice)
    return (
      <Modal key="avatar" title="Choose avatar" close={saving ? undefined : () => choose(undefined)}>
        <div className="avatar-preview">
          <span className="avatar" style={{ backgroundColor: avatarColors[choice] }}>
            <AvatarIcon id={choice} />
          </span>
          <div>
            <h2>Choose avatar</h2>
            <span aria-live="polite">{choice}</span>
          </div>
        </div>
        <div className="avatar-grid" role="group" aria-label="Avatars">
          {avatarIds.map((id) => (
            <button
              key={id}
              style={{ backgroundColor: avatarColors[id] }}
              title={id}
              aria-label={id}
              aria-pressed={choice === id}
              disabled={saving}
              onClick={() => {
                choose(id);
                fail(false);
              }}
            >
              <AvatarIcon id={id} />
              {choice === id && <Check size={17} strokeWidth={4} />}
            </button>
          ))}
        </div>
        {failed && (
          <p role="alert" className="error">
            Couldn’t save your avatar. Please try again.
          </p>
        )}
        <button
          className="primary"
          disabled={saving || choice === current}
          onClick={async () => {
            fail(false);
            if (await saveAvatar(choice)) choose(undefined);
            else fail(true);
          }}
        >
          {saving ? "Saving…" : "Save avatar"}
        </button>
      </Modal>
    );
  return (
    <Modal close={required ? undefined : close} title={profile ? "Profile" : "Notifications"}>
      {(profile || required) && (
        <div className="profile">
          {profile && !required ? (
            <button
              className="change-avatar"
              aria-label="Change avatar"
              disabled={busy || saving}
              onClick={() => {
                choose(current);
                fail(false);
              }}
            >
              <Avatar name={data.me} />
              <span>
                <strong>
                  <PlayerName name={data.me} />
                </strong>
                <span className="link">
                  <Pencil size={14} />
                  Change avatar
                </span>
              </span>
            </button>
          ) : (
            <>
              <Avatar name={data.me} />
              <h2>
                <PlayerName name={data.me} />
              </h2>
            </>
          )}
        </div>
      )}
      {profile && !required && (
        <StatsLink name={data.me} className="my-stats">
          View my stats
        </StatsLink>
      )}
      <div className="title">
        <BellRing />
        <h2>{required ? "Enable game alerts" : "Game alerts"}</h2>
      </div>
      {required && (
        <p>
          Turn on notifications to play. You’ll get challenges, turns and quick chats when you’re away.
        </p>
      )}
      {attention && !profile && !required && (
        <button className="link view-action" onClick={viewGame}>
          {alerts.count > 1
            ? "View " + alerts.count + " games needing you"
            : attention.status === "waiting"
              ? "View challenge from " + attention.creator
              : "Return to game"}
        </button>
      )}
      {status === "install" ? (
        <>
          <p>iPhone and iPad can receive alerts from the installed app.</p>
          <ol>
            <li>
              Tap <strong>Share</strong> (the square with an up arrow) on Safari’s toolbar. If it’s
              missing, tap the <strong>three lines</strong> or <strong>•••</strong> beside the address,
              then <strong>Share</strong>.
            </li>
            <li>
              Choose <strong>Add to Home Screen</strong>. Leave <strong>Open as Web App</strong> on if
              shown and tap <strong>Add</strong>.
            </li>
            <li>
              Launch Knight Club from its icon. Sign in, tap <strong>Turn on alerts</strong>, then{" "}
              <strong>Allow</strong>.
            </li>
          </ol>
          <a href="/install" className="install-link">
            View illustrated setup guide
          </a>
        </>
      ) : status === "blocked" ? (
        <p>
          {ios
            ? "Open Settings → Notifications → Knight Club. Turn on Allow Notifications and Badges, then return here."
            : "Use a regular browser window. Allow notifications for Knight Club in your browser and device settings, then reopen the app."}
        </p>
      ) : status === "unsupported" ? (
        <p>
          Alerts aren’t available here. Use an up-to-date browser in a regular window or the installed
          app.
        </p>
      ) : status === "checking" ? (
        <p>Checking this device…</p>
      ) : (
        <>
          {status === "on" && (
            <strong className="alerts-on">Alerts are on for {data.me} on this device.</strong>
          )}
          {!required && (
            <p>
              Get alerts for challenges, accepted games and turns. When you’re away, quick chats show
              the sender and message.
            </p>
          )}
          {status === "on" ? (
            <>
              <button className="primary" disabled={busy} onClick={() => run("test")}>
                <Bell size={20} />
                Send test notification
              </button>
              {test && (
                <p role="status" className="test-result">
                  {test === "received"
                    ? "Test received on this device."
                    : test === "sent"
                      ? "Test sent. Waiting for this device to confirm receipt."
                      : "Delivery hasn’t been confirmed. Check notification settings and your connection, then try again."}
                </p>
              )}
              {ios && <p>For app badges, enable Badges in Settings → Notifications → Knight Club.</p>}
              <button className="plain" disabled={busy} onClick={() => run("disable")}>
                Turn off alerts
              </button>
            </>
          ) : (
            <button className="primary" disabled={busy} onClick={() => run("enable")}>
              <Bell size={20} />
              {busy ? "Connecting…" : "Turn on alerts"}
            </button>
          )}
        </>
      )}
      {required && (status === "blocked" || status === "unsupported") && (
        <button className="primary" onClick={() => window.location.reload()}>
          Check again
        </button>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {(profile || required) && (
        <button
          className="plain"
          disabled={busy}
          onClick={async () => {
            const sub = await currentSub().catch(() => null);
            if (await logout(sub)) {
              localStorage.removeItem("push");
              void sub?.unsubscribe();
              void updateBadge(0);
              close();
            }
          }}
        >
          <LogOut size={18} />
          Sign out
        </button>
      )}
    </Modal>
  );
}
