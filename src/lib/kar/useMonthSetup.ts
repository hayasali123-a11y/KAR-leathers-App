import { useEffect, useRef } from "react";
import { useStore } from "./store";
import { seedMonth } from "./seed";

/**
 * Make sure a month has its month_settings row and the seeded national holidays
 * (26-01 Republic Day, 15-08 Independence Day, 02-10 Gandhi Jayanti). Safe to call
 * from every month-based screen; does nothing once the month row exists.
 */
export function useEnsureMonth(month: string) {
  const { rows, upsertMany } = useStore();
  const done = useRef<string>("");
  const has = (rows.month_settings ?? []).some((r: any) => r.id === month);
  useEffect(() => {
    if (!month || done.current === month || has) return;
    if (!(rows.settings ?? []).some((r: any) => r.id === "app")) return; // store not loaded yet
    done.current = month;
    const seed = seedMonth(month);
    void (async () => {
      await upsertMany("month_settings", seed.month_settings);
      if (seed.national_holidays.length) await upsertMany("national_holidays", seed.national_holidays);
    })();
  }, [month, has, rows.settings, rows.month_settings, upsertMany]);
}
