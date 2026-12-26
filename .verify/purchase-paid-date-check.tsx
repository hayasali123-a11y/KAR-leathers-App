/**
 * Headless check for the purchase payment-date flow:
 *   1. the Pay dialog offers a Payment date input that defaults to today,
 *   2. typing a chosen date and recording the payment calls the RPC with that
 *      date and marks the row paid with the chosen paid_at,
 *   3. when an outdated 4-arg RPC stamps paid_at as "now", the app corrects it
 *      to the chosen date with one direct update,
 *   4. the direct-write fallback path stores the same chosen date,
 *   5. RPC business errors (overpayment) surface instead of silently falling
 *      through to a direct write,
 *   6. the purchase row shows the payment date, and the edit dialog on a fully
 *      paid purchase shows and changes it without touching the bill date.
 */
import { mock } from "bun:test";
import { Window } from "happy-dom";

// ---------- fixtures ----------
const TODAY = new Date();
const todayDay = `${TODAY.getFullYear()}-${String(TODAY.getMonth() + 1).padStart(2, "0")}-${String(TODAY.getDate()).padStart(2, "0")}`;

let rpcCalls: Record<string, unknown>[] = [];
let rpcError: { message: string } | null = null;
let rpcRow: Record<string, unknown> | null = null;
let updated: { patch: Record<string, unknown>; id: string }[] = [];
let writes: { kind: string; table: string; payload: Record<string, unknown>; match?: Record<string, unknown> }[] = [];

const mkPurchase = (over: Record<string, unknown> = {}) => ({
  id: "p1", kind: "purchase", description: "Herbal stock refill", amount: 1000,
  category: "Stock / Inventory", vendor: "Green Suppliers", notes: null,
  entry_date: "2026-09-20", payment_method: "cash", payment_status: "pending",
  paid_at: null, amount_paid: 0, received: false, created_by: "u1", created_at: "2026-09-20T10:00:00.000Z",
  ...over,
});
const mkRows = () => [
  mkPurchase(),
  mkPurchase({ id: "p2", description: "Fully paid old bill", amount: 400, amount_paid: 400, payment_status: "paid", paid_at: "2026-09-18T12:00:00.000Z", entry_date: "2026-09-15", payment_method: "upi" }),
];
const TABLES: Record<string, unknown[]> = { expenses: mkRows(), purchase_payments: [], inventory_items: [] };
const iso = (d: string, h = 12) => new Date(`${d}T${String(h).padStart(2, "0")}:00:00`).toISOString();

