import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { latestVersion, watchVersions } from "../lib/updates";
import { Modal } from "./Notifications";

export function AppUpdate({ version, blocked }: { version: string; blocked: boolean }) {
  const [available, setAvailable] = useState<string>();
  const deferred = useRef<{ version: string; until: number } | null>(null);
  useEffect(() => {
    if (blocked) {
      setAvailable(undefined);
      return;
    }
    return watchVersions((latest) => {
      const later = deferred.current;
      const snoozed = later?.version === latest && later.until > Date.now();
      setAvailable(latest && latest !== version && !snoozed ? latest : undefined);
    });
  }, [version, blocked]);

  if (blocked || !available) return null;
  return (
    <UpdatePrompt
      version={version}
      later={() => {
        deferred.current = { version: available, until: Date.now() + 30 * 60000 };
        setAvailable(undefined);
      }}
      dismiss={() => setAvailable(undefined)}
    />
  );
}

function UpdatePrompt({
  version,
  later,
  dismiss,
}: {
  version: string;
  later: () => void;
  dismiss: () => void;
}) {
  const [idle, setIdle] = useState(false);
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (idle) return;
    let timer: number;
    function schedule() {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (document.hidden || !navigator.onLine) return;
        if (document.activeElement?.matches("input, textarea, select, [contenteditable]")) return;
        // Refreshing would discard a local practice position. Wait for a reset
        // or for the player to leave the practice board.
        if (
          document.querySelector(
            'dialog[open], .practice[data-in-progress], .practice [data-held], .practice .square[aria-pressed="true"]',
          )
        )
          return;
        setIdle(true);
      }, 2000);
    }
    const events = ["pointerdown", "pointerup", "focusin", "focusout", "keydown", "scroll", "close"];
    events.forEach((event) => document.addEventListener(event, schedule, true));
    schedule();
    return () => {
      window.clearTimeout(timer);
      events.forEach((event) => document.removeEventListener(event, schedule, true));
    };
  }, [idle]);

  async function update(button: HTMLButtonElement) {
    if (checking) return;
    setChecking(true);
    setFailed(false);
    try {
      const latest = await latestVersion();
      // A challenge can arrive or the player can choose Later during this request.
      if (!button.isConnected || document.hidden || !navigator.onLine) return;
      if (latest === version) dismiss();
      else window.location.reload();
    } catch {
      setFailed(true);
    } finally {
      setChecking(false);
    }
  }

  if (!idle) return null;
  return (
    <Modal close={later} title="Update available">
      <h2>Update available</h2>
      <p>Refresh to use the latest version of Knight Club.</p>
      {failed && (
        <p className="error" role="alert">
          Couldn’t check for updates. Please try again.
        </p>
      )}
      <div className="update-actions">
        <button type="button" className="plain" onClick={later}>
          Later
        </button>
        <button
          type="button"
          className="primary"
          disabled={checking}
          onClick={(event) => void update(event.currentTarget)}
        >
          <RefreshCw size={19} aria-hidden="true" />
          {checking ? "Checking…" : "Update"}
        </button>
      </div>
    </Modal>
  );
}
