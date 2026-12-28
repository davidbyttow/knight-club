import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, BellRing, LogOut, X } from "lucide-react";
import { Avatar } from "./Art";
import { actionPlayer, incomingChat, turnSerial, type ClubData } from "../lib/chess";
import { request, RequestError } from "./useClub";

export function Modal({
  children,
  close,
  title,
}: {
  children: ReactNode;
  close: () => void;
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
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-inner">
        <button className="icon close" onClick={close} aria-label="Close">
          <X />
        </button>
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
const dismissKey = (name: string) => "hide-game-alerts-" + name;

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

async function updateBadge(action: boolean) {
  if (action) await navigator.setAppBadge?.(1).catch(() => {});
  else await navigator.clearAppBadge?.().catch(() => {});
}

// A hidden tab still syncs the game. Only a visible session should silence
// alerts for the player's other devices, even when both updates arrive together.
function useVisibleReceipt(action: "seen-turn" | "seen-chat", id?: string, serial?: number) {
  useEffect(() => {
    if (!id || serial === undefined) return;
    let sent = false;
    function acknowledge() {
      if (sent || document.visibilityState !== "visible") return;
      sent = true;
      const body = action === "seen-turn" ? { action, id, ply: serial } : { action, id, at: serial };
      void request(body).catch(() => {
        sent = false;
      });
    }
    acknowledge();
    document.addEventListener("visibilitychange", acknowledge);
    return () => document.removeEventListener("visibilitychange", acknowledge);
  }, [action, id, serial]);
}

export function useAlerts(data?: ClubData) {
  const me = data?.me,
    pushKey = data?.pushKey;
  const [status, setStatus] = useState<Status>("checking");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [test, setTest] = useState<"sent" | "received" | "unconfirmed">();
  const [hidden, hide] = useState(false);
  const changing = useRef(false);
  const attention = !!data?.match && actionPlayer(data.match) === me;
  const actionId = attention ? data?.match?.id : undefined;
  const ply = data?.match?.status === "active" ? turnSerial(data.match) : undefined;
  const chat = data?.match && incomingChat(data.match, data.me);
  const chatAt = chat?.at;
  const matchId = data?.match?.id;
  useVisibleReceipt("seen-turn", actionId, ply);
  useVisibleReceipt("seen-chat", matchId, chat?.seen ? undefined : chatAt);

  useEffect(() => {
    if (status !== "on") return;
    async function clearReadChats() {
      if (document.hidden) return;
      const reg = await navigator.serviceWorker.getRegistration();
      for (const n of (await reg?.getNotifications?.()) ?? []) {
        if (n.data?.chatAt === undefined) continue;
        if (n.data.id !== matchId || (chatAt !== undefined && n.data.chatAt <= chatAt)) n.close();
      }
    }
    const clear = () => void clearReadChats().catch(() => {});
    clear();
    document.addEventListener("visibilitychange", clear);
    return () => document.removeEventListener("visibilitychange", clear);
  }, [status, matchId, chatAt]);

  useEffect(() => {
    if (!me) return;
    let active = true;
    hide(localStorage.getItem(dismissKey(me)) === "yes");
    fail("");
    setTest(undefined);
    async function inspect() {
      if (!me || changing.current || document.hidden) return;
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
        if (!active || changing.current) return;
        // Restore the device record if the browser still owns an opted-in subscription.
        if (sub) await request({ action: "subscribe", sub });
        if (active && !changing.current) setStatus(sub ? "on" : "off");
      } catch {
        if (active && !changing.current) {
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
    navigator.serviceWorker?.addEventListener("message", received);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", inspect);
      navigator.serviceWorker?.removeEventListener("message", received);
    };
  }, [me, pushKey]);

  useEffect(() => {
    if (!me || status === "checking") return;
    void updateBadge(!!actionId && status === "on");
    if (!actionId && status === "on") {
      void navigator.serviceWorker
        .getRegistration()
        .then(async (reg) => {
          const notifications = await reg?.getNotifications?.();
          for (const n of notifications ?? []) if (n.data?.id && n.data.chatAt === undefined) n.close();
        })
        .catch(() => {});
    }
  }, [actionId, me, status]);

  useEffect(() => {
    if (test !== "sent") return;
    const timer = setTimeout(() => setTest("unconfirmed"), 15000);
    return () => clearTimeout(timer);
  }, [test]);

  function dismiss() {
    if (me) localStorage.setItem(dismissKey(me), "yes");
    hide(true);
  }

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
        localStorage.removeItem(dismissKey(me));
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
          dismiss();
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
  return { status, busy, error, test, attention, chat, dismiss, run, hidden };
}
type Alerts = ReturnType<typeof useAlerts>;

export function AlertPrompt({ alerts, open }: { alerts: Alerts; open: () => void }) {
  const { status, hidden, dismiss, run } = alerts;
  if (hidden || status === "checking" || status === "unsupported" || status === "on") return null;
  return (
    <aside className="alert-prompt">
      <BellRing size={21} />
      <div>
        <strong>{status === "install" ? "Get alerts on your Home Screen" : "Get game alerts"}</strong>
        <p>For challenges, turns and quick chats.</p>
        <button
          className="link"
          onClick={() => {
            open();
            if (status === "off") void run("enable");
          }}
        >
          {status === "install"
            ? "How to install"
            : status === "blocked"
              ? "Check permissions"
              : "Turn on alerts"}
        </button>
      </div>
      <button className="icon" aria-label="Dismiss alert setup" onClick={dismiss}>
        <X />
      </button>
    </aside>
  );
}

export function Settings({
  data,
  profile,
  close,
  logout,
  alerts,
  viewGame,
}: {
  data: ClubData;
  profile: boolean;
  close: () => void;
  logout: (sub?: PushSubscription | null) => Promise<unknown>;
  alerts: Alerts;
  viewGame: () => void;
}) {
  const { status, busy, error, test, run, attention } = alerts;
  const ios = onAppleMobile();
  return (
    <Modal close={close} title={profile ? "Profile" : "Notifications"}>
      {profile && (
        <div className="profile">
          <Avatar name={data.me} />
          <h2>{data.me}</h2>
        </div>
      )}
      <div className="title">
        <BellRing />
        <h2>Game alerts</h2>
      </div>
      {attention && !profile && (
        <button className="link view-action" onClick={viewGame}>
          {data.match?.status === "waiting"
            ? "View challenge from " + data.match.creator
            : "Return to game"}
        </button>
      )}
      {status === "install" ? (
        <>
          <p>iPhone and iPad can receive alerts from the installed app.</p>
          <ol>
            <li>
              In Safari, tap <strong>Share → Add to Home Screen</strong>.
            </li>
            <li>
              Leave <strong>Open as Web App</strong> on if shown and tap <strong>Add</strong>.
            </li>
            <li>
              Launch Knight Club from its icon. Sign in, tap <strong>Turn on alerts</strong>, then{" "}
              <strong>Allow</strong>.
            </li>
          </ol>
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
          <p>
            Get alerts for challenges, accepted games and turns. When you’re away, quick chats show the
            sender and message.
          </p>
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
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {profile && (
        <button
          className="plain"
          disabled={busy}
          onClick={async () => {
            const sub = await currentSub().catch(() => null);
            if (await logout(sub)) {
              localStorage.removeItem("push");
              void sub?.unsubscribe();
              void updateBadge(false);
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