// ---------- mocks ----------
const builder = (table: string) => {
  const api: Record<string, unknown> = {};
  for (const method of ["select", "gte", "lte", "lt", "gt", "order", "limit", "eq", "in", "range", "single", "maybeSingle", "upsert", "insert", "update", "delete"]) {
    api[method] = () => api;
  }
  api.then = (resolve: (value: unknown) => unknown) => Promise.resolve(resolve({ data: TABLES[table] ?? [], error: null }));
  return api;
};
mock.module("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => builder(table),
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "u1", email: "shop@test.local" } } }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      getUser: async () => ({ data: { user: { id: "u1" } }, error: null }),
      signOut: async () => ({ error: null }),
    },
    channel: () => ({ on: () => ({ on: () => ({ subscribe: () => {} }) }), subscribe: () => {} }),
    removeChannel: () => {},
    rpc: async (_fn: string, args: Record<string, unknown>) => {
      rpcCalls.push(args);
      if (rpcError) return { data: null, error: rpcError };
      return { data: rpcRow, error: null };
    },
  },
}));
mock.module("@/lib/auth-hooks", () => ({
  useSession: () => ({ user: { id: "u1" }, session: { user: { id: "u1" } }, loading: false }),
  useRole: () => ({ isAdmin: true, loading: false }),
}));
mock.module("@/lib/permissions", () => ({
  PERMISSIONS_KEY: "cds.staff.permissions.v1",
  PERMISSION_TABS: [{ id: "purchase", label: "Purchase" }],
  PERMISSION_ACTIONS: [],
  DEFAULT_STAFF_TABS: [],
  actionEnabledByDefault: () => true,
  getPermissionMap: () => ({}),
  savePermissionMap: async () => true,
  tabsForUser: () => new Set(["purchase"]),
  canAccess: () => true,
  canDo: () => true,
  useCanDo: () => true,
  pullPermissions: async () => undefined,
  usePermissionMap: () => ({}),
  useCanAccess: () => true,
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
  subscribeSync: (listener: (s: unknown) => void) => { listener({ online: true, pending: 0, syncing: false }); return () => undefined; },
  refreshPending: async () => undefined,
  stripUnknownColumn: () => null,
  flushOutbox: async () => undefined,
  writeOrQueue: async (op: { kind: string; table: string; payload: Record<string, unknown>; match?: Record<string, unknown> }) => {
    writes.push(op);
    return true;
  },
  updateOneOrQueue: async (_t: string, id: string, patch: Record<string, unknown>) => {
    updated.push({ id, patch });
    return { ok: true, queued: false, row: { id, ...(patch as object) } };
  },
  invalidateCache: () => undefined,
  refreshLive: async () => undefined,
  readCached: async <T,>(_table: string, fetcher: () => Promise<{ data: T[] | null }>) => (await fetcher()).data ?? ([] as T[]),
  installSyncEngine: () => () => undefined,
}));
mock.module("sonner", () => {
  const toast = Object.assign(() => undefined, { success: () => undefined, error: () => undefined, warning: () => undefined, info: () => undefined, message: () => undefined });
  return { toast, Toaster: () => null };
});
mock.module("@/components/confirm-provider", () => ({ appConfirm: async () => true, appPrompt: async () => null }));
mock.module("@/components/ui/tabs", () => {
  const React = require("react");
  const TabsCtx = React.createContext<{ value: string; setValue: (v: string) => void }>({ value: "", setValue: () => undefined });
  const Tabs = (props: { value: string; onValueChange: (v: string) => void; children: React.ReactNode }) => (
    React.createElement(TabsCtx.Provider, { value: { value: props.value, setValue: props.onValueChange } }, props.children)
  );
  const TabsList = (props: { children: React.ReactNode }) => React.createElement("div", { role: "tablist" }, props.children);
  const TabsTrigger = (props: { value: string; children: React.ReactNode }) =>
    React.createElement(TabsCtx.Consumer, null, (ctx: { value: string; setValue: (v: string) => void }) =>
      React.createElement("button", { role: "tab", "data-state": ctx.value === props.value ? "active" : "inactive", onClick: () => ctx.setValue(props.value) }, props.children));
  const TabsContent = (props: { value: string; children: React.ReactNode; className?: string }) =>
    React.createElement(TabsCtx.Consumer, null, (ctx: { value: string }) =>
      React.createElement("div", { role: "tabpanel", "data-state": ctx.value === props.value ? "active" : "inactive", className: props.className, hidden: ctx.value !== props.value },
        ctx.value === props.value ? props.children : null));
  return { Tabs, TabsList, TabsTrigger, TabsContent };
});
mock.module("@/components/ui/dialog", () => {
  const React = require("react");
  const Ctx = React.createContext<{ open: boolean }>({ open: false });
  const Root = (props: { open: boolean; onOpenChange?: (v: boolean) => void; children: React.ReactNode }) => {
    if (!props.open) return null;
    return React.createElement(Ctx.Provider, { value: { open: true } }, React.createElement("div", { "data-testid": "dialog-root" }, props.children));
  };
  const Portal = (props: { children: React.ReactNode }) => React.createElement(React.Fragment, null, props.children);
  const Overlay = () => null;
  const Content = (props: { children: React.ReactNode; className?: string }) =>
    React.createElement(Ctx.Consumer, null, (ctx: { open: boolean }) => ctx.open ? React.createElement("div", { role: "dialog" }, props.children) : null);
  const Header = (props: { children: React.ReactNode }) => React.createElement("div", null, props.children);
  const Footer = (props: { children: React.ReactNode }) => React.createElement("div", null, props.children);
  const Title = (props: { children: React.ReactNode }) => React.createElement("h2", null, props.children);
  const Description = (props: { children: React.ReactNode }) => React.createElement("p", null, props.children);
  const Close = (props: { children: React.ReactNode; asChild?: boolean }) => props.asChild && React.isValidElement(props.children) ? props.children : React.createElement("button", null, props.children);
  const Trigger = (props: { children: React.ReactNode; asChild?: boolean }) => props.asChild && React.isValidElement(props.children) ? props.children : React.createElement("button", null, props.children);
  const ScrollArea = (props: { children: React.ReactNode; className?: string }) => React.createElement("div", { className: props.className }, props.children);
  return { Dialog: Root, DialogPortal: Portal, DialogOverlay: Overlay, DialogContent: Content, DialogHeader: Header, DialogFooter: Footer, DialogTitle: Title, DialogDescription: Description, DialogClose: Close, DialogTrigger: Trigger, DialogScrollArea: ScrollArea };
});

