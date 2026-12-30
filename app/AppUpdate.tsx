import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { latestVersion, watchVersions } from "../lib/updates";
import { Modal } from "./Notifications";

export function AppUpdate({ version, blocked }: { version: string; blocked: boolean }) {
  const [available, setAvailable] = useState<string>();
  useEffect(() => {
    if (blocked) {
      setAvailable(undefined);
      return;
    }
    return watchVersions((latest) => {
      setAvailable(latest && latest !== version ? latest : undefined);
    });
  }, [version, blocked]);

  if (blocked || !available) return null;
  return <UpdatePrompt version={version} dismiss={() => setAvailable(undefined)} />;
}

function UpdatePrompt({ version, dismiss }: { version: string; dismiss: () => void }) {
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

  async function update(dialog: HTMLDialogElement) {
    if (checking) return;
    setChecking(true);
    setFailed(false);
    try {
      const latest = await latestVersion();
      // A challenge can arrive while the release is being rechecked.
      if (!dialog.isConnected || !dialog.open || document.hidden || !navigator.onLine) return;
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
    <Modal onTap={update} title="Update available">
      <h2>Update available</h2>
      <p>Tap to load the latest version of Knight Club and continue.</p>
      {failed && (
        <p className="error" role="alert">
          Couldn’t check for updates. Please try again.
        </p>
      )}
      <button type="button" className="primary" disabled={checking}>
        <RefreshCw size={19} aria-hidden="true" />
        {checking ? "Checking…" : "Update"}
      </button>
    </Modal>
  );
}
