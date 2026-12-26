/**
 * Headless render check for the ledger day book, day-close cards and the close
 * dialog. It mounts the real Ledger route component (plus the real
 * CloseDayDialog) in happy-dom against fixed September data, then reads the
 * rendered DOM to confirm that:
 *   1. every day shows its closing cash and closing bank as two separate figures,
 *   2. the next day opens on exactly those two figures — in the day book, on the
 *      close cards and in the close dialog,
 *   3. a counted drawer (short or in excess of the expected figure) is what
 *      carries forward, so nothing gets distorted by combining cash and bank.
 */
import { mock } from "bun:test";
import { Window } from "happy-dom";

// ---------- fixtures shared by both scenarios ----------
const NOW = new Date();
const MONTH_KEY = `${NOW.getFullYear()}-${String(NOW.getMonth() + 1).padStart(2, "0")}`;
const day = (d: number) => `${MONTH_KEY}-${String(d).padStart(2, "0")}`;
const sales: Record<string, { cash: number; bank: number }> = {
  [day(10)]: { cash: 1200, bank: 800 },
  [day(11)]: { cash: 900, bank: 1500 },
  [day(12)]: { cash: 500, bank: 500 },
  [day(13)]: { cash: 1100, bank: 700 },
  [day(14)]: { cash: 700, bank: 900 },
};
const expenses: Record<string, { amount: number; method: string }> = {
  [day(10)]: { amount: 200, method: "cash" },
  [day(12)]: { amount: 300, method: "cash" },
  [day(13)]: { amount: 400, method: "upi" },
};

const salesRows = Object.entries(sales).flatMap(([d, v], i) => [
  { id: `s${i}a`, total: v.cash, payment_method: "cash", created_at: `${d}T09:00:00.000Z`, customer_id: null, customer_name: null },
  { id: `s${i}b`, total: v.bank, payment_method: "upi", created_at: `${d}T10:00:00.000Z`, customer_id: null, customer_name: null },
]);
const expenseRows = Object.entries(expenses).map(([d, v], i) => ({
  id: `e${i}`, kind: "expense", description: "Day expense", amount: v.amount, payment_method: v.method,
  entry_date: d, category: "Misc", vendor: null, notes: null, payment_status: "paid", amount_paid: v.amount,
}));

type Pot = { openCash: number; openBank: number; closeCash: number; closeBank: number; closed: boolean };
type CloseSpec = { d: string; openCash: number; openBank: number; closeCash: number; closeBank: number; expectedDrawer: number; counted: number };

const closeRow = (c: CloseSpec) => ({
  day: c.d,
  total_sales: (sales[c.d]?.cash ?? 0) + (sales[c.d]?.bank ?? 0),
  total_expenses: expenses[c.d]?.amount ?? 0,
  cash_total: sales[c.d]?.cash ?? 0,
  digital_total: sales[c.d]?.bank ?? 0,
  bank_total: sales[c.d]?.bank ?? 0,
  opening_balance: c.openCash + c.openBank,
  closing_balance: c.closeCash + c.closeBank,
  net_total: (sales[c.d]?.cash ?? 0) + (sales[c.d]?.bank ?? 0) - (expenses[c.d]?.amount ?? 0),
  closed_at: `${c.d}T20:00:00.000Z`,
  denominations: {
    500: "", 200: "", 100: "", 50: "", 20: "", 10: "", coins: "",
    counted: c.counted, expected_drawer: c.expectedDrawer, variance: c.counted - c.expectedDrawer,
    opening_cash: c.openCash, opening_bank: c.openBank, closing_cash: c.closeCash, closing_bank: c.closeBank,
  },
});

const TABLES: Record<string, unknown[]> = {
  sales: salesRows,
  tokens: [],
  expenses: expenseRows,
  day_closes: [],
  customers: [],
  sale_items: [],
  products: [],
  stock_movements: [],
};

