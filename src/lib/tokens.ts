export type TokenStatus = "waiting" | "served" | "hold" | "completed" | "cancelled";

export type Token = {
  id: string;
  token_no: string;
  seq: number;
  day: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  place: string | null;
  town: string | null;
  service: string | null;
  category: string | null;
  notes: string | null;
  amount: number;
  priority: number;
  status: TokenStatus;
  created_at: string;
  called_at: string | null;
  started_at: string | null;
  completed_at: string | null;
};

/** Services offered at the counter. */
export const TOKEN_SERVICES = [
  "Consulting",
  "Water bottle",
] as const;

export const TOKEN_CATEGORIES = [
  "Consulting",
  "Water bottle",
] as const;


export const STATUS_META: Record<
  TokenStatus,
  { label: string; dot: string; chip: string; column?: boolean }
> = {
  waiting: { label: "Waiting", dot: "bg-warning", chip: "bg-warning/15 text-warning-foreground border-warning/30", column: true },
  served: { label: "Serving", dot: "bg-primary", chip: "bg-primary/15 text-primary border-primary/30", column: true },
  hold: { label: "On hold", dot: "bg-muted-foreground", chip: "bg-muted text-muted-foreground border-border", column: true },
  completed: { label: "Done", dot: "bg-success", chip: "bg-success/15 text-success border-success/30", column: true },
  cancelled: { label: "Cancelled", dot: "bg-destructive", chip: "bg-destructive/10 text-destructive border-destructive/30" },
};

export const BOARD_COLUMNS: TokenStatus[] = ["waiting", "served", "hold", "completed"];

export const PRIORITY_LABEL: Record<number, string> = {
  0: "Normal",
  1: "Priority",
  2: "Urgent",
};

/** Sort for the waiting queue: urgent first, then oldest first. */
export function queueSort(a: Token, b: Token) {
  if (b.priority !== a.priority) return b.priority - a.priority;
  return a.seq - b.seq;
}

export function minutesBetween(from?: string | null, to?: string | null) {
  if (!from) return 0;
  const start = new Date(from).getTime();
  const end = to ? new Date(to).getTime() : Date.now();
  return Math.max(0, Math.round((end - start) / 60000));
}

export function humanMins(m: number) {
  if (m < 1) return "just now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export type TokenStats = {
  waiting: number;
  serving: number;
  done: number;
  hold: number;
  cancelled: number;
  total: number;
  avgWait: number;
  avgService: number;
  longestWait: number;
  revenue: number;
};

export function computeStats(tokens: Token[]): TokenStats {
  const by = (s: TokenStatus) => tokens.filter((t) => t.status === s);
  const called = tokens.filter((t) => t.called_at);
  const finished = tokens.filter((t) => t.called_at && t.completed_at);

  const waits = called.map((t) => minutesBetween(t.created_at, t.called_at));
  const services = finished.map((t) => minutesBetween(t.called_at, t.completed_at));
  const openWaits = by("waiting").map((t) => minutesBetween(t.created_at));

  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

  return {
    waiting: by("waiting").length,
    serving: by("served").length,
    done: by("completed").length,
    hold: by("hold").length,
    cancelled: by("cancelled").length,
    total: tokens.length,
    avgWait: avg(waits),
    avgService: avg(services),
    longestWait: openWaits.length ? Math.max(...openWaits) : 0,
    revenue: tokens
      .filter((t) => t.status === "completed")
      .reduce((a, t) => a + Number(t.amount || 0), 0),
  };
}

/** Rough wait estimate (minutes) for a token about to be issued. */
export function estimateWait(waitingAhead: number, avgService: number) {
  const per = avgService > 0 ? avgService : 5;
  return waitingAhead * per;
}

export function busiestHours(tokens: Token[]) {
  const buckets = new Array(24).fill(0) as number[];
  for (const t of tokens) buckets[new Date(t.created_at).getHours()] += 1;
  return buckets;
}

export function tokensToCsv(tokens: Token[]) {
  const head = [
    "token_no", "date", "created_at", "status", "priority", "category",
    "customer_name", "customer_phone", "place", "town", "service", "amount",
    "wait_minutes", "service_minutes", "notes",
  ];
  const rows = tokens.map((t) => [
    t.token_no,
    t.day,
    new Date(t.created_at).toISOString(),
    t.status,
    PRIORITY_LABEL[t.priority] ?? String(t.priority),
    t.category ?? "",
    t.customer_name ?? "",
    t.customer_phone ?? "",
    t.place ?? "",
    t.town ?? "",
    t.service ?? "",
    String(t.amount ?? 0),
    t.called_at ? String(minutesBetween(t.created_at, t.called_at)) : "",
    t.called_at && t.completed_at ? String(minutesBetween(t.called_at, t.completed_at)) : "",
    (t.notes ?? "").replace(/\s+/g, " "),
  ]);
  return [head, ...rows]
    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
