const KEY = "leo.ref";
const PATTERN = /^[A-Za-z0-9]{6,16}$/;
const TTL_MS = 30 * 24 * 60 * 60 * 1000;

function stored(): string | null {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as { code?: string; at?: number } | null;
    if (value?.code && PATTERN.test(value.code) && Date.now() - (value.at ?? 0) < TTL_MS) return value.code;
  } catch {
    // Storage can be unavailable or hold a broken value.
  }
  return null;
}

/** Keep the first invite code from ?ref=CODE until the visitor signs up. */
export function captureReferral(signedIn: boolean): void {
  if (typeof window === "undefined" || signedIn) return;
  const code = new URLSearchParams(window.location.search).get("ref")?.trim();
  if (!code || !PATTERN.test(code) || stored()) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ code: code.toUpperCase(), at: Date.now() }));
  } catch {
    // Without storage the code still travels with requests from this URL.
  }
}

export function referralCode(signedIn: boolean): string | null {
  if (typeof window === "undefined") return null;
  captureReferral(signedIn);
  const saved = stored();
  if (saved || signedIn) return saved;
  const code = new URLSearchParams(window.location.search).get("ref")?.trim();
  return code && PATTERN.test(code) ? code.toUpperCase() : null;
}

export function clearReferral(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
