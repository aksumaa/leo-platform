import { API_URL } from "@/lib/client";

const sent = new Set<string>();

/** Sends the error type, top-level page and code location. The message stays in the browser. */
export function reportError(error: unknown): void {
  if (typeof window === "undefined" || sent.size >= 5) return;
  const err = error instanceof Error ? error : new Error();
  if (err.name === "AbortError") return;
  const frame = /\/_next\/static\/(?:[^\s)]*\/)?([A-Za-z0-9_.~-]{1,100}):(\d{1,7}):(\d{1,8})/.exec(err.stack ?? "");
  const body = JSON.stringify({
    kind: err.name.slice(0, 60),
    page: (window.location.pathname.split("/")[1] ?? "").slice(0, 60),
    frame: frame ? `${frame[1]}:${frame[2]}:${frame[3]}` : "",
  });
  if (sent.has(body)) return;
  sent.add(body);
  void fetch(`${API_URL}/api/client-errors`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => undefined);
}
