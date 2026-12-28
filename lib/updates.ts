export async function latestVersion(): Promise<string> {
  const response = await fetch("/api/version", {
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Update check failed");
  const data = await response.json();
  if (typeof data?.version !== "string" || !data.version.trim()) throw new Error("Missing version");
  return data.version;
}

export function watchVersions(report: (version: string | null) => void) {
  let generation = 0;
  let lastCheck = -Infinity;
  let checking = false;

  // A phone can suspend the page mid-request. Discard that response and
  // check again immediately when the page is visible and connected.
  function suspend() {
    generation++;
    lastCheck = -Infinity;
    checking = false;
    report(null);
  }
  async function check() {
    if (document.hidden || !navigator.onLine) return suspend();
    if (checking || Date.now() - lastCheck < 3000) return;
    const current = generation;
    lastCheck = Date.now();
    checking = true;
    try {
      const version = await latestVersion();
      if (generation === current && !document.hidden && navigator.onLine) report(version);
    } catch {
      // A failed check tells us nothing about the release. Retry on the next check.
    } finally {
      if (generation === current) checking = false;
    }
  }

  void check();
  const timer = setInterval(check, 60000);
  document.addEventListener("visibilitychange", check);
  window.addEventListener("focus", check);
  window.addEventListener("pageshow", check);
  window.addEventListener("online", check);
  window.addEventListener("offline", suspend);
  window.addEventListener("pagehide", suspend);
  return () => {
    generation++;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", check);
    window.removeEventListener("focus", check);
    window.removeEventListener("pageshow", check);
    window.removeEventListener("online", check);
    window.removeEventListener("offline", suspend);
    window.removeEventListener("pagehide", suspend);
  };
}
