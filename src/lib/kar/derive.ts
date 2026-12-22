// Derivations shared by the pages: totals, splits, and FIFO balances.
import type { LedgerDirection, LedgerEntry } from "@/lib/kar/types";

/** Sum amounts of a ledger, optionally filtered by direction. */
export function sumLedger(entries: LedgerEntry[], direction?: LedgerDirection): number {
  return entries
    .filter((entry) => (direction ? entry.direction === direction : true))
    .reduce((total, entry) => total + Number(entry.amount || 0), 0);
}

/** Closing balance = opening + credits - debits. */
export function closingBalance(opening: number, entries: LedgerEntry[]): number {
  return opening + sumLedger(entries, "in") - sumLedger(entries, "out");
}

/** Round to two decimals, so money comparisons never drift. */
export function money(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

/** Percentage of a base, rounded to two decimals. */
export function percent(base: number, value: number): number {
  if (!base) return 0;
  return money((Number(value) || 0) / Number(base) * 100);
}

/** Split a bill across lines so the parts add up to the total (last line takes the rounding). */
export function splitAcross(total: number, parts: number[]): number[] {
  const clean = parts.map((part) => Math.max(0, Number(part) || 0));
  const sum = clean.reduce((a, b) => a + b, 0);
  if (!sum) return clean.map(() => 0);
  const amounts = clean.map((part) => (Math.round((money(total) * part) / sum) * 100) / 100);
  const diff = money(total) - amounts.reduce((a, b) => a + b, 0);
  amounts[0] = money(amounts[0] + diff);
  return amounts;
}

/** FIFO stock available for an item, ignoring future-dated movements. */
export function fifoAvailable(
  movements: { quantity: number; date: string }[],
  itemId: string,
  onOrBefore: string,
): number {
  return movements
    .filter((movement) => movement.date <= onOrBefore && itemId)
    .reduce((total, movement) => total + Number(movement.quantity || 0), 0);
}
