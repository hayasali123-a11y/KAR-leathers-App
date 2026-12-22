// Tests for the date helpers.
import { describe, expect, test } from "bun:test";

import { addDays, daysInMonth, isSameMonth, monthEnd, monthStart, toISO } from "@/lib/kar/dates";

describe("dates", () => {
  test("monthStart and monthEnd bound a month", () => {
    expect(monthStart(2026, 12)).toBe("2026-12-01");
    expect(monthEnd(2026, 12)).toBe("2026-12-31");
    expect(monthEnd(2026, 2)).toBe("2026-02-28");
    expect(monthEnd(2024, 2)).toBe("2024-02-29");
  });

  test("daysInMonth", () => {
    expect(daysInMonth(2026, 12)).toBe(31);
    expect(daysInMonth(2026, 2)).toBe(28);
  });

  test("addDays crosses month boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
  });

  test("toISO and isSameMonth", () => {
    expect(toISO(new Date(2026, 11, 25))).toBe("2026-12-25");
    expect(isSameMonth("2026-12-01", 2026, 12)).toBe(true);
    expect(isSameMonth("2026-11-30", 2026, 12)).toBe(false);
  });
});
