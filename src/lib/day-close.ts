export type DayBalanceRow = {
  day: string;
  net: number;
  balance: number;
  /** Net cash movement for the day (drawer in minus drawer out). */
  cash?: number;
  /** Net bank movement for the day (UPI / card / bank receipts). */
  bank?: number;
};

export type DayBalanceClose = {
  day: string;
  net_total?: number | null;
  opening_balance?: number | null;
  closing_balance?: number | null;
  /** Notes breakdown + the cash / bank split recorded with the close. */
  denominations?: Record<string, unknown> | null;
};

/** Cash / bank figures a close stored alongside its counted notes. */
export type CloseSplit = {
  openingCash: number | null;
  /** The bank figure the close recorded as its opening bank balance. */
  openingBank: number | null;
  counted: number | null;
  closingCash: number | null;
  closingBank: number | null;
  variance: number | null;
};

const numOrNull = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/**
 * Read the cash / bank split out of a stored close. Older closes have no split
 * at all, and every field is optional, so this never throws.
 */
export function closeSplit(close: DayBalanceClose | null | undefined): CloseSplit {
  const raw = (close?.denominations ?? null) as Record<string, unknown> | null;
  return {
    openingCash: numOrNull(raw?.opening_cash),
    openingBank: numOrNull(raw?.opening_bank),
    counted: numOrNull(raw?.counted),
    closingCash: numOrNull(raw?.closing_cash),
    closingBank: numOrNull(raw?.closing_bank),
    variance: numOrNull(raw?.variance),
  };
}

/**
 * Split a derived opening balance into "cash still in the drawer" and "already
 * in the bank". The most recent close that recorded a bank figure owns the
 * split; everything left over is treated as cash, which is what a shop that
 * has not counted notes yet assumes.
 */
export function splitOpening(
  openingBalance: number,
  priorCloses: DayBalanceClose[],
): { cash: number; bank: number } {
  const latest = [...priorCloses]
    .filter((close) => !!close?.day)
    .sort((a, b) => a.day.localeCompare(b.day))
    .at(-1);
  const bank = closeSplit(latest).closingBank ?? 0;
  return { bank, cash: openingBalance - bank };
}

/**
 * Build every calendar day in a month. Keeping this as a small pure helper
 * makes the close dialog's month view deterministic and prevents it from
 * silently falling back to a seven-day shortcut.
 */
export function daysInMonth(month: string): string[] {
  const [year, monthNumber] = month.split("-").map(Number);
  if (!Number.isInteger(year) || !Number.isInteger(monthNumber) || monthNumber < 1 || monthNumber > 12) return [];
  const lastDay = new Date(year, monthNumber, 0).getDate();
  return Array.from({ length: lastDay }, (_, index) =>
    `${year}-${String(monthNumber).padStart(2, "0")}-${String(index + 1).padStart(2, "0")}`,
  );
}

/**
 * Carry each day's net movement forward, starting from the last stored close
 * before the window (its closing_balance if present, otherwise accumulated
 * net_total). Stored closes are only an anchor: other income and expenses
 * recorded after a day was closed must still move the balance forward, so
 * live rows always decide the running balance.
 */
export function dayCloseBalances(
  rows: DayBalanceRow[],
  closes: DayBalanceClose[],
): Map<string, { opening: number; closing: number }> {
  const result = new Map<string, { opening: number; closing: number }>();
  const orderedRows = [...rows].sort((a, b) => a.day.localeCompare(b.day));
  const firstDay = orderedRows[0]?.day;
  const priorCloses = closes
    .filter((close) => close.day < (firstDay ?? ""))
    .sort((a, b) => a.day.localeCompare(b.day));
  let running = priorCloses.reduce((total, close) => total + (Number(close.net_total) || 0), 0);
  const latestPrior = priorCloses.at(-1);
  if (latestPrior?.closing_balance != null) running = Number(latestPrior.closing_balance);
  for (const row of orderedRows) {
    const opening = running;
    const closing = opening + row.net;
    result.set(row.day, { opening, closing });
    running = closing;
  }
  return result;
}

/**
 * The full carry-forward chain for a window: start from the last stored close
 * before the window, then walk every day in order. A day with a stored close
 * keeps its recorded closing figure (that is the money that was really
 * there); every other day closes at opening + net. The next day — closed or
 * not — always opens exactly where the previous day ended.
 */
export function chainedDayBalances(
  rows: DayBalanceRow[],
  closes: DayBalanceClose[],
): Map<string, { opening: number; closing: number; closed: boolean }> {
  return new Map(
    [...chainedDaySplits(rows, closes)].map(([day, split]) => [
      day,
      { opening: split.opening, closing: split.closing, closed: split.closed },
    ]),
  );
}

