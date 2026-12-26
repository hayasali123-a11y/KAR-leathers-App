import { useMemo, useState } from "react";
import { useStore } from "@/lib/kar/store";
import { getFactorySettings, sortWorkers } from "@/lib/kar/derive";
import { useEnsureMonth } from "@/lib/kar/useMonthSetup";
import { form25DayStatuses, isActiveInMonth } from "@/lib/kar/payroll";
import { fmtDate, monthDays, monthEnd, monthLabel, monthStart, weekdayName, WEEKDAY_SHORT, dow, todayISO } from "@/lib/kar/dates";
import { downloadCsv } from "@/lib/kar/db";
import { useExportKey } from "@/lib/kar/shortcuts";
import { Badge, Btn, Card, Empty, PageHead, PrintButton, useMonth, cx } from "@/components/kar/ui";
import type { AttendanceEntry, FactorySettings, FestivalHoliday, Form25Remark, NationalHoliday, Shift, Worker } from "@/lib/kar/types";
import { Download } from "lucide-react";

export default function Form25() {
  const { rows, upsert } = useStore();
  const [month, setMonth] = useMonth();
  useEnsureMonth(month);
  const [draft, setDraft] = useState<Record<string, string>>({});

  const settings: FactorySettings = useMemo(() => getFactorySettings(rows), [rows]);
  const shifts = (rows.shifts ?? []) as Shift[];
  const allWorkers = useMemo(() => sortWorkers(rows) as Worker[], [rows]);
  const workers = useMemo(() => allWorkers.filter((w) => isActiveInMonth(w, month)), [allWorkers, month]);
  const national = useMemo(() => ((rows.national_holidays ?? []) as NationalHoliday[]).filter((h) => h.month === month), [rows.national_holidays, month]);
  const festival = useMemo(() => ((rows.festival_holidays ?? []) as FestivalHoliday[]).filter((h) => h.month === month).sort((a, b) => a.date.localeCompare(b.date)), [rows.festival_holidays, month]);
  const entries = useMemo(() => ((rows.attendance_entries ?? []) as AttendanceEntry[]).filter((e) => e.month === month), [rows.attendance_entries, month]);
  const remarks = (rows.form25_remarks ?? []) as Form25Remark[];

  const days = useMemo(() => monthDays(month), [month]);
  const nationalSet = useMemo(() => new Set(national.map((h) => h.date)), [national]);
  const festivalSet = useMemo(() => new Set(festival.map((h) => h.date)), [festival]);

  const grids = useMemo(
    () =>
      workers.map((w) => {
        const statuses = form25DayStatuses(w, month, settings, national, festival, entries);
        const totals: Record<string, number> = { P: 0, A: 0, WO: 0, NH: 0, FH: 0, EL: 0, CL: 0, ML: 0, OL: 0 };
        for (const s of statuses) if (s.status in totals) totals[s.status]++;
        const shift = shifts.find((sh) => sh.name === (w.shift || (w.pay_type === "Monthly" ? settings.default_shift_monthly : settings.default_shift_daily)));
        return { worker: w, statuses, totals, shift };
      }),
    [workers, month, settings, national, festival, entries, shifts],
  );

  const remarkValue = (w: Worker) => {
    if (draft[w.id] !== undefined) return draft[w.id];
    return remarks.find((r) => r.worker_id === w.id && r.month === month)?.remarks ?? "";
  };
  const saveRemark = async (w: Worker, v: string) => {
    await upsert("form25_remarks", { id: `${w.id}|${month}`, worker_id: w.id, month, remarks: v });
    setDraft((d) => { const n = { ...d }; delete n[w.id]; return n; });
  };

  const exportCsv = () => {
    const out = grids.map((g) => {
      const o: Record<string, unknown> = {
        sl: g.worker.serial, name: g.worker.name, worker_id: g.worker.worker_id, designation: g.worker.designation, gender: g.worker.gender,
        shift: g.shift?.name ?? "", work_commences: g.shift?.commence ?? "", rest_interval: g.shift?.rest ?? "", work_ends: g.shift?.end ?? "",
      };
      g.statuses.forEach((s, i) => (o[`day_${i + 1}`] = s.status));
      Object.assign(o, { ...g.totals, total_P_A_WO_holidays: g.totals.P + g.totals.A + g.totals.WO + g.totals.NH + g.totals.FH, remarks: remarkValue(g.worker) });
      return o;
    });
    downloadCsv(`form25-${month}`, out);
  };
  useExportKey(exportCsv);

  const statusClass = (s: string) => {
    if (s === "P") return "text-emerald-800 font-bold";
    if (s === "A") return "text-red-700 font-semibold";
    if (s === "WO") return "text-slate-400";
    if (s === "NH" || s === "FH") return "text-amber-700 font-semibold";
    if (s === "EL" || s === "CL" || s === "ML" || s === "OL") return "text-sky-800 font-semibold";
    return "text-slate-300";
  };

  return (
    <div>
      <PageHead
        title="Form 25 — Muster Roll and Register of Compensatory Holidays"
        sub="Tamil Nadu Factories Rules, 1950. The daily grid is automatic from Attendance: P present, A absent, WO weekly off, NH national holiday, FH festival holiday, EL/CL/ML/OL leave. Attendance is entered once, on the Attendance screen — Form 25 follows. Keys: [ / ] month, E CSV, P print."
        month={month}
        onMonth={setMonth}
      >
        <PrintButton />
        <Btn variant="outline" onClick={exportCsv}><Download size={15} /> CSV</Btn>
      </PageHead>

      <div className="print-area">
        <div className="hidden print:block text-center mb-2">
          <div className="font-bold text-base">FORM No. 25</div>
          <div className="font-bold">MUSTER ROLL AND REGISTER OF COMPENSATORY HOLIDAYS</div>
          <div className="text-[10px]">[Prescribed under Rule 97 of the Tamil Nadu Factories Rules, 1950]</div>
          <div className="text-[11px] mt-1">Name and Address of the Factory: <b>{settings.factory_name}</b>, {settings.address} · Registration No: {settings.registration_no || "____________"} · Occupier: {settings.occupier || "____________"} · Manager: {settings.manager || "____________"}</div>
          <div className="text-[11px]">Period: From {fmtDate(monthStart(month))} to {fmtDate(monthEnd(month))} ({monthLabel(month)})</div>
        </div>

        <Card title="Approved festival holidays for the month (with proceedings)" className="mb-3 print-landscape">
          <div className="hidden print:block text-[11px] font-bold mb-1">Approved Festival Holidays under Section 55 / Tamil Nadu Factories Rules — proceedings details</div>
          {festival.length === 0 ? (
            <div className="text-xs text-slate-500 no-print">No approved festival holidays for {monthLabel(month)}. Add up to 5 in <b>Factory Settings</b> for this month (shown on Form 25).</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse [&_th]:border [&_th]:border-slate-300 [&_td]:border [&_td]:border-slate-300 [&_th]:px-1.5 [&_th]:py-1 [&_th]:bg-slate-100 max-w-4xl">
                <thead><tr><th>Sl.</th><th>Date</th><th>Day</th><th>Festival holiday</th><th>Proceedings No.</th><th>Proceedings date</th></tr></thead>
                <tbody>
                  {festival.map((h, i) => (
                    <tr key={h.id}>
                      <td>{i + 1}</td>
                      <td className="whitespace-nowrap">{fmtDate(h.date)}</td>
                      <td>{weekdayName(h.date)}</td>
                      <td>{h.name}</td>
                      <td>{h.proceedings_no || "—"}</td>
                      <td className="whitespace-nowrap">{h.proceedings_date ? fmtDate(h.proceedings_date) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="hidden print:block text-[10px] mt-2">
            <b>National holidays this month:</b> {national.length ? national.map((h) => `${fmtDate(h.date)} ${h.name}`).join("; ") : "—"}
          </div>
        </Card>

        {workers.length === 0 ? (
          <Empty>No workers employed in {monthLabel(month)}. Add workers on Form 12 first.</Empty>
        ) : (
          <div className="overflow-x-auto border border-slate-300 rounded-md bg-white">
            <table className="text-[10px] border-collapse print-landscape [&_th]:border [&_th]:border-slate-300 [&_td]:border [&_td]:border-slate-300 [&_th]:px-0.5 [&_th]:py-0.5 [&_th]:bg-slate-100 [&_td]:px-0.5 [&_td]:py-0.5">
              <thead>
                <tr>
                  <th rowSpan={2}>Sl.</th><th rowSpan={2}>Name of worker</th><th rowSpan={2}>Worker ID</th><th rowSpan={2}>Designation</th>
                  <th colSpan={4}>Shift timings</th>
                  <th colSpan={days.length}>Day of month</th>
                  <th colSpan={9}>Totals</th>
                  <th rowSpan={2}>Remarks / compensatory holiday</th>
                </tr>
                <tr>
                  <th>Shift</th><th>Commences</th><th>Rest</th><th>Ends</th>
                  {days.map((d) => (
                    <th key={d} className={cx("text-center w-6", dow(d) === settings.weekly_off_day ? "bg-slate-200" : nationalSet.has(d) || festivalSet.has(d) ? "bg-amber-100" : "")}>
                      <div>{Number(d.slice(8))}</div>
                      <div className="text-[8px] font-normal">{WEEKDAY_SHORT[dow(d)][0]}</div>
                    </th>
                  ))}
                  <th className="text-center">P</th><th className="text-center">A</th><th className="text-center">WO</th><th className="text-center">NH</th><th className="text-center">FH</th>
                  <th className="text-center">EL</th><th className="text-center">CL</th><th className="text-center">ML</th><th className="text-center">OL</th>
                </tr>
              </thead>
              <tbody>
                {grids.map((g) => (
                  <tr key={g.worker.id}>
                    <td>{g.worker.serial}</td>
                    <td className="font-semibold whitespace-nowrap">{g.worker.name}</td>
                    <td className="whitespace-nowrap">{g.worker.worker_id}</td>
                    <td className="whitespace-nowrap">{g.worker.designation}</td>
                    <td className="whitespace-nowrap">{g.shift?.name ?? "—"}</td>
                    <td className="whitespace-nowrap">{g.shift?.commence ?? "—"}</td>
                    <td className="whitespace-nowrap">{g.shift?.rest ?? "—"}</td>
                    <td className="whitespace-nowrap">{g.shift?.end ?? "—"}</td>
                    {g.statuses.map((s) => (
                      <td key={s.date} className={cx("text-center", statusClass(s.status), s.dayType === "WO" ? "bg-slate-100" : s.dayType !== "WORK" ? "bg-amber-50" : "")} title={`${fmtDate(s.date)} — ${s.status}`}>
                        {s.status}
                      </td>
                    ))}
                    <td className="text-center font-bold">{g.totals.P}</td>
                    <td className={cx("text-center", g.totals.A ? "text-red-700 font-semibold" : "")}>{g.totals.A}</td>
                    <td className="text-center">{g.totals.WO}</td>
                    <td className="text-center">{g.totals.NH}</td>
                    <td className="text-center">{g.totals.FH}</td>
                    <td className="text-center">{g.totals.EL}</td>
                    <td className="text-center">{g.totals.CL}</td>
                    <td className="text-center">{g.totals.ML}</td>
                    <td className="text-center">{g.totals.OL}</td>
                    <td>
                      <input
                        className="w-full min-w-[110px] bg-[#fff8dc] border border-amber-400/60 rounded px-1 py-0.5 text-[10px] no-print"
                        value={remarkValue(g.worker)}
                        placeholder="—"
                        onChange={(e) => setDraft((d) => ({ ...d, [g.worker.id]: e.target.value }))}
                        onBlur={(e) => void saveRemark(g.worker, e.target.value)}
                      />
                      <span className="hidden print:inline">{remarkValue(g.worker)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-2 flex flex-wrap gap-2 items-center text-[10px] text-slate-600">
          <span><b>P</b> Present</span><span><b>A</b> Absent</span><span><b>WO</b> Weekly off</span><span><b>NH</b> National holiday</span><span><b>FH</b> Festival holiday</span>
          <span><b>EL / CL / ML / OL</b> Leave</span><span><b>-</b> Before joining</span><span><b>X</b> After exit</span>
          <Badge tone="amber">Auto from Attendance</Badge>
          <span className="text-slate-400">Remarks are typed here and saved per month. Printed on {fmtDate(todayISO())}.</span>
        </div>
      </div>
    </div>
  );
}
