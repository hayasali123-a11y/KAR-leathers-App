/**
 * Render check: the ledger day-detail dialog must offer delete actions on
 * token rows (real + virtual) and the deletes must issue the right database
 * writes — the whole bill for a pure legacy service bill, only the service
 * line for a mixed bill (the goods on it keep their money).
 *
 * Mounting follows the proven pattern of ledger-render-check.tsx: extract the
 * page source, re-export the inner Ledger component, mount it in happy-dom.
 */
import { mock } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync } from "node:fs";

// ---------- fixtures (the ledger opens on Today, so the day IS today) ----------
const pad2 = (n: number) => String(n).padStart(2, "0");
const now = new Date();
const DAY = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
const MONTH = now.toLocaleDateString("en-IN", { month: "short" });

const realToken = { id: "tok1", day: DAY, seq: 1, token_no: "1", service: "Consulting", amount: 100, quantity: 1, payment_method: "cash", created_at: `${DAY}T09:00:00.000Z`, customer_name: "Arun", item_id: null };
const virtualPure = { id: "virtual-saleA-Consulting-1", sale_id: "saleA", day: DAY, seq: 2, token_no: "2", service: "Consulting", amount: 100, quantity: 1, payment_method: "cash", created_at: `${DAY}T10:00:00.000Z`, customer_name: "Priya", item_id: null, virtual: true };
const virtualMixed = { id: "virtual-saleB-Water bottle-2", sale_id: "saleB", day: DAY, seq: 3, token_no: "3", service: "Water bottle", amount: 20, quantity: 1, payment_method: "upi", created_at: `${DAY}T11:00:00.000Z`, customer_name: "Kiran", item_id: null, virtual: true };
const pureSale = { id: "saleA", total: 100, subtotal: 100, discount: 0, payment_method: "cash", created_at: `${DAY}T10:00:00.000Z`, customer_name: "Priya" };
const mixedSale = { id: "saleB", total: 420, subtotal: 440, discount: 20, payment_method: "upi", created_at: `${DAY}T11:00:00.000Z`, customer_name: "Kiran" };
const saleAItems = [
  { id: "li0", sale_id: "saleA", name: "Consulting", quantity: 1, unit_price: 100, line_total: 100, item_id: null },
];
// NOTE: saleA is the pure Consulting bill (no sale_items beyond the service
// line) — its virtual token delete must remove the whole bill. saleB is the
// mixed bill whose Water-bottle line is deleted as a virtual token while the
// Paracetamol line must stay.
const saleBItems = [
  { id: "li1", sale_id: "saleB", name: "Water bottle", quantity: 1, unit_price: 20, line_total: 20, item_id: "inv-wb" },
  { id: "li2", sale_id: "saleB", name: "Paracetamol", quantity: 2, unit_price: 210, line_total: 420, item_id: "inv-par" },
];

// Bank-side fixtures: one UPI sale, one bank-transfer token and one UPI expense,
// so the day dialog's bank-closing sections have something to total and delete.
const upiSale = { id: "saleC", total: 500, subtotal: 500, discount: 0, payment_method: "upi", created_at: `${DAY}T12:00:00.000Z`, customer_name: "Deepa" };
const bankToken = { id: "tok2", day: DAY, seq: 4, token_no: "4", service: "Consulting", amount: 100, quantity: 1, payment_method: "bank", created_at: `${DAY}T12:30:00.000Z`, customer_name: "Naveen", item_id: null };
const upiExpense = { id: "exp1", kind: "expense", description: "UPI to supplier", amount: 250, payment_method: "upi", entry_date: DAY, category: "Stock", vendor: null, notes: null, created_by: "u1" };
const saleCItems = [
  { id: "li3", sale_id: "saleC", name: "Paracetamol", quantity: 2, unit_price: 250, line_total: 500, item_id: "inv-par" },
];

const TABLES: Record<string, unknown[]> = {
  sales: [pureSale, mixedSale, upiSale],
  tokens: [realToken, bankToken],
  sale_items: [...saleAItems, ...saleBItems, ...saleCItems],
  expenses: [upiExpense],
  day_closes: [],
  customers: [],
  inventory_items: [],
  stock_movements: [],
};
const writes: { kind: string; table?: string; payload?: any; match?: any }[] = [];

