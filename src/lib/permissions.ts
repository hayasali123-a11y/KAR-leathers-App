/**
 * Custom role access for staff.
 *
 * The admin decides exactly which tabs every staff account may open. The grants
 * are stored in the `app_settings` table under one key ("cds.staff.permissions")
 * so they sync to every device automatically through pullSharedSettings().
 * Shape: { "<user id>": { dashboard: true, pos: false, ... } }
 */
import { useEffect, useState } from "react";
import { useRole, useSession } from "@/lib/auth-hooks";
import { subscribeSync } from "@/lib/offline/sync";
import { SETTINGS_EVENT } from "@/lib/settings-sync";

export const PERMISSIONS_KEY = "cds.staff.permissions.v1";

/** Every grantable tab. All of them can be granted to any staff member by the admin. */
export const PERMISSION_TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "tokens", label: "Tokens" },
  { id: "pos", label: "POS" },
  { id: "purchase", label: "Purchase" },
  { id: "inventory", label: "Inventory" },
  { id: "customers", label: "Customers" },
  { id: "history", label: "History" },
  { id: "ledger", label: "Ledger" },
  { id: "settings", label: "Settings" },
] as const;

export type PermissionTab = (typeof PERMISSION_TABS)[number]["id"];

/**
 * Fine-grained actions inside a tab — every option the admin can switch on or off
 * per staff member. Deleting anything, editing money amounts and closing days
 * stay admin-only unless explicitly granted.
 */
export const PERMISSION_ACTIONS = [
  { id: "sale.create", label: "Create POS sales", tabs: "pos" },
  { id: "sale.edit", label: "Edit prices / custom lines / back-date sales", tabs: "pos" },
  { id: "sale.pay", label: "Record credit bill payments", tabs: "pos" },
  { id: "sales.delete", label: "Delete sales / bills", tabs: "pos" },
  { id: "token.create", label: "Issue tokens and print slips", tabs: "tokens" },
  { id: "token.edit", label: "Change token date / edit tokens", tabs: "tokens" },
  { id: "token.delete", label: "Delete tokens", tabs: "tokens" },
  { id: "token.reprint", label: "Reprint token slips", tabs: "tokens" },
  { id: "customer.add", label: "Add / edit customers", tabs: "customers" },
  { id: "customer.delete", label: "Delete customers", tabs: "customers" },
  { id: "customer.merge", label: "Merge duplicate customers", tabs: "customers" },
  { id: "customer.export", label: "Export customer lists", tabs: "customers" },
  { id: "inventory.edit", label: "Add / edit inventory items", tabs: "inventory" },
  { id: "inventory.delete", label: "Delete inventory items", tabs: "inventory" },
  { id: "inventory.stock", label: "Make manual stock in / out adjustments", tabs: "inventory" },
  { id: "inventory.export", label: "Export inventory reports", tabs: "inventory" },
  { id: "purchase.create", label: "Create / edit purchases", tabs: "purchase" },
  { id: "purchase.receive", label: "Receive purchase stock", tabs: "purchase" },
  { id: "purchase.pay", label: "Record purchase payments", tabs: "purchase" },
  { id: "purchase.delete", label: "Delete purchases", tabs: "purchase" },
  { id: "purchase.export", label: "Export purchase / vendor reports", tabs: "purchase" },
  { id: "ledger.entry", label: "Add / edit ledger entries", tabs: "ledger" },
  { id: "ledger.entry.delete", label: "Delete ledger entries", tabs: "ledger" },
  { id: "ledger.close", label: "Close or reopen a day", tabs: "ledger" },
  { id: "ledger.reconcile", label: "Run UPI / bank reconciliation", tabs: "ledger" },
  { id: "ledger.export", label: "Export ledger reports", tabs: "ledger" },
  { id: "history.edit", label: "Edit receipts / token history", tabs: "history" },
  { id: "history.delete", label: "Delete receipts / token history", tabs: "history" },
  { id: "history.export", label: "Export history reports", tabs: "history" },
  { id: "dashboard.money", label: "See cash / bank / profit on the dashboard", tabs: "dashboard" },
  { id: "printer", label: "Change global printer settings", tabs: "settings" },
  { id: "backup", label: "Run / download full backups", tabs: "settings" },
] as const;

export type PermissionAction = (typeof PERMISSION_ACTIONS)[number]["id"];
export type StaffPermissions = Partial<Record<PermissionTab | PermissionAction, boolean>>;
export type PermissionMap = Record<string, StaffPermissions>;

/** Tabs a staff member gets when the admin has not configured anything for them. */
export const DEFAULT_STAFF_TABS: PermissionTab[] = ["dashboard", "tokens", "customers", "settings"];

/**
 * Core actions remain enabled for older staff grants that predate fine-grained
 * action keys. Saving a checkbox writes an explicit true/false, which always
 * takes precedence from then on.
 */