// ---------- mocks: a fake Supabase plus the app's own hooks ----------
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
    rpc: async () => ({ data: [], error: null }),
  },
}));
mock.module("@/lib/auth-hooks", () => ({ useSession: () => ({ user: { id: "u1" }, session: { user: { id: "u1" } }, loading: false }), useRole: () => ({ isAdmin: true, loading: false }) }));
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
  SETTING_KEYS: {},
  SHARED_KEYS: [],
  SETTINGS_EVENT: "cds:settings",
  notifySettingsChanged: () => undefined,
  pullSharedSettings: async () => true,
  pushSharedSetting: async () => undefined,
  hashPin: async (pin: string) => pin,
  setDayClosePin: async () => undefined,
  dayClosePinEnabled: () => false,
  verifyDayClosePin: async () => true,
}));
const emptyList = async () => [];
mock.module("@/lib/offline/db", () => ({
  db: () => ({}),
  cachePut: async () => undefined,
  cacheGet: emptyList,
  cacheClear: async () => undefined,
  cacheDeleteRows: async () => undefined,
  outboxAdd: async () => undefined,
  outboxAll: emptyList,
  outboxDelete: async () => undefined,
  outboxUpdate: async () => undefined,
  outboxCount: async () => 0,
  wipeLocal: async () => undefined,
}));
mock.module("@/lib/offline/sync", () => ({
  getSyncState: () => ({ online: true, pending: 0, syncing: false }),
  subscribeSync: (listener: (s: unknown) => void) => { listener({ online: true, pending: 0, syncing: false }); return () => undefined; },
  refreshPending: async () => undefined,
  stripUnknownColumn: () => null,
  flushOutbox: async () => undefined,
  writeOrQueue: async () => true,
  updateOneOrQueue: async () => true,
  invalidateCache: () => undefined,
  refreshLive: async () => undefined,
  readCached: async <T,>(_table: string, fetcher: () => Promise<{ data: T[] | null }>) => (await fetcher()).data ?? ([] as T[]),
  installSyncEngine: () => () => undefined,
}));
mock.module("sonner", () => {
  const toast = Object.assign(() => undefined, { success: () => undefined, error: () => undefined, info: () => undefined, message: () => undefined });
  return { toast, Toaster: () => null };
});
mock.module("@/components/confirm-provider", () => ({ appConfirm: async () => true, appPrompt: async () => null }));

/**
 * Radix Tabs relies on CSS animation events that happy-dom never fires, so its
 * Presence state machine freezes and tab panels never mount. The real app is
 * fine in a browser; the harness swaps in a plain controlled tab shell with the
 * same API so the page's tab CONTENT (what this test actually checks) renders.
 */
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

/** Same happy-dom fix for the Radix dialog: render portal-less content directly. */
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
    React.createElement(Ctx.Consumer, null, (ctx: { open: boolean }) => ctx.open
      ? React.createElement("div", { role: "dialog" }, props.children)
      : null);
  const Header = (props: { children: React.ReactNode }) => React.createElement("div", null, props.children);
  const Footer = (props: { children: React.ReactNode }) => React.createElement("div", null, props.children);
  const Title = (props: { children: React.ReactNode }) => React.createElement("h2", null, props.children);
  const Description = (props: { children: React.ReactNode }) => React.createElement("p", null, props.children);
  const Close = (props: { children: React.ReactNode; asChild?: boolean }) => props.asChild && React.isValidElement(props.children) ? props.children : React.createElement("button", null, props.children);
  const Trigger = (props: { children: React.ReactNode; asChild?: boolean }) => props.asChild && React.isValidElement(props.children) ? props.children : React.createElement("button", null, props.children);
  const ScrollArea = (props: { children: React.ReactNode; className?: string }) => React.createElement("div", { className: props.className }, props.children);
  return { Dialog: Root, DialogPortal: Portal, DialogOverlay: Overlay, DialogContent: Content, DialogHeader: Header, DialogFooter: Footer, DialogTitle: Title, DialogDescription: Description, DialogClose: Close, DialogTrigger: Trigger, DialogScrollArea: ScrollArea };
});

// ---------- the real page component, exported for the harness ----------
const source = await Bun.file("src/routes/_authenticated/ledger.tsx").text();
const pagePath = ".verify/_ledger-page.tsx";
await Bun.write(pagePath, `${source}\nexport { Ledger, CloseDayDialog, summarize };\n`);
const page = await import(`../${pagePath}`);
const summarize = (page as any).summarize as (
  sales: any[], entries: any[], tokens?: any[],
) => { cashExpected: number; bankExpected: number; bank: number; cash: number; expenses: number };
const { createRoot } = await import("react-dom/client");
const React = (await import("react")).default;