/** One day of the chain with the drawer and the bank kept as two pots. */
export type DaySplit = {
  day: string;
  opening: number;
  closing: number;
  openingCash: number;
  openingBank: number;
  closingCash: number;
  closingBank: number;
  closed: boolean;
};

const lastFinite = (values: (number | null)[]): number | null => {
  for (let i = values.length - 1; i >= 0; i--) {
    const value = values[i];
    if (value != null && Number.isFinite(value)) return value;
  }
  return null;
};

/**
 * The carry-forward chain with cash and bank never merged into one number.
 * Each day opens at exactly the previous day's closing cash plus its closing
 * bank, and a stored close pins both pots separately, so the next day's opening
 * can always be checked against the two figures a shop really records. A row
 * without a cash / bank split puts its whole net movement in the drawer, which
 * is what a shop that has not counted notes yet assumes.
 */
export function chainedDaySplits(
  rows: DayBalanceRow[],
  closes: DayBalanceClose[],
): Map<string, DaySplit> {
  const result = new Map<string, DaySplit>();

  const closesByDay = new Map<string, DayBalanceClose[]>();
  for (const close of closes) {
    if (!close?.day) continue;
    const list = closesByDay.get(close.day) ?? [];
    list.push(close);
    closesByDay.set(close.day, list);
  }

  /** The cash / bank pair a set of closes on one day actually recorded. */
  const storedPots = (list: DayBalanceClose[]): { cash: number; bank: number } | null => {
    const total = lastFinite(list.map((c) => (c.closing_balance == null ? null : Number(c.closing_balance))));
    if (total == null) return null;
    const bank = lastFinite(list.map((c) => closeSplit(c).closingBank)) ?? 0;
    const cash = lastFinite(list.map((c) => closeSplit(c).closingCash));
    // Only one of the two is ever missing on an older close: the other pot is
    // whatever the stored total leaves over, so cash + bank always matches the
    // recorded closing balance instead of guessing.
    return { bank, cash: cash ?? total - bank };
  };

  const orderedRows = [...rows].sort((a, b) => a.day.localeCompare(b.day));
  const firstDay = orderedRows[0]?.day;

  // Seed from every close recorded before the window so the first day opens
  // from the real history, not from zero.
  let cash = 0;
  let bank = 0;
  for (const d of [...closesByDay.keys()].filter((d) => d < (firstDay ?? "")).sort()) {
    const dayCloses = closesByDay.get(d)!;
    const pots = storedPots(dayCloses);
    if (pots) { cash = pots.cash; bank = pots.bank; continue; }
    cash += dayCloses.reduce((a, c) => a + (Number(c.net_total) || 0), 0);
  }

  // Walk the window: the union of live-entry days and close days.
  const rowByDay = new Map(orderedRows.map((r) => [r.day, r]));
  const allDays = [...new Set([...orderedRows.map((r) => r.day), ...closesByDay.keys()])]
    .filter((d) => !firstDay || d >= firstDay)
    .sort();
  for (const d of allDays) {
    const openingCash = cash;
    const openingBank = bank;
    const dayCloses = closesByDay.get(d) ?? [];
    const pots = storedPots(dayCloses);
    const row = rowByDay.get(d);
    const net = Number(row?.net) || 0;
    const cashMove = row?.cash != null ? Number(row.cash) : net;
    const bankMove = row?.bank != null ? Number(row.bank) : 0;
    const closingCash = pots ? pots.cash : openingCash + cashMove;
    const closingBank = pots ? pots.bank : openingBank + bankMove;
    result.set(d, {
      day: d,
      opening: openingCash + openingBank,
      closing: closingCash + closingBank,
      openingCash,
      openingBank,
      closingCash,
      closingBank,
      closed: dayCloses.length > 0,
    });
    cash = closingCash;
    bank = closingBank;
  }
  return result;
}

export function carryForwardDayBalances(
  rows: DayBalanceRow[],
  closes: DayBalanceClose[],
): Map<string, number> {
  return new Map(
    [...dayCloseBalances(rows, closes)].map(([day, balance]) => [day, balance.closing]),
  );
}

/**
 * Recalculate a complete close history after an older day is inserted, edited
 * or deleted. A close that stored its own closing balance (a counted drawer or
 * a typed-in bank figure) keeps it: that is the money that was really there,
 * and the next day must open from it.
 */
export function recalculateDayCloses<T extends DayBalanceClose>(closes: T[]): T[] {
  let running = 0;
  return [...closes]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((close) => {
      const opening_balance = running;
      const stored = close.closing_balance == null ? null : Number(close.closing_balance);
      const closing_balance = stored != null && Number.isFinite(stored)
        ? stored
        : opening_balance + (Number(close.net_total) || 0);
      running = closing_balance;
      return { ...close, opening_balance, closing_balance };
    });
}
