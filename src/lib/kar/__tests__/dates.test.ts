import { describe, expect, test } from "bun:test";
import { addWorkingDays, buildWageWeeks, computeAutoDates, isWorkingDay, nextWorkingDay, wageWeekNumber, fmtDate, monthEnd, addMonths } from "../dates";

const holiday = (date: string, skip = true) => ({ date, skip });

describe("auto operation dates skip Sundays and holidays", () => {
  test("Gandhi Jayanti (02-10-2026) and Sunday are skipped", () => {
    const holidays = [holiday("2026-10-02")];
    expect(isWorkingDay("2026-10-02", holidays)).toBe(false);
    expect(isWorkingDay("2026-10-04", holidays)).toBe(false); // Sunday
    expect(isWorkingDay("2026-10-03", holidays)).toBe(true); // Saturday is a working day
    const a = computeAutoDates("2026-10-01", holidays);
    expect(a.pasting_date).toBe("2026-10-01");
    expect(a.liming_date).toBe("2026-10-03"); // 02-10 holiday, 03-10 Saturday
    expect(a.reliming_date).toBe("2026-10-03");
    expect(a.deliming_date).toBe("2026-10-09"); // 6 working days after 01-10
    expect(a.washing_date).toBe("2026-10-10");
    expect(a.pickling_date).toBe("2026-10-10");
    expect(a.tanning_date).toBe("2026-10-12"); // Sunday 11-10 skipped
    expect(a.myrobing_date).toBe("2026-10-13");
    expect(a.oiling_date).toBe("2026-10-14");
  });

  test("a holiday with Skip=N does not skip the day", () => {
    expect(nextWorkingDay("2026-10-01", [holiday("2026-10-02", false)])).toBe("2026-10-02");
    expect(nextWorkingDay("2026-10-01", [holiday("2026-10-02", true)])).toBe("2026-10-03");
  });

  test("addWorkingDays counts only working days", () => {
    // 02-10 (1), 03-10 (2), 05-10 (3), 06-10 (4), 07-10 (5), 08-10 (6) — Sunday 04-10 skipped
    expect(addWorkingDays("2026-10-01", 6, [])).toBe("2026-10-08");
    expect(addWorkingDays("2026-10-01", 6, [holiday("2026-10-05")])).toBe("2026-10-09");
  });

  test("an override feeds the next stage, and De-Liming never falls before Liming", () => {
    const a = computeAutoDates("2026-10-01", [], { liming_date: "2026-10-06" });
    expect(a.liming_date).toBe("2026-10-06");
    expect(a.reliming_date).toBe("2026-10-06");
    expect(a.deliming_date).toBe("2026-10-08"); // still 6 working days after soaking (no holidays)
    const b = computeAutoDates("2026-10-01", [], { deliming_date: "2026-10-20" });
    expect(b.washing_date).toBe("2026-10-21");
    expect(b.tanning_date).toBe("2026-10-22");
    // Late liming pushes de-liming at least after liming
    const c = computeAutoDates("2026-10-01", [], { liming_date: "2026-10-22" });
    expect(c.deliming_date).toBe("2026-10-22");
  });

  test("date display and month helpers", () => {
    expect(fmtDate("2026-10-01")).toBe("01-10-2026");
    expect(monthEnd("2026-02")).toBe("2026-02-28");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
  });
});

describe("wage-week numbering (Saturday to Friday)", () => {
  const weeks = buildWageWeeks("2026-10", 6);
  test("October 2026 has 6 weeks and week 1 starts before the month", () => {
    expect(weeks.length).toBe(6);
    expect(weeks[0].start).toBe("2026-09-26");
    expect(weeks[0].end).toBe("2026-10-02");
    expect(weeks[0].days).toEqual(["2026-10-01", "2026-10-02"]);
    expect(weeks[1].start).toBe("2026-10-03");
    expect(weeks[5].start).toBe("2026-10-31");
    expect(weeks[5].days).toEqual(["2026-10-31"]);
  });
  test("week number for a date", () => {
    expect(wageWeekNumber("2026-10-01", "2026-10")).toBe(1);
    expect(wageWeekNumber("2026-10-02", "2026-10")).toBe(1);
    expect(wageWeekNumber("2026-10-03", "2026-10")).toBe(2);
    expect(wageWeekNumber("2026-10-31", "2026-10")).toBe(6);
  });
  test("a month starting on the week start day begins its own week 1", () => {
    const aug = buildWageWeeks("2026-08", 6);
    expect(aug.length).toBe(5);
    expect(aug[0].start).toBe("2026-08-01");
    expect(aug[4].days).toEqual(["2026-08-29", "2026-08-30", "2026-08-31"]);
  });
});