const builder = (table: string) => {
  const api: Record<string, unknown> = {};
  // Filters are collected and applied on await, like the real PostgREST —
  // loadSaleLines() relies on .in("sale_id", …) scoping.
  const filters: ((row: any) => boolean)[] = [];
  for (const m of ["select", "gte", "lte", "lt", "gt", "order", "limit", "range", "single", "maybeSingle", "upsert", "insert", "update", "delete"]) {
    api[m] = () => api;
  }
  (api as any).eq = (col: string, val: unknown) => { filters.push((r) => r[col] === val); return api; };
  (api as any).in = (col: string, vals: unknown[]) => { filters.push((r) => vals.includes(r[col])); return api; };
  api.then = (resolve: (v: unknown) => unknown) => {
    const rows = (TABLES[table] ?? []).filter((r) => filters.every((f) => f(r)));
    return Promise.resolve(resolve({ data: rows, error: null }));
  };
  return api;
};
mock.module("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => builder(table),
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "u1", email: "a@b.c" } } }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      getUser: async () => ({ data: { user: { id: "u1" } }, error: null }),
      signOut: async () => ({ error: null }),
    },
    channel: () => ({ on: () => ({ on: () => ({ subscribe: () => {} }) }), subscribe: () => ({}) }),
    removeChannel: () => {},
    rpc: async () => ({ data: [], error: null }),
  },
}));
mock.module("@/lib/auth-hooks", () => ({
  useSession: () => ({ user: { id: "u1" }, session: { user: { id: "u1" } }, loading: false }),
  useRole: () => ({ isAdmin: true, loading: false }),
}));
mock.module("@/lib/permissions", () => ({
  PERMISSIONS_KEY: "cds.staff.permissions.v1",
  PERMISSION_TABS: [{ id: "ledger", label: "Ledger" }],
  PERMISSION_ACTIONS: [],
  DEFAULT_STAFF_TABS: [],
  actionEnabledByDefault: () => true,
  getPermissionMap: () => ({}),
  savePermissionMap: async () => true,
  tabsForUser: () => new Set(["ledger"]),
  canAccess: () => true,
  canDo: () => true,
  useCanDo: () => true,
  pullPermissions: async () => undefined,
  usePermissionMap: () => ({}),
  useCanAccess: () => true,
}));
mock.module("@/lib/settings-sync", () => ({
  SETTING_KEYS: {}, SHARED_KEYS: [], SETTINGS_EVENT: "cds:settings",
  notifySettingsChanged: () => undefined,
  pullSharedSettings: async () => true,
  pushSharedSetting: async () => undefined,
  hashPin: async (p: string) => p,
  setDayClosePin: async () => undefined,
  dayClosePinEnabled: () => false,
  verifyDayClosePin: async () => true,
}));
const emptyList = async () => [];
mock.module("@/lib/offline/db", () => ({
  db: () => ({}), cachePut: async () => undefined, cacheGet: emptyList, cacheClear: async () => undefined,
  cacheDeleteRows: async () => undefined, outboxAdd: async () => undefined, outboxAll: emptyList,
  outboxDelete: async () => undefined, outboxUpdate: async () => undefined, outboxCount: async () => 0,
  wipeLocal: async () => undefined,
}));
mock.module("@/lib/offline/sync", () => ({
  getSyncState: () => ({ online: true, pending: 0, syncing: false }),
  subscribeSync: (l: (s: unknown) => void) => { l({ online: true, pending: 0, syncing: false }); return () => undefined; },
  refreshPending: async () => undefined,
  stripUnknownColumn: () => null,
  flushOutbox: async () => undefined,
  writeOrQueue: async (op: any) => { writes.push(op); return true; },
  updateOneOrQueue: async (_t: string, _id: string, patch: any) => ({ ok: true, queued: false, row: patch }),
  invalidateCache: () => undefined,
  refreshLive: async () => undefined,
  readCached: async <T,>(_table: string, fetcher: () => Promise<{ data: T[] | null }>) => (await fetcher()).data ?? ([] as T[]),
  installSyncEngine: () => () => undefined,
}));
mock.module("sonner", () => {
  const toast = Object.assign(() => undefined, { success: () => undefined, error: () => undefined, warning: () => undefined, info: () => undefined, message: () => undefined, loading: () => undefined, dismiss: () => undefined });
  return { toast, Toaster: () => null };
});
mock.module("@/components/confirm-provider", () => ({ appConfirm: async () => true, appPrompt: async () => null }));
mock.module("@/components/ui/tabs", () => {
  const React = require("react");
  const Ctx = React.createContext<{ value: string; setValue: (v: string) => void }>({ value: "", setValue: () => undefined });
  const Tabs = (p: { value: string; onValueChange: (v: string) => void; children: React.ReactNode }) =>
    React.createElement(Ctx.Provider, { value: { value: p.value, setValue: p.onValueChange } }, p.children);
  const TabsList = (p: { children: React.ReactNode }) => React.createElement("div", { role: "tablist" }, p.children);
  const TabsTrigger = (p: { value: string; children: React.ReactNode }) =>
    React.createElement(Ctx.Consumer, null, (c: { value: string; setValue: (v: string) => void }) =>
      React.createElement("button", { role: "tab", "data-state": c.value === p.value ? "active" : "inactive", onClick: () => c.setValue(p.value) }, p.children));
  const TabsContent = (p: { value: string; children: React.ReactNode; className?: string }) =>
    React.createElement(Ctx.Consumer, null, (c: { value: string }) =>
      React.createElement("div", { role: "tabpanel", "data-state": c.value === p.value ? "active" : "inactive", className: p.className, hidden: c.value !== p.value }, c.value === p.value ? p.children : null));
  return { Tabs, TabsList, TabsTrigger, TabsContent };
});
mock.module("@/components/ui/dialog", () => {
  const React = require("react");
  const Ctx = React.createContext<{ open: boolean }>({ open: false });
  const Root = (p: { open: boolean; onOpenChange?: (v: boolean) => void; children: React.ReactNode }) =>
    p.open ? React.createElement(Ctx.Provider, { value: { open: true } }, React.createElement("div", { "data-testid": "dialog-root" }, p.children)) : null;
  const Portal = (p: { children: React.ReactNode }) => React.createElement(React.Fragment, null, p.children);
  const Overlay = () => null;
  const Content = (p: { children: React.ReactNode; className?: string }) =>
    React.createElement(Ctx.Consumer, null, (c: { open: boolean }) => (c.open ? React.createElement("div", { role: "dialog" }, p.children) : null));
  const Header = (p: { children: React.ReactNode }) => React.createElement("div", null, p.children);
  const Footer = (p: { children: React.ReactNode }) => React.createElement("div", null, p.children);
  const Title = (p: { children: React.ReactNode }) => React.createElement("h2", null, p.children);
  const Description = (p: { children: React.ReactNode }) => React.createElement("p", null, p.children);
  const Close = (p: { children: React.ReactNode; asChild?: boolean }) => (p.asChild && React.isValidElement(p.children) ? p.children : React.createElement("button", null, p.children));
  const Trigger = (p: { children: React.ReactNode; asChild?: boolean }) => (p.asChild && React.isValidElement(p.children) ? p.children : React.createElement("button", null, p.children));
  const ScrollArea = (p: { children: React.ReactNode; className?: string }) => React.createElement("div", { className: p.className }, p.children);
  return { Dialog: Root, DialogPortal: Portal, DialogOverlay: Overlay, DialogContent: Content, DialogHeader: Header, DialogFooter: Footer, DialogTitle: Title, DialogDescription: Description, DialogClose: Close, DialogTrigger: Trigger, DialogScrollArea: ScrollArea };
});