// ---------- the real page ----------
const source = await Bun.file("src/routes/_authenticated/purchase.tsx").text();
const pagePath = ".verify/_purchase-page.tsx";
await Bun.write(pagePath, `${source}\nexport { PurchasePage, PurchaseDialog, PayDialog };\n`);
const page = await import(`../${pagePath}`);
const { createRoot } = await import("react-dom/client");
const React = (await import("react")).default;

let renderCrash: unknown = null;
const origError = console.error;
console.error = (...args: unknown[]) => {
  const first = String(args[0] ?? "");
  if (/Uncaught|Error:/.test(first) && !renderCrash) renderCrash = args.length === 1 ? args[0] : args[1] ?? args[0];
  origError(...args);
};

// ---------- DOM ----------
let doc: Document;
let win: Window;
const useDom = () => {
  win = new Window({ url: "http://localhost/", width: 1400, height: 1000 });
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
  doc = win.document;
  return win;
};

// ---------- assertions & helpers ----------
let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (ok) console.log("ok   ", name);
  else { console.error("FAIL ", name, detail ? `\n       ${detail}` : ""); failed = 1; }
};
const settle = async (ms = 200) => { for (let i = 0; i < 16; i++) await new Promise((r) => setTimeout(r, ms / 16)); };
const waitFor = async <T,>(what: string, read: () => T | null | undefined, timeoutMs = 5000): Promise<T> => {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value as T;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await settle(100);
  }
};
const press = (el: Element) => {
  for (const type of ["mousedown", "mouseup", "click"]) {
    el.dispatchEvent(new win.MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
  }
};
const clickButton = async (label: string) => {
  const button = [...doc.querySelectorAll("button")].find((el) => (el.textContent ?? "").trim() === label);
  if (!button) throw new Error(`button not found: ${label}`);
  press(button);
  await settle(400);
};
/** happy-dom never lets synthetic input events reach React's onChange, so drive the fiber handler directly. */
const typeInto = (el: Element, value: string) => {
  const fiberKey = Object.keys(el).find((k) => k.startsWith("__reactFiber$"));
  const fiber = fiberKey ? (el as any)[fiberKey] : null;
  const props = fiber?.memoizedProps ?? fiber?.return?.memoizedProps;
  if (!props?.onChange) throw new Error("input has no React onChange");
  (el as any)._valueTracker?.setValue?.((el as any).value);
  (el as any).value = value;
  props.onChange({ target: el, currentTarget: el, bubbles: true, type: "change" });
};
const bodyText = () => (doc.body.textContent ?? "").replace(/\s+/g, " ");

interface Setup { reset: (over?: { rpcRowPaidAtNow?: boolean }) => Promise<void>; }
async function mountFresh(opts: { rpcRowPaidAtNow?: boolean } = {}): Promise<void> {
  rpcCalls = []; rpcError = null; updated = []; writes = [];
  rpcRow = mkPurchase({ id: "p1", amount_paid: 1000, payment_status: "paid", paid_at: opts.rpcRowPaidAtNow ? new Date().toISOString() : iso("2026-09-21") });
  TABLES.expenses = mkRows();
  useDom();
  const host = doc.createElement("div");
  doc.body.appendChild(host);
  createRoot(host).render(React.createElement(page.PurchasePage));
  await settle(700);
  check("page renders without crashing", !renderCrash, String(renderCrash).slice(0, 300));
  await waitFor("purchase rows", () => bodyText().includes("Herbal stock refill") ? true : null);
}
async function openPayDialog(): Promise<HTMLInputElement> {
  await clickButton("Pay");
  await waitFor("pay dialog", () => doc.querySelector('[role="dialog"]') ? true : null);
  const dlg = doc.querySelector('[role="dialog"]')!;
  const dateInput = dlg.querySelector('input[type="date"]') as HTMLInputElement | null;
  if (!dateInput) throw new Error("pay dialog has no date input");
  return dateInput;
}

// ---------- scenarios ----------
async function rpcHonorsChosenDate() {
  console.log("\n=== pay dialog: chosen date goes to the RPC ===");
  await mountFresh();
  const dateInput = await openPayDialog();
  check("payment date defaults to today", dateInput.value === todayDay, `value=${dateInput.value} today=${todayDay}`);
  typeInto(dateInput, "2026-09-21");
  await settle(100);
  await clickButton("Record payment");
  await settle(500);
  check("payment recorded through the RPC once", rpcCalls.length === 1, `rpcCalls=${rpcCalls.length}`);
  check("RPC received the chosen date", rpcCalls[0]?.p_paid_at === iso("2026-09-21"), `p_paid_at=${String(rpcCalls[0]?.p_paid_at)}`);
  check("RPC amount/method correct", rpcCalls[0]?.p_amount === 1000 && rpcCalls[0]?.p_method === "cash", JSON.stringify(rpcCalls[0]));
  check("no direct-write fallback ran (RPC honoured the date)", updated.length === 0, `updated=${JSON.stringify(updated)}`);
  await settle(200);
}

async function oldRpcStampIsCorrected() {
  console.log("\n=== outdated 4-arg RPC stamps now(): app corrects paid_at ===");
  await mountFresh({ rpcRowPaidAtNow: true });
  const dateInput = await openPayDialog();
  typeInto(dateInput, "2026-09-21");
  await settle(100);
  await clickButton("Record payment");
  await settle(500);
  rpcRow = null;
  TABLES.expenses = mkRows();
  check("RPC attempted once", rpcCalls.length === 1, `rpcCalls=${rpcCalls.length}`);
  const fixups = updated.filter((u) => u.patch.paid_at !== undefined && u.patch.amount_paid === undefined);
  check("exactly one paid_at correction update", fixups.length === 1 && fixups[0].patch.paid_at === iso("2026-09-21"), JSON.stringify(updated));
  check("correction did not touch amounts", fixups[0] && Object.keys(fixups[0].patch).length === 1, JSON.stringify(fixups[0]));
}

async function fallbackKeepsChosenDate() {
  console.log("\n=== direct-write fallback keeps the chosen date ===");
  await mountFresh();
  rpcError = { message: "function public.record_purchase_payment(...) does not exist" };
  const dateInput = await openPayDialog();
  typeInto(dateInput, "2026-09-22");
  await settle(100);
  await clickButton("Record payment");
  await settle(500);
  check("fallback: RPC attempted once", rpcCalls.length === 1, `rpcCalls=${rpcCalls.length}`);
  const payPatch = updated.find((u) => u.patch.amount_paid !== undefined);
  check("fallback: direct update used", !!payPatch, `updated=${JSON.stringify(updated)}`);
  check("fallback: patch stores paid amount + status", (payPatch?.patch.amount_paid as number) === 1000 && payPatch?.patch.payment_status === "paid", JSON.stringify(payPatch));
  check("fallback: patch carries chosen paid_at", payPatch?.patch.paid_at === iso("2026-09-22"), `paid_at=${String(payPatch?.patch.paid_at)}`);
  check("fallback: no extra correction needed", updated.filter((u) => u.patch.amount_paid === undefined).length === 0, JSON.stringify(updated));
  rpcError = null;
}

async function overpaymentRejected() {
  console.log("\n=== pay dialog: overpayment is rejected, not silently saved ===");
  await mountFresh();
  rpcError = { message: "Payment is greater than the balance due" };
  await openPayDialog();
  await clickButton("Record payment");
  await settle(500);
  check("business error: no direct-write bypass", updated.length === 0, `updated=${JSON.stringify(updated)}`);
  rpcError = null;
}

async function rowDisplayAndEditDialog() {
  console.log("\n=== row display + edit dialog payment date ===");
  rpcCalls = []; rpcError = null; updated = []; writes = [];
  rpcRow = null;
  TABLES.expenses = mkRows();
  useDom();
  const host = doc.createElement("div");
  doc.body.appendChild(host);
  createRoot(host).render(React.createElement(page.PurchasePage));
  await settle(700);
  await waitFor("purchase rows", () => bodyText().includes("Fully paid old bill") ? true : null);

  const text = bodyText();
  check("paid purchase row shows its payment date", text.includes("Paid · UPI") && text.includes("18 Sep"), text.slice(0, 400));

  const editButtons = [...doc.querySelectorAll('button[aria-label="Edit"]')];
  check("edit buttons present for purchases", editButtons.length >= 2, `count=${editButtons.length}`);
  press(editButtons[editButtons.length - 1]);
  await waitFor("edit dialog", () => doc.querySelector('[role="dialog"]') ? true : null);
  const dlg = doc.querySelector('[role="dialog"]')!;
  const title = dlg.querySelector("h2")?.textContent ?? "";
  check("edit dialog open for the paid purchase", title.includes("Edit purchase"), title);

  const dateInputs = [...dlg.querySelectorAll('input[type="date"]')] as HTMLInputElement[];
  check("edit dialog has two date fields (bill date + payment date)", dateInputs.length === 2, `count=${dateInputs.length}`);
  const paymentInput = dateInputs[1];
  check("payment date prefilled from paid_at", paymentInput?.value === "2026-09-18", `value=${paymentInput?.value}`);
  typeInto(paymentInput, "2026-09-17");
  await settle(100);
  writes = [];
  await clickButton("Save changes");
  await settle(500);
  const write = writes.find((w) => w.kind === "update" && (w.match?.id as string) === "p2");
  const patch = write?.payload;
  check("edit dialog saved the changed payment date", patch?.paid_at === iso("2026-09-17"), JSON.stringify(writes));
  check("edit dialog did not change the bill date", patch?.entry_date === "2026-09-15", JSON.stringify(patch?.entry_date));
  check("edit dialog did not alter amount or paid amount", (patch?.amount as number) === 400 && (patch?.amount_paid as number) === 400, JSON.stringify(patch));
  check("edit dialog kept the purchase kind", patch?.kind === "purchase", JSON.stringify(patch?.kind));
}

async function runAll() {
  await rpcHonorsChosenDate();
  await oldRpcStampIsCorrected();
  await fallbackKeepsChosenDate();
  await overpaymentRejected();
  await rowDisplayAndEditDialog();
}

try {
  await runAll();
} catch (e) {
  console.error("HARNESS ERROR", e);
  failed = 1;
} finally {
  console.log(failed ? "\nRESULT: FAIL" : "\nRESULT: PASS");
  process.exit(failed);
}