// Surface render crashes instead of letting React unmount silently.
let renderCrash: unknown = null;
const origError = console.error;
console.error = (...args: unknown[]) => {
  const first = String(args[0] ?? "");
  if (/Uncaught|Error:/.test(first) && !renderCrash) renderCrash = args.length === 1 ? args[0] : args[1] ?? args[0];
  origError(...args);
};

// ---------- DOM environment ----------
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

// ---------- assertions ----------
let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (ok) console.log("ok   ", name);
  else { console.error("FAIL ", name, detail ? `\n       ${detail}` : ""); failed = 1; }
};
const rupees = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
const money = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n);
const nums = (text: string) => [...text.replace(/,/g, "").matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
const flat = (s: string) => s.replace(/\s+/g, "");
const has = (text: string, ...parts: string[]) => parts.every((p) => flat(text).includes(flat(p)));
const dayLabelOf = (d: string) => {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(y, m - 1, dd).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short" });
};
const settle = async (ms = 200) => { for (let i = 0; i < 16; i++) await new Promise((r) => setTimeout(r, ms / 16)); };
const waitFor = async <T,>(what: string, read: () => T | null | undefined, timeoutMs = 4000): Promise<T> => {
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
const clickTab = async (label: string, ready?: () => boolean) => {
  const trigger = [...doc.querySelectorAll('[role="tab"]')].find((el) => (el.textContent ?? "").includes(label));
  if (!trigger) throw new Error(`tab not found: ${label}`);
  for (let attempt = 0; attempt < 4; attempt++) {
    press(trigger);
    await settle(200);
    if (!ready || ready()) return;
  }
  if (ready) {
    const states = [...doc.querySelectorAll('[role="tab"]')].map((t) => `${(t.textContent ?? "").slice(0, 18)}|${t.getAttribute("data-state")}|sel=${t.getAttribute("aria-selected")}|ctl=${t.getAttribute("aria-controls")}`).join(" / ");
    const panels = [...doc.querySelectorAll('[role="tabpanel"]')].map((p) => `panel:${p.getAttribute("data-state")}#${(p.textContent ?? "").length}`).join(" ");
    const tables = doc.querySelectorAll("table").length;
    const bodyStart = (doc.body.textContent ?? "").replace(/\s+/g, " ").slice(0, 300);
    throw new Error(`tab ${label} never showed its content\n       renderError: ${String(renderCrash).slice(0, 400)}\n       tabs: ${states}\n       panels: ${panels || "NONE"} tables=${tables}\n       body: ${bodyStart}`);
  }
};
const clickButton = async (label: string) => {
  const button = [...doc.querySelectorAll("button")].find((el) => (el.textContent ?? "").trim() === label);
  if (!button) throw new Error(`button not found: ${label}`);
  press(button);
  await settle(400);
};

/**
 * Mount the real Ledger page, widen the period to the month, then read the day
 * book and the close cards out of the rendered DOM.
 */
async function runScenario(label: string, pots: Record<string, Pot>, closes: CloseSpec[], dialogDay: string) {
  console.log(`\n================ ${label} ================`);
  TABLES.day_closes = closes.map(closeRow);
  useDom();
  const host = doc.createElement("div");
  doc.body.appendChild(host);
  createRoot(host).render(React.createElement(page.Ledger));
  await settle(700);
  console.log("  [dbg] after mount, body has text:", (doc.body.textContent ?? "").replace(/\s+/g, " ").slice(0, 120) || "(empty)");
  await clickButton("This month");
  await waitFor("the month of rows to load", () => (doc.body.textContent ?? "").includes("Sales (10)") ? true : null, 8000);
  console.log("  [dbg] after This month, body has text:", (doc.body.textContent ?? "").replace(/\s+/g, " ").slice(0, 200) || "(empty)");
  const dayBookTable = () => [...doc.querySelectorAll("table")].find((t) => t.querySelector("thead")) ?? null;
  await clickTab("Day book", () => !!dayBookTable());

  const table = await waitFor("the day book table", () => dayBookTable(), 6000);
  if (!table) {
    console.error("DEBUG tabs:", [...doc.querySelectorAll('[role="tab"]')].map((t) => `${t.textContent}|${t.getAttribute("data-state")}`).join(" / "));
    throw new Error("day book table not found");
  }
  const headers = [...table.querySelectorAll("thead th")].map((th) => (th.textContent ?? "").trim());
  check("day book has separate opening and closing cash / bank columns",
    headers.some((h) => /opening/i.test(h) && /cash/i.test(h) && /bank/i.test(h)) &&
    headers.some((h) => /closing/i.test(h) && /cash/i.test(h) && /bank/i.test(h)),
    headers.join(" | "));

  // columns: Day, Bills, Tokens, Sales, Cash, Bank, Expenses, Net, Opening, Closing
  const rows = [...table.querySelectorAll("tbody tr")].map((tr) => {
    const cells = [...tr.querySelectorAll("td")].map((td) => (td.textContent ?? "").trim());
    return { day: cells[0] ?? "", open: nums(cells[8] ?? ""), close: nums(cells[9] ?? ""), closing: cells[9] ?? "" };
  });
  console.log("Day book as rendered (day | opening cash/bank | closing cash/bank):");
  for (const r of rows) console.log(`  ${r.day.replace(/\s+/g, " ")}  ::  ${r.open.join(" / ")}  |  ${r.close.join(" / ")}${r.closing.includes("next day opens on these") ? "   [next day opens on these]" : ""}`);
  console.log("");

  for (const [d, want] of Object.entries(pots)) {
    const row = rows.find((r) => r.day.includes(dayLabelOf(d)));
    if (!row) { check(`${d} present in the day book`, false, "row missing"); continue; }
    check(`${d} opens with cash ₹${want.openCash} and bank ₹${want.openBank} (two separate figures)`,
      row.open[0] === want.openCash && row.open[1] === want.openBank, `got ${JSON.stringify(row.open)}`);
    check(`${d} closes with cash ₹${want.closeCash} and bank ₹${want.closeBank} (two separate figures)`,
      row.close[0] === want.closeCash && row.close[1] === want.closeBank, `got ${JSON.stringify(row.close)}`);
    if (want.closed) {
      check(`${d} confirms the next day opens on those two figures`,
        has(row.closing, "next day opens on these"), row.closing);
    }
  }
  // The carry-forward itself, checked day by day on the rendered numbers.
  const ordered = Object.keys(pots).sort();
  for (let i = 1; i < ordered.length; i++) {
    const prev = ordered[i - 1];
    const row = rows.find((r) => r.day.includes(dayLabelOf(ordered[i])));
    const prevRow = rows.find((r) => r.day.includes(dayLabelOf(prev)));
    if (!row || !prevRow) continue;
    check(`${ordered[i]} opens on ${prev}'s closing cash and bank`,
      row.open[0] === prevRow.close[0] && row.open[1] === prevRow.close[1],
      `open ${JSON.stringify(row.open)} vs previous close ${JSON.stringify(prevRow.close)}`);
  }

  // ---- day-close cards ----
  await clickTab("Day closes", () => (doc.body.textContent ?? "").includes("Cash in drawer (closing)"));
  for (const c of closes) {
    const candidates = [...doc.querySelectorAll("div")].filter((el) => {
      const t = el.textContent ?? "";
      return t.includes(dayLabelOf(c.d)) && t.includes("Cash in drawer (closing)");
    });
    const card = candidates.sort((a, b) => ((a.textContent ?? "").length) - ((b.textContent ?? "").length))[0];
    const text = (card?.textContent ?? "").replace(/\s+/g, " ");
    console.log(`close card ${c.d}: ${text.slice(0, 300)}\n`);
    check(`${c.d} card shows cash in drawer (closing) ₹${c.closeCash} on its own`,
      has(text, "Cash in drawer (closing)", money(c.closeCash)), text.slice(0, 200));
    check(`${c.d} card shows bank balance (closing) ₹${c.closeBank} on its own`,
      has(text, "Bank balance (closing)", money(c.closeBank)), text.slice(0, 200));
    check(`${c.d} card states the next day opens on exactly those two figures`,
      has(text, "Next day opens with cash", money(c.closeCash), "and bank", money(c.closeBank), "matches this close"), text.slice(0, 240));
    check(`${c.d} card never leads with one combined closing figure`,
      !/Closing = drawer \+ bank/.test(text), text.slice(0, 200));
  }

  // ---- the close dialog for the day after the last close ----
  const dialogHost = doc.createElement("div");
  doc.body.appendChild(dialogHost);
  createRoot(dialogHost).render(React.createElement(page.CloseDayDialog, {
    open: true, onOpenChange: () => {}, userId: "u1", presetDay: dialogDay, alreadyClosed: false, onClosed: () => {},
  }));
  await settle(700);
  const dialog = doc.querySelector('[role="dialog"]');
  const dialogText = (dialog?.textContent ?? "").replace(/\s+/g, " ");
  const prevClose = [...closes].filter((c) => c.d < dialogDay).sort((a, b) => a.d.localeCompare(b.d)).at(-1)!;
  const want = pots[dialogDay];
  console.log(`close dialog (${dialogDay}): ${dialogText.slice(0, 700)}\n`);
  // Number inputs, in order: opening cash, opening bank, drawer override, bank
  // balance, then the note counts and coins.
  const inputs = [...(dialog?.querySelectorAll('input[type="number"]') ?? [])] as HTMLInputElement[];
  const value = (i: number) => (inputs[i] ? Number(inputs[i].value) : NaN);
  check("close dialog suggests the previous close's closing cash as the opening drawer",
    inputs.length >= 2 && value(0) === prevClose.closeCash, `opening cash input = ${inputs[0]?.value}`);
  check("close dialog suggests the previous close's closing bank as the opening bank",
    inputs.length >= 2 && value(1) === prevClose.closeBank, `opening bank input = ${inputs[1]?.value}`);
  check("close dialog keeps the two opening figures separate, not one merged number",
    has(dialogText, "Opening cash in drawer", "Opening bank balance", "Opening total", money(prevClose.closeCash + prevClose.closeBank)) &&
    (value(0) !== prevClose.closeCash + prevClose.closeBank),
    dialogText.slice(0, 500));
  check("close dialog checks the opening against the previous close's two figures",
    has(dialogText, `Previous close (${dayLabelOf(prevClose.d)}) closed with cash ${money(prevClose.closeCash)} and bank ${money(prevClose.closeBank)}`, "matches the previous close"),
    dialogText.slice(0, 500));
  check("close dialog shows the two closing balances separately, never one merged figure",
    has(dialogText, "Closing — two separate balances") &&
    has(dialogText, "Cash in drawer (closing)", money(want.closeCash)) &&
    has(dialogText, "Bank balance (closing)", money(want.closeBank)) &&
    has(dialogText, "The next day opens with cash", money(want.closeCash), "and bank", money(want.closeBank)) &&
    !/Closing balance = drawer \+ bank/.test(dialogText),
    dialogText.slice(-500));
  // Bank must read like the drawer: a received-minus-paid line, then opening
  // + received − paid as the bank figure, checked against the live rows.
  const bankNet = (sales[dialogDay]?.bank ?? 0) -
    Object.entries(expenses)
      .filter(([d, e]) => d === dialogDay && (e.method === "upi" || e.method === "card" || e.method === "bank"))
      .reduce((a, [, e]) => a + e.amount, 0);
  check("close dialog mirrors the drawer with a 'Bank in / out today' line",
    has(dialogText, "Bank in / out today", money(bankNet)), dialogText.slice(-600));
  check("close dialog bank row flows opening + received − paid = closing bank",
    has(dialogText, "Bank (opening + received − paid)", money(prevClose.closeBank + bankNet)) &&
    prevClose.closeBank + bankNet === want.closeBank,
    `bankNet ${bankNet} · ${dialogText.slice(-400)}`);
}

// ---------- bank flow unit checks (opening + received − paid = closing) ----------
{
  const DAY = day(12);
  const s = summarize(
    [
      { id: "b1", total: 500, payment_method: "upi", created_at: `${DAY}T09:00:00` },
      { id: "b2", total: 200, payment_method: "cash", created_at: `${DAY}T10:00:00` },
    ] as any,
    [
      { id: "b3", kind: "expense", description: "UPI to supplier", amount: 250, payment_method: "upi", entry_date: DAY },
      { id: "b4", kind: "purchase", description: "Restock", amount: 800, amount_paid: 300, payment_status: "partial", payment_method: "bank", entry_date: DAY },
      { id: "b5", kind: "expense", description: "Cash tea", amount: 50, payment_method: "cash", entry_date: DAY },
      { id: "b6", kind: "income", description: "Bank income", amount: 100, payment_method: "bank", entry_date: DAY },
    ] as any,
    [] as any,
  );
  check("summarize: bank in / out today = received 600 − paid 550", s.bankExpected === 50, `got ${s.bankExpected}`);
  check("summarize: cash in / out today ignores bank money", s.cashExpected === 200 - 50, `got ${s.cashExpected}`);
  check("summarize: receipts figure (t.bank) still shows gross 600", s.bank === 600, `got ${s.bank}`);
  // The dialog rows carry the flow the shop reads: in − out, then opening + net.
  const closing = 400 + s.bankExpected;
  check("dialog math: opening bank 400 + in/out 50 = closing bank 450", closing === 450);
}

// ---------- scenario 1: two ordinary closes ----------
// Day 13 pays a ₹400 UPI expense, so its closing bank is 2800 + 700 − 400 =
// 3100 — the bank balance now flows exactly like the drawer.
await runScenario("Scenario 1 — two counted closes, clean splits", {
  [day(10)]: { openCash: 0, openBank: 0, closeCash: 1000, closeBank: 800, closed: true },
  [day(11)]: { openCash: 1000, openBank: 800, closeCash: 1900, closeBank: 2300, closed: true },
  [day(12)]: { openCash: 1900, openBank: 2300, closeCash: 2100, closeBank: 2800, closed: false },
  [day(13)]: { openCash: 2100, openBank: 2800, closeCash: 3200, closeBank: 3100, closed: false },
  [day(14)]: { openCash: 3200, openBank: 3100, closeCash: 3900, closeBank: 4000, closed: false },
}, [
  { d: day(10), openCash: 0, openBank: 0, closeCash: 1000, closeBank: 800, expectedDrawer: 1000, counted: 1000 },
  { d: day(11), openCash: 1000, openBank: 800, closeCash: 1900, closeBank: 2300, expectedDrawer: 1900, counted: 1900 },
], day(12));

// ---------- scenario 2: a close where the counted drawer is short ----------
// 13 Sept expects a 3,200 drawer but only 3,050 was counted; the next day must
// open on the counted figure, not on a figure merged with the bank.
await runScenario("Scenario 2 — a close counted ₹150 short of the expected drawer", {
  [day(10)]: { openCash: 0, openBank: 0, closeCash: 1000, closeBank: 800, closed: true },
  [day(11)]: { openCash: 1000, openBank: 800, closeCash: 1900, closeBank: 2300, closed: true },
  [day(12)]: { openCash: 1900, openBank: 2300, closeCash: 2100, closeBank: 2800, closed: false },
  [day(13)]: { openCash: 2100, openBank: 2800, closeCash: 3050, closeBank: 3500, closed: true },
  [day(14)]: { openCash: 3050, openBank: 3500, closeCash: 3750, closeBank: 4400, closed: false },
}, [
  { d: day(10), openCash: 0, openBank: 0, closeCash: 1000, closeBank: 800, expectedDrawer: 1000, counted: 1000 },
  { d: day(11), openCash: 1000, openBank: 800, closeCash: 1900, closeBank: 2300, expectedDrawer: 1900, counted: 1900 },
  { d: day(13), openCash: 2100, openBank: 2800, closeCash: 3050, closeBank: 3500, expectedDrawer: 3200, counted: 3050 },
], day(14));

console.log(failed ? "\nSOME CHECKS FAILED" : "\nall ledger render checks passed");
process.exit(failed ? 1 : 0);