// ---------- mount (same pattern as ledger-render-check.tsx) ----------
const source = readFileSync("src/routes/_authenticated/ledger.tsx", "utf8");
const pagePath = ".verify/_ledger-page.tsx";
await Bun.write(pagePath, `${source}\nexport { Ledger, CloseDayDialog };\n`);
const page = await import(`../${pagePath}`);
const { createRoot } = await import("react-dom/client");
const React = (await import("react")).default;

const win = new Window({ url: "http://localhost/", width: 1400, height: 1000 });
const g = globalThis as Record<string, unknown>;
for (const key of [
  "window", "document", "navigator", "location", "history", "localStorage", "sessionStorage",
  "HTMLElement", "HTMLInputElement", "Element", "Node", "Text", "Event", "CustomEvent",
  "KeyboardEvent", "MouseEvent", "PointerEvent", "MutationObserver", "getComputedStyle",
  "requestAnimationFrame", "cancelAnimationFrame", "DOMRect", "NodeFilter", "SVGElement",
  "DocumentFragment", "ShadowRoot", "HTMLDivElement", "HTMLSpanElement", "HTMLButtonElement", "HTMLTableElement",
  "ResizeObserver", "IntersectionObserver", "matchMedia", "CSS", "Range", "AbortController", "Blob",
]) {
  const value = (win as unknown as Record<string, unknown>)[key];
  if (value !== undefined) g[key] = typeof value === "function" ? (value as () => unknown).bind(win) : value;
}
g.IS_REACT_ACT_ENVIRONMENT = false;
const doc = win.document;

