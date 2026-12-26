import { useMemo, useState } from "react";
import { useStore } from "@/lib/kar/store";
import { getFactorySettings } from "@/lib/kar/derive";
import { useEnsureMonth } from "@/lib/kar/useMonthSetup";
import { computePayroll, isActiveInMonth, type PayrollRow } from "@/lib/kar/payroll";
import { fmtDate, monthLabel, monthEnd, monthStart } from "@/lib/kar/dates";
import { downloadCsv } from "@/lib/kar/db";
import { useExportKey } from "@/lib/kar/shortcuts";
import { Badge, Btn, Card, Empty, Modal, PageHead, PrintButton, RegTable, Stat, useMonth } from "@/components/kar/ui";
import type { AttendanceEntry, FactorySettings, FestivalHoliday, NationalHoliday, Shift, WageWeekRate, Worker } from "@/lib/kar/types";
import { Download } from "lucide-react";

const inr = (n: number) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });
const inr2 = (n: number) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export default function Payroll() {
  const { rows } = useStore();
  const [month, setMonth] = useMonth();
  useEnsureMonth(month);
  const [openRow, setOpenRow] = useState<PayrollRow | null>(null);

  const settings: FactorySettings = useMemo(() => getFactorySettings(rows), [rows]);
  const shifts = (rows.shifts ?? []) as Shift[];
  const workers = (rows.workers ?? []) as Worker[];
  const national = ((rows.national_holidays ?? []) as NationalHoliday[]).filter((h) => h.month === month);
  const festival = ((rows.festival_holidays ?? []) as FestivalHoliday[]).filter((h) => h.month === month);
  const entries = ((rows.attendance_entries ?? []) as AttendanceEntry[]).filter((e) => e.month === month);
  const weekRates = ((rows.wage_week_rates ?? []) as WageWeekRate[]).filter((r) => r.month === month);

  const result = useMemo(
    () =>
      computePayroll({
        month, workers, settings, shifts,
        nationalHolidays: national, festivalHolidays: festival, entries, weekRates,
      }),
    [month, workers, settings, shifts, national, festival, entries, weekRates],
  );
  const weekCount = result.weeks.length;

  const exportCsv = () => {
    const out = result.rows.map((r) => {
      const o: Record<string, unknown> = {
        sl: r.serial, name: r.name, worker_id: r.worker_id_no, gender: r.gender, designation: r.designation, pay_type: r.pay_type, shift: r.shift,
        shift_commences: r.shift_start, shift_rest: r.shift_rest, shift_ends: r.shift_end, shift_hours: r.shift_hours, active: "Yes",
        days_employed: r.days_employed,
      };
      r.weekly_worked.forEach((v, i) => (o[`days_worked_wk${i + 1}`] = v));
      Object.assign(o, {
        days_worked_total: r.days_worked, weekly_offs_paid: r.wo_paid, weekly_offs_unpaid: r.wo_unpaid, national_holidays_paid: r.nh_paid,
        national_holidays_unpaid: r.nh_unpaid, festival_holidays_paid: r.fh_paid, festival_holidays_unpaid: r.fh_unpaid,
        el: r.el, cl: r.cl, ml: r.ml, ol: r.ol, absent_lop: r.absent_days, worked_on_national_holiday: r.worked_on_nh, worked_on_festival_holiday: r.worked_on_fh,
        paid_days: r.paid_days, days_for_form15: r.days_for_form15,
      });
      r.weekly_rates.forEach((v, i) => (o[`weekly_rate_wk${i + 1}`] = v));
      r.weekly_pay_not_worked.forEach((v, i) => (o[`paid_not_worked_wk${i + 1}`] = v));
      Object.assign(o, {
        basic_wages: r.basic_wages, leave_holiday_wages: r.leave_holiday_wages, total_wages: r.total_wages, normal_rate: r.normal_rate,
        cash_equivalent_leave: r.cash_equivalent_leave, pf_employee: r.pf, esi_employee: r.esi, lwf: r.lwf, total_deductions: r.total_deductions, net_payable: r.net_payable,
      });
      return o;
    });
    downloadCsv(`payroll-${month}`, out);
  };
  useExportKey(exportCsv);

  const t = result.totals;

  return (
    <div>
      <PageHead
        title="Payroll — monthly summary"
        sub="Automatic for workers employed during the month. Wage weeks run Saturday to Friday (configurable) and day-wage rates are typed per week. Basic = monthly: ROUND(salary × employed days / days in month − (absent + unpaid WO/holidays if rules apply) × salary / divisor); daily: ROUND(Σ days worked × week rate). PF = ROUND(MIN(wage basis, ceiling) × rate); ESI = ROUNDUP(total wages × rate) when total wages ≤ limit and ESI applies. Keys: [ / ] month, E CSV, P print."
        month={month}
        onMonth={setMonth}
      >
        <PrintButton />
        <Btn variant="outline" onClick={exportCsv}><Download size={15} /> CSV</Btn>
      </PageHead>

      {result.errors.length > 0 && (
        <div className="mb-3 rounded-md border border-red-300 bg-red-50 p-2 text-xs text-red-800 no-print">
          <b>Validation ({result.errors.length}):</b> {result.errors.slice(0, 8).join(" · ")}{result.errors.length > 8 ? " …" : ""}
        </div>
      )}

      <div className="print-area">
        <div className="hidden print:block text-center mb-2">
          <div className="font-bold text-base">{settings.factory_name}</div>
          <div className="text-[11px]">Payroll / Wage Register for {monthLabel(month)} ({fmtDate(monthStart(month))} to {fmtDate(monthEnd(month))})</div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-3">
          <Stat label="Workers" value={t.workers} />
          <Stat label="Days worked" value={t.days_worked} />
          <Stat label="Paid days" value={t.paid_days} />
          <Stat label="Total wages (Rs)" value={inr(t.total_wages)} tone="green" />
          <Stat label="Net payable (Rs)" value={inr(t.net_payable)} />
          <Stat label="Basic wages (Rs)" value={inr(t.basic_wages)} />
          <Stat label="Leave & holiday wages (Rs)" value={inr(t.leave_holiday_wages)} />
          <Stat label="PF (employee) (Rs)" value={inr(t.pf)} />
          <Stat label="ESI (employee) (Rs)" value={inr(t.esi)} />
          <Stat label="Total deductions (Rs)" value={inr(t.total_deductions + t.lwf)} />
        </div>

        {result.rows.length === 0 ? (
          <Empty>No workers employed in {monthLabel(month)}. Add workers on Form 12 and set their joining dates.</Empty>
        ) : (
          <div className="overflow-x-auto border border-slate-300 rounded-md bg-white">
            <table className="text-[11px] border-collapse print-landscape [&_th]:border [&_th]:border-slate-300 [&_td]:border [&_td]:border-slate-300 [&_th]:px-1 [&_th]:py-0.5 [&_th]:bg-slate-100 [&_th]:whitespace-nowrap [&_td]:px-1 [&_td]:py-0.5 [&_td]:whitespace-nowrap [&_td]:text-right [&_td.l]:text-left">
              <thead>
                <tr>
                  <th rowSpan={2} className="l sticky left-0 z-10">Worker</th>
                  <th rowSpan={2}>Pay type / shift</th>
                  <th rowSpan={2}>Days employed</th>
                  <th colSpan={weekCount}>Days worked — wage week</th>
                  <th rowSpan={2}>Days worked total</th>
                  <th colSpan={2}>Weekly offs</th>
                  <th colSpan={2}>National hol.</th>
                  <th colSpan={2}>Festival hol.</th>
                  <th colSpan={4}>Leave</th>
                  <th rowSpan={2}>Absent / LOP</th>
                  <th colSpan={2}>Worked on holiday</th>
                  <th rowSpan={2}>Paid days</th>
                  <th rowSpan={2}>Days for Form 15</th>
                  <th colSpan={weekCount}>Weekly rate (Rs)</th>
                  <th colSpan={weekCount}>Paid-not-worked days — week</th>
                  <th rowSpan={2}>Basic wages</th>
                  <th rowSpan={2}>Leave &amp; holiday wages</th>
                  <th rowSpan={2}>Total wages</th>
                  <th rowSpan={2}>PF</th>
                  <th rowSpan={2}>ESI</th>
                  <th rowSpan={2}>LWF</th>
                  <th rowSpan={2}>Total deductions</th>
                  <th rowSpan={2}>Net payable</th>
                </tr>
                <tr>
                  {result.weeks.map((w) => <th key={w.week} className="text-center">W{w.week}</th>)}
                  <th className="text-center">Paid</th><th className="text-center">Unpaid</th>
                  <th className="text-center">Paid</th><th className="text-center">Unpaid</th>
                  <th className="text-center">Paid</th><th className="text-center">Unpaid</th>
                  <th className="text-center">EL</th><th className="text-center">CL</th><th className="text-center">ML</th><th className="text-center">OL</th>
                  <th className="text-center">NH</th><th className="text-center">FH</th>
                  {result.weeks.map((w) => <th key={w.week} className="text-center">W{w.week}</th>)}
                  {result.weeks.map((w) => <th key={w.week} className="text-center">W{w.week}</th>)}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r) => {
                  const w = workers.find((x) => x.id === r.worker_id);
                  const joinedMid = w && w.doj > monthStart(month);
                  const exitedMid = w && w.exit_date && w.exit_date < monthEnd(month) && w.exit_date >= monthStart(month);
                  return (
                    <tr key={r.worker_id} className="cursor-pointer hover:bg-amber-50/40 no-print-hover" onClick={() => setOpenRow(r)}>
                      <td className="l sticky left-0 bg-white z-10">
                        <div className="font-semibold">{r.serial}. {r.name}</div>
                        <div className="text-[10px] text-slate-500">{r.worker_id_no} · {r.gender} · {r.designation}</div>
                        {(joinedMid || exitedMid) && <div className="text-[10px]">{joinedMid && <Badge tone="blue">Joined {fmtDate(w!.doj)}</Badge>} {exitedMid && <Badge tone="amber">Exit {fmtDate(w!.exit_date)}</Badge>}</div>}
                      </td>
                      <td className="l">{r.pay_type}<div className="text-[10px] text-slate-500">{r.shift} {r.shift_start ? `(${r.shift_start}–${r.shift_end})` : ""}</div></td>
                      <td>{r.days_employed}</td>
                      {r.weekly_worked.map((v, i) => <td key={i}>{v}</td>)}
                      <td className="font-semibold">{r.days_worked}</td>
                      <td>{r.wo_paid}</td><td className={r.wo_unpaid ? "text-red-700 font-semibold" : ""}>{r.wo_unpaid}</td>
                      <td>{r.nh_paid}</td><td className={r.nh_unpaid ? "text-red-700 font-semibold" : ""}>{r.nh_unpaid}</td>
                      <td>{r.fh_paid}</td><td className={r.fh_unpaid ? "text-red-700 font-semibold" : ""}>{r.fh_unpaid}</td>
                      <td>{r.el}</td><td>{r.cl}</td><td>{r.ml}</td><td>{r.ol}</td>
                      <td className={r.absent_days ? "text-red-700 font-semibold" : ""}>{r.absent_days}</td>
                      <td>{r.worked_on_nh}</td><td>{r.worked_on_fh}</td>
                      <td className="font-semibold">{r.paid_days}</td>
                      <td>{r.days_for_form15}</td>
                      {r.weekly_rates.map((v, i) => <td key={i}>{inr(v)}</td>)}
                      {r.weekly_pay_not_worked.map((v, i) => <td key={i}>{v}</td>)}
                      <td>{inr(r.basic_wages)}</td>
                      <td>{inr(r.leave_holiday_wages)}</td>
                      <td className="font-bold">{inr(r.total_wages)}</td>
                      <td>{inr(r.pf)}</td>
                      <td>{inr(r.esi)}</td>
                      <td>{inr(r.lwf)}</td>
                      <td>{inr(r.total_deductions)}</td>
                      <td className="font-bold">{inr(r.net_payable)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold">
                  <td className="l sticky left-0 bg-slate-100 z-10" colSpan={3}>TOTAL ({t.workers} workers) — Men {result.genderCounts.men}, Women {result.genderCounts.women}, Male Adol. {result.genderCounts.male_adolescent}, Female Adol. {result.genderCounts.female_adolescent}</td>
                  <td colSpan={weekCount}></td>
                  <td>{t.days_worked}</td>
                  <td colSpan={12}></td>
                  <td>{t.paid_days}</td>
                  <td>{t.days_for_form15}</td>
                  <td colSpan={weekCount * 2}></td>
                  <td>{inr(t.basic_wages)}</td>
                  <td>{inr(t.leave_holiday_wages)}</td>
                  <td>{inr(t.total_wages)}</td>
                  <td>{inr(t.pf)}</td>
                  <td>{inr(t.esi)}</td>
                  <td>{inr(t.lwf)}</td>
                  <td>{inr(t.total_deductions)}</td>
                  <td>{inr(t.net_payable)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <div className="mt-2 hidden print:block text-[10px]">
          PF: rate {(Number(settings.pf_rate) * 100).toFixed(2)}%, ceiling Rs {inr(settings.pf_ceiling)} · ESI: rate {(Number(settings.esi_rate) * 100).toFixed(2)}%, limit Rs {inr(settings.esi_limit)} · LWF Rs {inr(settings.lwf)} · Rules: weekly off {settings.weekly_off_rule}, holiday {settings.holiday_rule}, min days {settings.min_days_for_weekly_off}
        </div>
      </div>
      <p className="text-[11px] text-slate-500 mt-2 no-print">Tap a worker row to see the full wage calculation. Rates, pay type, shifts and ESI flag are set on Form 12 / Attendance (set once). Weekly-off day and pay rules are in Factory Settings.</p>

      <Modal open={!!openRow} title={openRow ? `Wage calculation — ${openRow.serial}. ${openRow.name}` : ""} onClose={() => setOpenRow(null)} wide>
        {openRow && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <div><b>Worker ID:</b> {openRow.worker_id_no}</div>
              <div><b>Pay type:</b> {openRow.pay_type}</div>
              <div><b>Shift:</b> {openRow.shift} ({openRow.shift_start || "—"} / rest {openRow.shift_rest || "—"} / {openRow.shift_end || "—"}) · {openRow.shift_hours}h</div>
              <div><b>ESI applies:</b> {openRow.esi_applies ? "Yes" : "No"}</div>
            </div>
            <RegTable>
              <thead><tr><th>Wage week</th><th>Week dates</th><th className="text-right">Days in month</th><th className="text-right">Days worked</th><th className="text-right">Rate (Rs)</th><th className="text-right">Paid-not-worked days</th><th className="text-right">Wages (Rs)</th></tr></thead>
              <tbody>
                {result.weeks.map((wk, i) => (
                  <tr key={wk.week}>
                    <td>Week {wk.week}</td>
                    <td>{fmtDate(wk.start)} – {fmtDate(wk.end)}</td>
                    <td className="text-right">{wk.days.length}</td>
                    <td className="text-right">{openRow.weekly_worked[i]}</td>
                    <td className="text-right">{inr(openRow.weekly_rates[i])}</td>
                    <td className="text-right">{openRow.weekly_pay_not_worked[i]}</td>
                    <td className="text-right">{inr(openRow.weekly_worked[i] * openRow.weekly_rates[i] + openRow.weekly_pay_not_worked[i] * openRow.weekly_rates[i])}</td>
                  </tr>
                ))}
              </tbody>
            </RegTable>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              <div>Days employed: <b>{openRow.days_employed}</b></div>
              <div>Days worked: <b>{openRow.days_worked}</b> (on NH: {openRow.worked_on_nh}, on FH: {openRow.worked_on_fh})</div>
              <div>Paid WO: <b>{openRow.wo_paid}</b> · Unpaid WO: <b>{openRow.wo_unpaid}</b></div>
              <div>Paid NH: <b>{openRow.nh_paid}</b> · Unpaid NH: <b>{openRow.nh_unpaid}</b></div>
              <div>Paid FH: <b>{openRow.fh_paid}</b> · Unpaid FH: <b>{openRow.fh_unpaid}</b></div>
              <div>Leave — EL {openRow.el}, CL {openRow.cl}, ML {openRow.ml}, OL {openRow.ol}</div>
              <div>Absent / LOP: <b>{openRow.absent_days}</b></div>
              <div>Paid days: <b>{openRow.paid_days}</b> · For Form 15: <b>{openRow.days_for_form15}</b></div>
              <div>Normal rate: <b>Rs {inr2(openRow.normal_rate)}</b></div>
            </div>
            <RegTable>
              <tbody>
                <tr><td>Basic wages</td><td className="text-right font-semibold">Rs {inr(openRow.basic_wages)}</td><td>Leave &amp; holiday wages (daily workers)</td><td className="text-right">Rs {inr(openRow.leave_holiday_wages)}</td></tr>
                <tr><td>Total wages</td><td className="text-right font-bold">Rs {inr(openRow.total_wages)}</td><td>Cash equivalent of leave</td><td className="text-right">Rs {inr(openRow.cash_equivalent_leave)}</td></tr>
                <tr><td>PF (employee) {((Number(settings.pf_rate) || 0) * 100).toFixed(2)}%</td><td className="text-right">Rs {inr(openRow.pf)}</td><td>ESI (employee)</td><td className="text-right">Rs {inr(openRow.esi)}</td></tr>
                <tr><td>LWF</td><td className="text-right">Rs {inr(openRow.lwf)}</td><td>Total deductions</td><td className="text-right">Rs {inr(openRow.total_deductions)}</td></tr>
                <tr><td className="font-bold">Net payable</td><td className="text-right font-bold">Rs {inr(openRow.net_payable)}</td><td></td><td></td></tr>
              </tbody>
            </RegTable>
            <p className="text-[11px] text-slate-500">Monthly basic = ROUND(salary × days employed / days in month − (absent days {settings.apply_rules_to_monthly ? "+ unpaid WO/holidays " : ""}) × salary / divisor, 0). Daily basic = ROUND(Σ days worked in week × week rate, 0). PF = ROUND(MIN({openRow.pay_type === "Monthly" ? "salary" : "total wages"}, Rs {inr(settings.pf_ceiling)}) × {(Number(settings.pf_rate) * 100).toFixed(2)}%, 0). ESI = ROUNDUP(total wages × {(Number(settings.esi_rate) * 100).toFixed(2)}%, 0) if total wages ≤ Rs {inr(settings.esi_limit)} and ESI applies.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
