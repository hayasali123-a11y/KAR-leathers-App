import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { forgetUser, getSessionFast, isOfflineSession, offlineSession, offlineUser, rememberUser } from "@/lib/offline-auth";

export type Role = "admin" | "staff" | null;

// ---------- Session cache (shared across all mounts) ----------
let _session: Session | null = null;
let _sessionLoaded = false;
let _sessionPromise: Promise<void> | null = null;
const _sessionSubs = new Set<() => void>();
let _authSubInstalled = false;

function notifySession() { for (const s of _sessionSubs) s(); }

function ensureSession() {
  if (typeof window === "undefined") return;
  if (!_authSubInstalled) {
    _authSubInstalled = true;
    supabase.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT") forgetUser();
      else if (s?.user) rememberUser(s.user);
      // while offline, keep the stand-in session instead of dropping to "signed out"
      if (!s && event !== "SIGNED_OUT") {
        if (isOfflineSession(_session)) return;
        const fb = offlineUser();
        if (fb) { _session = offlineSession(fb); _sessionLoaded = true; notifySession(); return; }
      }
      _session = s;
      _sessionLoaded = true;
      notifySession();
    });
  }
  if (!_sessionPromise) {
    _sessionPromise = getSessionFast(() => supabase.auth.getSession()).then(({ data, error }) => {
      if (data.session) {
        rememberUser(data.session.user);
        _session = data.session;
      } else {
        // no internet and an expired sign-in: carry on as the last signed-in person
        const fb = offlineUser(error);
        _session = fb ? offlineSession(fb) : null;
      }
      _sessionLoaded = true;
      notifySession();
    });
  }
}

export function useSession() {
  const [, force] = useState(0);
  useEffect(() => {
    ensureSession();
    const sub = () => force((n) => n + 1);
    _sessionSubs.add(sub);
    return () => { _sessionSubs.delete(sub); };
  }, []);
  return {
    session: _session,
    user: (_session?.user ?? null) as User | null,
    loading: !_sessionLoaded,
  };
}

// ---------- Role cache ----------
const _roleCache = new Map<string, Role>();
const _rolePromises = new Map<string, Promise<void>>();
const _roleSubs = new Set<() => void>();

function notifyRoles() { for (const s of _roleSubs) s(); }

const roleKey = (id: string) => `cds.role.${id}`;
function savedRole(id: string): Role | undefined {
  try {
    const v = localStorage.getItem(roleKey(id));
    if (v === "admin" || v === "staff") return v;
    if (v === "none") return null;
  } catch { /* ignore */ }
  return undefined;
}

function fetchRole(userId: string) {
  if (_rolePromises.has(userId)) return _rolePromises.get(userId)!;
  const p: Promise<void> = (async () => {
    try {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
      if (error || !data) throw error ?? new Error("offline");
      const roles = data.map((r) => r.role as "admin" | "staff");
      const role: Role = roles.includes("admin") ? "admin" : roles.includes("staff") ? "staff" : null;
      _roleCache.set(userId, role);
      try { localStorage.setItem(roleKey(userId), role ?? "none"); } catch { /* ignore */ }
    } catch {
      // offline / server unreachable: keep the last known role so admin tools keep working
      if (!_roleCache.has(userId)) _roleCache.set(userId, savedRole(userId) ?? null);
      _rolePromises.delete(userId); // ask again later
    }
    notifyRoles();
  })();
  _rolePromises.set(userId, p);
  return p;
}

let _roleOnlineHooked = false;
function hookRoleRefresh() {
  if (_roleOnlineHooked || typeof window === "undefined") return;
  _roleOnlineHooked = true;
  // when the internet comes back, re-check the role once
  window.addEventListener("online", () => {
    for (const id of [..._roleCache.keys()]) { _rolePromises.delete(id); void fetchRole(id); }
  });
}

export function useRole(userId: string | undefined) {
  const [, force] = useState(0);
  // show the last known role straight away (works offline too); it is re-checked in the background
  if (userId && !_roleCache.has(userId)) {
    const saved = savedRole(userId);
    if (saved !== undefined) _roleCache.set(userId, saved);
  }
  useEffect(() => {
    if (!userId) return;
    hookRoleRefresh();
    if (!_rolePromises.has(userId)) fetchRole(userId);
    const sub = () => force((n) => n + 1);
    _roleSubs.add(sub);
    return () => { _roleSubs.delete(sub); };
  }, [userId]);
  const role = userId ? (_roleCache.get(userId) ?? null) : null;
  const loading = !!userId && !_roleCache.has(userId);
  return { role, isAdmin: role === "admin", loading };
}