const settle = (ms: number) => new Promise((r) => setTimeout(r, ms));
const press = (el: Element) => {
  for (const type of ["mousedown", "mouseup", "click"]) {
    el.dispatchEvent(new win.MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
  }
};
const waitFor = async (name: string, probe: () => boolean | null, ms = 6000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (probe()) return true;
    await settle(100);
  }
  return false;
};

let pass = 0, fail = 0;
const ok = (cond: boolean, name: string, detail = "") => {
  if (cond) { pass++; console.log(`  ok  ${name}`); }
  else { fail++; console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`); }
};
const text = () => doc.body.textContent ?? "";
const buttons = () => [...doc.querySelectorAll("button")];

const host = doc.createElement("div");
doc.body.appendChild(host);
createRoot(host).render(React.createElement(page.Ledger));
await settle(800);

// Widen to This month so the fixture day is visible, then open the Day book tab.
const thisMonth = buttons().find((b) => (b.textContent ?? "").trim() === "This month");
ok(!!thisMonth, "period picker shows This month");
if (thisMonth) { press(thisMonth); await settle(500); }

const dayBookTab = [...doc.querySelectorAll('[role="tab"]')].find((el) => (el.textContent ?? "").includes("Day book"));
ok(!!dayBookTab, "Day book tab exists");
if (dayBookTab) { press(dayBookTab); await settle(600); }

// Open the day-detail dialog by pressing the fixture day's row.
const dayCell = [...doc.querySelectorAll("td, button, div")].find((el) => (el.textContent ?? "").includes(MONTH) && (el.closest("tr") ?? el) && text().includes("Bills"));
const rowEl = [...doc.querySelectorAll("tr")].find((tr) => (tr.textContent ?? "").length > 10 && (tr.textContent ?? "").includes(MONTH));
ok(!!rowEl, `day book row for the fixture day renders`);
if (rowEl) {
  press(rowEl.querySelector("td") ?? rowEl);
  await settle(600);
}

ok(text().includes("Tokens issued"), "day dialog lists the tokens section");
ok(text().includes("Arun"), "real token row is visible");
ok(text().includes("Priya") && text().includes("Kiran"), "virtual token rows are visible");

const delButtons = () => buttons().filter((b) => b.getAttribute("aria-label") === "Delete token");
ok(delButtons().length === 4, `each of the 4 token rows has a delete button (got ${delButtons().length})`);
ok(buttons().some((b) => b.getAttribute("aria-label") === "Delete sale"), "POS sale rows keep their delete button");

// --- bank closing, totalled at its own sections, with deletes on every row ---
ok(text().includes("Bank closing · by section"), "day dialog has the bank-closing section");
for (const label of ["UPI", "Bank transfer", "Card"]) {
  ok(text().includes(label), `bank closing breaks out a ${label} section`);
}
ok(text().includes("Deepa") && text().includes("Naveen") && text().includes("UPI to supplier"),
  "bank section lists the UPI sale, the bank-transfer token and the UPI expense");

const bankDelete = (label: string) => buttons().find((b) => b.getAttribute("aria-label") === label);
// Several bank lines share a delete label (every UPI token, every UPI bill), so
// the row is picked by the name it shows rather than by position.
const bankDeleteIn = (label: string, name: string) =>
  buttons().find((b) => b.getAttribute("aria-label") === label && (b.parentElement?.parentElement?.textContent ?? "").includes(name));
ok(!!bankDelete("Delete bank sale"), "bank sale row offers a delete");
ok(!!bankDelete("Delete bank token"), "bank token row offers a delete");
ok(!!bankDelete("Delete bank entry"), "bank expense row offers a delete");
ok(!!bankDelete("Edit bank entry"), "bank expense row offers an edit");
ok(!!bankDeleteIn("Delete bank token", "Naveen"), "the bank-transfer token row carries its own delete");

// --- delete a bank expense: the expenses row goes, nothing else ---
writes.length = 0;
press(bankDelete("Delete bank entry")!);
await settle(400);
ok(writes.some((w) => w.kind === "delete" && w.table === "expenses" && w.match?.id === "exp1"),
  "bank expense delete issues an expenses delete", JSON.stringify(writes));

// --- delete a bank transfer token: the tokens row goes ---
writes.length = 0;
const bankTokenBtn = bankDeleteIn("Delete bank token", "Naveen")!;
ok(!!bankTokenBtn?.isConnected, "bank transfer token delete button found in Naveen's row");
press(bankTokenBtn);
await settle(400);
ok(writes.some((w) => w.kind === "delete" && w.table === "tokens" && w.match?.id === "tok2"),
  "bank token delete issues a tokens delete", JSON.stringify(writes));

// --- delete a UPI bill: the bill and its items go ---
writes.length = 0;
press(bankDeleteIn("Delete bank sale", "Deepa")!);
await settle(400);
ok(writes.some((w) => w.kind === "delete" && w.table === "sales" && w.match?.id === "saleC"),
  "bank sale delete issues a sales delete", JSON.stringify(writes));
ok(writes.some((w) => w.kind === "delete" && w.table === "sale_items" && w.match?.sale_id === "saleC"),
  "bank sale delete removes its items");
ok(writes.some((w) => w.kind === "insert" && w.table === "stock_movements"),
  "bank sale delete returns the sold stock to inventory", JSON.stringify(writes));

// --- delete the REAL token ---
writes.length = 0;
press(delButtons()[0]!);
await settle(400);
ok(writes.some((w) => w.kind === "delete" && w.table === "tokens" && w.match?.id === "tok1"), "real token issues a tokens delete");

// --- delete the PURE virtual token: the whole legacy bill goes ---
// Virtual tokens render newest-first, so pick buttons by the row's customer,
// not by index.
const tokenDeleteInRow = (name: string) =>
  delButtons().find((b) => b.closest("div")?.parentElement?.textContent?.includes(name) ?? false)
  ?? delButtons().find((b) => (b.closest(".flex.items-center.justify-between")?.textContent ?? "").includes(name));

writes.length = 0;
const pureBtn = tokenDeleteInRow("Priya")!;
ok(!!pureBtn?.isConnected, "pure bill delete button found in Priya's row");
press(pureBtn);
await settle(400);
ok(writes.some((w) => w.kind === "delete" && w.table === "sales" && w.match?.id === "saleA"), "pure service bill delete removes the whole bill", JSON.stringify(writes));
ok(writes.some((w) => w.kind === "delete" && w.table === "sale_items" && w.match?.sale_id === "saleA"), "pure service bill delete removes its items");

// --- delete the MIXED virtual token: only the service line goes ---
writes.length = 0;
const mixedBtn = tokenDeleteInRow("Kiran")!;
ok(!!mixedBtn?.isConnected, "mixed bill delete button found in Kiran's row");
press(mixedBtn);
await settle(400);
ok(writes.some((w) => w.kind === "delete" && w.table === "sale_items" && w.match?.id === "li1"), "mixed bill delete removes only the service line (Water bottle)", JSON.stringify(writes));
ok(!writes.some((w) => w.kind === "delete" && w.table === "sale_items" && w.match?.id === "li2"), "mixed bill delete keeps the other lines (Paracetamol)");
ok(writes.some((w) => w.kind === "update" && w.table === "sales" && Math.round(Number(w.payload?.total)) === 400), "mixed bill total recomputed to the remainder (₹400, bill discount kept)", JSON.stringify(writes));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