const CORE_ACTIONS: Partial<Record<PermissionTab, PermissionAction[]>> = {
  pos: ["sale.create", "sale.pay"],
  tokens: ["token.create", "token.reprint"],
  customers: ["customer.add", "customer.export"],
  inventory: ["inventory.stock", "inventory.export"],
  purchase: ["purchase.export"],
  ledger: ["ledger.export"],
  history: ["history.export"],
  settings: ["printer"],
};

export function actionEnabledByDefault(action: PermissionAction, tab: PermissionTab): boolean {
  return CORE_ACTIONS[tab]?.includes(action) === true;
}

function readMap(): PermissionMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PERMISSIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed ? (parsed as PermissionMap) : {};
  } catch {
    return {};
  }
}

export function getPermissionMap(): PermissionMap {
  return readMap();
}

export async function savePermissionMap(map: PermissionMap): Promise<boolean> {
  if (typeof window !== "undefined") {
    try { window.localStorage.setItem(PERMISSIONS_KEY, JSON.stringify(map)); } catch { /* ignore */ }
  }
  try {
    const { pushSharedSetting } = await import("@/lib/settings-sync");
    return await pushSharedSetting(PERMISSIONS_KEY, map);
  } catch {
    return false;
  }
}

/** Tabs the given user may open. Admins always get everything. */
export function tabsForUser(userId: string | null | undefined, role: "admin" | "staff" | null | undefined): Set<PermissionTab> {
  if (role === "admin") return new Set(PERMISSION_TABS.map((t) => t.id));
  if (role !== "staff") return new Set();
  const grants = readMap()[userId ?? ""] ?? {};
  const explicit = PERMISSION_TABS.filter((t) => grants[t.id] === true).map((t) => t.id);
  const source = explicit.length ? explicit : DEFAULT_STAFF_TABS;
  return new Set(source);
}

export function canAccess(tab: PermissionTab, userId: string | null | undefined, role: "admin" | "staff" | null | undefined) {
  return tabsForUser(userId, role).has(tab);
}

/**
 * May the user perform a fine-grained action? Admins always can. Staff can when
 * the admin ticked it. An action whose tab is revoked never applies.
 */
export function canDo(
  action: PermissionAction,
  userId: string | null | undefined,
  role: "admin" | "staff" | null | undefined,
): boolean {
  if (role === "admin") return true;
  if (role !== "staff") return false;
  const tab = PERMISSION_ACTIONS.find((a) => a.id === action)?.tabs as PermissionTab | undefined;
  if (tab && !canAccess(tab, userId, role)) return false;
  const configured = readMap()[userId ?? ""]?.[action];
  if (configured !== undefined) return configured === true;
  return tab ? CORE_ACTIONS[tab]?.includes(action) === true : false;
}

/**
 * Reactive hook for canDo().
 *
 * The role comes from the shared role cache (the same one useRole feeds), so
 * ten permission hooks on one page mean one `user_roles` query in total, not
 * ten — and a flaky response can never blank a page, because the cache falls
 * back to the last known role.
 */
export function useCanDo(action: PermissionAction): boolean | null {
  const { user } = useSession();
  usePermissionMap(); // re-render when admin grants change
  const { role, loading } = useRole(user?.id);
  if (loading) return null; // still loading
  return canDo(action, user?.id, role);
}

/** Pull the shared permission map down (called on app boot and when back online). */
export async function pullPermissions() {
  if (typeof window === "undefined") return;
  try {
    const { pullSharedSettings } = await import("@/lib/settings-sync");
    await pullSharedSettings();
  } catch { /* offline — cached grants apply */ }
}

/** Watch the permission map for changes (sync, another tab, admin edit). */
export function usePermissionMap(): PermissionMap {
  const [map, setMap] = useState<PermissionMap>(readMap);

  useEffect(() => {
    const refresh = () => setMap(readMap());
    window.addEventListener(SETTINGS_EVENT, refresh);
    void pullPermissions().then(refresh);
    const unsub = subscribeSync(() => {
      // after a sync completes the fresh grants may have landed
      refresh();
    });
    return () => {
      window.removeEventListener(SETTINGS_EVENT, refresh);
      unsub();
    };
  }, []);

  return map;
}

/**
 * Reactive canAccess for the current signed-in user, on the shared role cache.
 * A transient failure keeps the last known role instead of flashing
 * "Access restricted", and the query runs once per sign-in, not per tab.
 */
export function useCanAccess(tab: PermissionTab): boolean | null {
  const { user } = useSession();
  usePermissionMap(); // re-render when admin grants change
  const { role, loading } = useRole(user?.id);
  if (loading) return null; // still loading
  return canAccess(tab, user?.id, role);
}
