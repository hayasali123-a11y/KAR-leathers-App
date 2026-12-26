import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useStore } from "@/lib/kar/store";
import { getFactorySettings, sortWorkers } from "@/lib/kar/derive";
import { useEnsureMonth } from "@/lib/kar/useMonthSetup";
import { computePayroll, form15Calc, isActiveInMonth } from "@/lib/kar/payroll";
import { dateRange, fmtDate, monthLabel, monthEnd, monthStart, todayISO } from "@/lib/kar/dates";
import { dayTypeOf, service480Status } from "@/lib/kar/payroll";
import { downloadCsv, num } from "@/lib/kar/db";
import { useExportKey, useTabKeys } from "@/lib/kar/shortcuts";
import { Btn, Card, Empty, PageHead, PrintButton, RegTable, Tabs, YDate, YInput, useMonth, cx } from "@/components/kar/ui";
import type { AttendanceEntry, FactorySettings, FestivalHoliday, Form15Entry, NationalHoliday, Shift, WageWeekRate, Worker } from "@/lib/kar/types";
import { Download } from "lucide-react";

const inr = (n: number) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

export default function Form15() {
  const { rows, upsert } = useStore();
  const [month, setMonth] = useMonth();
  useEnsureMonth(month);
  const [tab, setTab] = useState("part1");
  const [draft, setDraft] = useState<Record<string, string>>({});
  useTabKeys(["part1", "part2"], setTab);

  const settings: FactorySettings = useMemo(() => getFactorySettings(rows), [rows]);
  const shifts = (rows.shifts ?? []) as Shift[];
  const allWorkers = useMemo(() => sortWorkers(rows) as Worker[], [rows]);
  const workers = useMemo(() => allWorkers.filter((w) => isActiveInMonth(w, month)), [allWorkers, month]);
  const national = ((rows.national_holidays ?? []) as NationalHoliday[]).filter((h) => h.month === month);
  const festival = ((rows.festival_holidays ?? []) as FestivalHoliday[]).filter((h) => h.month === month);
  const entries = ((rows.attendance_entries ?? []) as AttendanceEntry[]).filter((e) => e.month === month);
  const weekRates = ((rows.wage_week_rates ?? []) as WageWeekRate[]).filter((r) => r.month === month);
  const f15 = (rows.form15_entries ?? []) as Form15Entry[];

  const payroll = useMemo(
    () => computePayroll({ month, workers: allWorkers, settings, shifts, nationalHolidays: national, festivalHolidays: festival, entries, weekRates }),
    [month, allWorkers, settings, shifts, national, festival, entries, weekRates],
  );

  const nationalSet = useMemo(() => new Set(national.map((h) => h.date)), [national]);
  const festivalSet = useMemo(() => new Set(festival.map((h) => h.date)), [festival]);

  /** Working days between from and to (inclusive), excluding weekly offs and holidays. */
  const workingDaysBetween = (from: string, to: string): number => {
    if (!from || !to) return 0;
    const a = from <= to ? from : to;
    const b = from <= to ? to : from;
    if (a < monthStart(month) || b > monthEnd(month)) return 0;
    return dateRange(a, b).filter((d) => dayTypeOf(d, settings.weekly_off_day, nationalSet, festivalSet) === "WORK").length;
  };

  const key = (workerId: string, field: string) => `${workerId}|${field}`;
  const rowFor = (workerId: string) => f15.find((e) => e.worker_id === workerId && e.month === month);
  const calc = (workerId: string) => form15Calc(workerId, month, f15);

  const commit = async (workerId: string, patch: Record<string, any>) => {
    const id = `${workerId}|${month}`;
    const cur = rowFor(workerId);
    await upsert("form15_entries", {
      id, worker_id: workerId, month,
      leave_opening_typed: cur?.leave_opening_typed ?? null,
      leave_earned: cur?.leave_earned ?? 0,
      leave_from: cur?.leave_from ?? "",
      leave_to: cur?.leave_to ?? "",
      leave_availed_days: cur?.leave_availed_days ?? 0,
      remarks: cur?.remarks ?? "",
      ...patch,
    });
  };

  const onDateChange = async (workerId: string, field: "leave_from" | "leave_to", value: string) => {
    const cur = rowFor(workerId);
    const from = field === "leave_from" ? value : cur?.leave_from ?? "";
    const to = field === "leave_to" ? value : cur?.leave_to ?? "";
    if (value && (value < monthStart(month) || value > monthEnd(month))) {
      toast.error("Leave dates must be inside the selected month. Type a day in this month.");
      setDraft((d) => { const n = { ...d }; delete n[key(workerId, field)]; return n; });
      return;
    }
    const days = workingDaysBetween(from, to);
    await commit(workerId, {
      [field]: value, leave_availed_days: days,
      leave_from: from, leave_to: to,
    });
    setDraft((d) => { const n = { ...d }; delete n[key(workerId, "leave_from")]; delete n[key(workerId, "leave_to")]; return n; });
  };

  const val = (workerId: string, field: string, fallback: string) => draft[key(workerId, field)] ?? fallback;
  const setVal = (workerId: string, field: string, v: string) => setDraft((d) => ({ ...d, [key(workerId, field)]: v }));
  const clearVal = (workerId: string, field: string) => setDraft((d) => { const n = { ...d }; delete n[key(workerId, field)]; return n; });

  const exportCsv = () => {
    const out: Record<string, unknown>[] = [];
    for (const w of workers) {
      const c = calc(w.id);
      const p = payroll.rows.find((r) => r.worker_id === w.id);
      out.push({
        part: "I & II", month, year: month.slice(0, 4), name: w.name, worker_id: w.worker_id, gender: w.gender, father_spouse: w.father_spouse, dob: fmtDate(w.dob),
        date_of_entry: fmtDate(w.doj), designation: w.designation, leave_opening: c.opening, leave_earned: c.earned, leave_from: fmtDate(c.entry?.leave_from),
        leave_to: fmtDate(c.entry?.leave_to), leave_availed_days: c.availed, leave_balance: c.balance,
        days_worked: p?.days_worked ?? 0, leave_days: p?.leave_days ?? 0, paid_days: p?.paid_days ?? 0, days_for_form15: p?.days_for_form15 ?? 0,
        basic_wages: p?.basic_wages ?? 0, leave_holiday_wages: p?.leave_holiday_wages ?? 0, total_wages: p?.total_wages ?? 0, normal_rate: p?.normal_rate ?? 0,
        cash_equivalent_of_leave: p?.cash_equivalent_leave ?? 0, remarks: c.entry?.remarks ?? "",
      });
    }
    downloadCsv(`form15-${month}`, out);
  };
  useExportKey(exportCsv);

  const printedOn = fmtDate(todayISO());
  const counts = payroll.genderCounts;

  return (
    <div>
      <PageHead
        title="Form 15 — Register of Leave with Wages"
        sub="Tamil Nadu Factories Rules, 1950. Part I leave entries carry across months (balance = opening + earned − availed); the earliest month's opening balance is typed, later months open with the previous month's closing balance. Part II wages come from Payroll. Leave days in Part I count working days between From and To (week-offs and holidays excluded)."
        month={month}
        onMonth={setMonth}
      >
        <PrintButton />
        <Btn variant="outline" onClick={exportCsv}><Download size={15} /> CSV</Btn>
      </PageHead>

      <div className="no-print">
        <Tabs tabs={[{ key: "part1", label: "Part I — Leave with wages" }, { key: "part2", label: "Part II — Wages for the leave period" }]} value={tab} onChange={setTab} />
      </div>

      {/* ============================== PART I ============================== */}
      <div className={cx("print-area", tab !== "part1" && "hidden print:block")}>
        <Card
          title={`Part I — Register of leave with wages — ${monthLabel(month)} (${workers.length} workers)`}
          className="print-landscape"
        >
          <div className="hidden print:block text-center mb-2">
            <div className="font-bold text-base">FORM No. 15 — PART I</div>
            <div className="font-bold">REGISTER OF LEAVE WITH WAGES</div>
            <div className="text-[11px]">{settings.factory_name} · {settings.address} · Registration No: {settings.registration_no || "____________"} · Occupier: {settings.occupier || "____________"} · Manager: {settings.manager || "____________"}</div>
            <div className="text-[11px]">Month: {monthLabel(month)} · Year: {month.slice(0, 4)}</div>
          </div>
          {workers.length === 0 ? <Empty>No workers employed in {monthLabel(month)}.</Empty> : (
            <RegTable className="print-landscape">
              <thead>
                <tr>
                  <th>Sl.</th><th>Name of worker</th><th>Worker ID</th><th>Gender</th><th>Father / spouse</th><th>DOB</th><th>Date of entry</th><th>Designation</th>
                  <th>Opening balance (days)</th><th>Leave earned (days)</th><th>Leave availed from</th><th>Leave availed to</th><th>Availed days (working)</th><th>Balance (days)</th><th>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {workers.map((w) => {
                  const c = calc(w.id);
                  const openingAuto = c.hasPrev;
                  return (
                    <tr key={w.id}>
                      <td>{w.serial}</td>
                      <td className="font-semibold whitespace-nowrap">{w.name}</td>
                      <td>{w.worker_id}</td>
                      <td className="whitespace-nowrap">{w.gender}</td>
                      <td>{w.father_spouse}</td>
                      <td className="whitespace-nowrap">{fmtDate(w.dob)}</td>
                      <td className="whitespace-nowrap">{fmtDate(w.doj)}</td>
                      <td>{w.designation}</td>
                      <td className="text-right">
                        {openingAuto ? (
                          <span className="inline-block min-w-[50px] text-right bg-slate-100 border border-slate-300 rounded px-1.5 py-0.5">{c.opening}</span>
                        ) : (
                          <>
                            <input
                              type="number" step="0.5" inputMode="decimal"
                              className="w-20 text-right bg-[#fff8dc] border border-amber-400/60 rounded px-1 py-0.5 text-xs no-print"
                              value={val(w.id, "opening", c.entry?.leave_opening_typed === null || c.entry?.leave_opening_typed === undefined ? "" : String(c.entry.leave_opening_typed))}
                              placeholder="0"
                              onChange={(e) => setVal(w.id, "opening", e.target.value)}
                              onBlur={async (e) => { await commit(w.id, { leave_opening_typed: e.target.value === "" ? null : num(e.target.value) }); clearVal(w.id, "opening"); }}
                              title="Opening balance of the earliest month — carried to later months"
                            />
                            <span className="hidden print:inline">{c.opening}</span>
                          </>
                        )}
                      </td>
                      <td className="text-right">
                        <input
                          type="number" step="0.5" inputMode="decimal"
                          className="w-20 text-right bg-[#fff8dc] border border-amber-400/60 rounded px-1 py-0.5 text-xs no-print"
                          value={val(w.id, "earned", String(c.entry?.leave_earned ?? ""))}
                          placeholder="0"
                          onChange={(e) => setVal(w.id, "earned", e.target.value)}
                          onBlur={async (e) => { await commit(w.id, { leave_earned: num(e.target.value) }); clearVal(w.id, "earned"); }}
                        />
                        <span className="hidden print:inline">{c.earned}</span>
                      </td>
                      <td>
                        <YDate
                          type="date"
                          className="!py-0.5 !text-xs !w-[130px] no-print"
                          value={val(w.id, "leave_from", c.entry?.leave_from ?? "")}
                          onChange={(e) => { setVal(w.id, "leave_from", e.target.value); void onDateChange(w.id, "leave_from", e.target.value); }}
                        />
                        <span className="hidden print:inline">{fmtDate(c.entry?.leave_from)}</span>
                      </td>
                      <td>
                        <YDate
                          type="date"
                          className="!py-0.5 !text-xs !w-[130px] no-print"
                          value={val(w.id, "leave_to", c.entry?.leave_to ?? "")}
                          onChange={(e) => { setVal(w.id, "leave_to", e.target.value); void onDateChange(w.id, "leave_to", e.target.value); }}
                        />
                        <span className="hidden print:inline">{fmtDate(c.entry?.leave_to)}</span>
                      </td>
                      <td className="text-right"><span className="inline-block min-w-[40px] text-right bg-slate-100 border border-slate-300 rounded px-1.5 py-0.5">{c.availed}</span></td>
                      <td className="text-right font-bold">{c.balance}</td>
                      <td>
                        <input
                          className="w-full min-w-[90px] bg-[#fff8dc] border border-amber-400/60 rounded px-1 py-0.5 text-xs no-print"
                          value={val(w.id, "remarks", c.entry?.remarks ?? "")}
                          onChange={(e) => setVal(w.id, "remarks", e.target.value)}
                          onBlur={async (e) => { await commit(w.id, { remarks: e.target.value }); clearVal(w.id, "remarks"); }}
                        />
                        <span className="hidden print:inline">{c.entry?.remarks ?? ""}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </RegTable>
          )}
          <div className="text-[10px] text-slate-500 mt-2 flex justify-between">
            <span>Grey = auto (opening from previous month's closing balance; availed days auto from From/To, working days only; balance = opening + earned − availed)</span>
            <span>Printed on {printedOn}</span>
          </div>
        </Card>
      </div>

      {/* ============================== PART II ============================== */}
      <div className={cx("print-area", tab !== "part2" && "hidden print:block")}>
        <Card title={`Part II — Wages for the leave period — ${monthLabel(month)}`} className="mt-3 print-landscape">
          <div className="hidden print:block text-center mb-2">
            <div className="font-bold text-base">FORM No. 15 — PART II</div>
            <div className="font-bold">REGISTER OF LEAVE WITH WAGES — WAGES FOR THE LEAVE PERIOD</div>
            <div className="text-[11px]">{settings.factory_name} · {settings.address} · Registration No: {settings.registration_no || "____________"}</div>
            <div className="text-[11px]">Month: {monthLabel(month)} · Year: {month.slice(0, 4)} · Number of workers employed: Men {counts.men}, Women {counts.women}, Male Adolescent {counts.male_adolescent}, Female Adolescent {counts.female_adolescent}</div>
          </div>
          <div className="mb-2 text-[11px] text-slate-600 no-print">
            Workers employed this month (auto from Form 12 gender &amp; joining/exit dates): <b>Men {counts.men}</b> · <b>Women {counts.women}</b> · <b>Male Adolescent {counts.male_adolescent}</b> · <b>Female Adolescent {counts.female_adolescent}</b> · Total {payroll.rows.length}
          </div>
          {payroll.rows.length === 0 ? <Empty>No workers employed in {monthLabel(month)}.</Empty> : (
            <RegTable className="print-landscape">
              <thead>
                <tr>
                  <th>Sl.</th><th>Name of worker</th><th>Worker ID</th><th>Gender</th><th>Designation</th><th>Date of entry</th>
                  <th className="text-right">Days worked</th><th className="text-right">Leave days</th><th className="text-right">Paid days / days for Form 15</th>
                  <th className="text-right">Basic wages (Rs)</th><th className="text-right">Leave &amp; holiday wages (Rs)</th><th className="text-right">Total wages (Rs)</th>
                  <th className="text-right">Normal rate (Rs)</th><th className="text-right">Cash equivalent of leave (Rs)</th><th>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {payroll.rows.map((r) => {
                  const w = allWorkers.find((x) => x.id === r.worker_id);
                  const c = calc(r.worker_id);
                  return (
                    <tr key={r.worker_id}>
                      <td>{r.serial}</td>
                      <td className="font-semibold whitespace-nowrap">{r.name}</td>
                      <td>{r.worker_id_no}</td>
                      <td>{r.gender}</td>
                      <td>{r.designation}</td>
                      <td className="whitespace-nowrap">{fmtDate(w?.doj)}</td>
                      <td className="text-right">{r.days_worked}</td>
                      <td className="text-right">{r.leave_days}</td>
                      <td className="text-right font-semibold">{r.days_for_form15}</td>
                      <td className="text-right">{inr(r.basic_wages)}</td>
                      <td className="text-right">{inr(r.leave_holiday_wages)}</td>
                      <td className="text-right font-bold">{inr(r.total_wages)}</td>
                      <td className="text-right">{inr(r.normal_rate)}</td>
                      <td className="text-right">{inr(r.cash_equivalent_leave)}</td>
                      <td>{c.entry?.remarks ?? ""}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold">
                  <td colSpan={6}>TOTAL — {payroll.totals.workers} workers</td>
                  <td className="text-right">{payroll.totals.days_worked}</td>
                  <td className="text-right">{payroll.rows.reduce((a, r) => a + r.leave_days, 0)}</td>
                  <td className="text-right">{payroll.totals.days_for_form15}</td>
                  <td className="text-right">{inr(payroll.totals.basic_wages)}</td>
                  <td className="text-right">{inr(payroll.totals.leave_holiday_wages)}</td>
                  <td className="text-right">{inr(payroll.totals.total_wages)}</td>
                  <td></td><td></td><td></td>
                </tr>
              </tfoot>
            </RegTable>
          )}
          <div className="text-[10px] text-slate-500 mt-2">
            Days worked, leave days, wages, normal rate and cash equivalent are auto from Payroll. {service480Note(workers, printedOn)}
          </div>
        </Card>
      </div>
    </div>
  );
}

function service480Note(workers: Worker[], today: string): string {
  const done = workers.filter((w) => service480Status(w.doj, today).completed).length;
  return `480-day service completed: ${done} of ${workers.length} workers employed this month.`;
}
