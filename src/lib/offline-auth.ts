// Offline auth: a cached session that still lets the shop work when the network is down.
export interface CachedSession {
  user: { id: string; email: string | null } | null;
  storedAt: string;
}

export function readCachedSession(): CachedSession | null {
  try {
    const raw = localStorage.getItem("offline-session");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedSession;
    return parsed && typeof parsed.storedAt === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export function writeCachedSession(session: CachedSession | null): void {
  if (!session) {
    localStorage.removeItem("offline-session");
    return;
  }
  localStorage.setItem("offline-session", JSON.stringify(session));
}
