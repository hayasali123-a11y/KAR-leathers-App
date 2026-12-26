// Keeps the shop usable with no internet.
// Sign-in tokens expire after about an hour and cannot be renewed offline, which used to send
// the person back to the login page. We remember the last signed-in person on this phone and
// trust them only while the internet is unreachable; as soon as it is back the real
// sign-in check takes over again. Signing out clears the memory.

import type { Session, User } from "@supabase/supabase-js";

const KEY = "cds.lastUser.v1";

export type CachedUser = { id: string; email: string | null };

export function rememberUser(u: { id: string; email?: string | null } | null | undefined) {
  if (!u?.id) return;
  try { localStorage.setItem(KEY, JSON.stringify({ id: u.id, email: u.email ?? null })); } catch { /* ignore */ }
}

export function forgetUser() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

export function lastUser(): CachedUser | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return v?.id ? { id: String(v.id), email: v.email ?? null } : null;
  } catch { return null; }
}

/** True when the sign-in server cannot be reached (offline, or a bad connection). */
export function networkDown(error?: { name?: string } | null): boolean {
  return (typeof navigator !== "undefined" && !navigator.onLine) || error?.name === "AuthRetryableFetchError";
}

/** The last signed-in person, but only while the network is down. */
export function offlineUser(error?: { name?: string } | null): CachedUser | null {
  return networkDown(error) ? lastUser() : null;
}

/** A stand-in session (flagged __offline) so screens keep working; it is replaced when the internet returns. */
export function offlineSession(u: CachedUser): Session {
  return {
    access_token: "",
    refresh_token: "",
    expires_in: 0,
    token_type: "bearer",
    user: { id: u.id, email: u.email ?? undefined, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "" } as User,
    __offline: true,
  } as unknown as Session;
}

export const isOfflineSession = (s: Session | null) => !!(s as any)?.__offline;

/**
 * supabase-js keeps retrying to renew an expired sign-in for ~25 seconds when there is no
 * internet, which would leave a blank screen. Give it a moment, then carry on as offline.
 */
export function getSessionFast(
  getSession: () => Promise<{ data: { session: Session | null }; error: any }>,
): Promise<{ data: { session: Session | null }; error: any }> {
  const wait = typeof navigator !== "undefined" && !navigator.onLine ? 1200 : 5000;
  return Promise.race([
    getSession(),
    new Promise<{ data: { session: null }; error: { name: string } }>((resolve) =>
      setTimeout(() => resolve({ data: { session: null }, error: { name: "AuthRetryableFetchError" } }), wait),
    ),
  ]);
}
