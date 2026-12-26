import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useStore } from "@/lib/kar/store";
import { getFactorySettings, sortWorkers } from "@/lib/kar/derive";
import { useEnsureMonth } from "@/lib/kar/useMonthSetup";
import {
  dayStatus,
  dayTypeOf,
  effectiveWeekRate,
  isActiveInMonth,
  isCodeAllowed,
  isEmployedOn,
  type DayType,
} from "@/lib/kar/payroll";
import { downloadCsv } from "@/lib/kar/db";
import { useExportKey, useTabKeys } from "@/lib/kar/shortcuts";
import { buildWageWeeks, fmtDate, monthDays, monthEnd, monthLabel, monthStart, todayISO, WEEKDAY_SHORT, dow } from "@/lib/kar/dates";
import { Badge, Btn, Card, Empty, Field, Modal, PageHead, PrintButton, Tabs, YInput, YSelect, useMonth, cx } from "@/components/kar/ui";
import type { AttCode, AttendanceEntry, FestivalHoliday, NationalHoliday, Shift, WageWeekRate, Worker } from "@/lib/kar/types";
import { ATT_CODE_LABEL } from "@/lib/kar/types";
import { Download } from "lucide-react";

const CYCLE_WORK: AttCode[] = ["", "P", "A", "EL", "CL", "ML", "OL"];
const CYCLE_OFF: AttCode[] = ["", "P"];

const statusTone = (s: string) => {
  if (s === "P") return "bg-emerald-100 text-emerald-900 font-bold";
  if (s === "A") return "bg-red-100 text-red-800 font-semibold";
  if (s === "EL" || s === "CL" || s === "ML" || s === "OL") return "bg-sky-100 text-sky-900 font-semibold";
  if (s === "WO") return "bg-slate-100 text-slate-400";
  if (s === "NH" || s === "FH") return "bg-amber-50 text-amber-700";
  return "text-slate-300";
};

export default function Attendance() {
  const { rows, upsert, upsertMany, remove } = useStore();
  const [month, setMonth] = useMonth();
  const [tab, setTab] = useState("grid");
  useEnsureMonth(month);
  useTabKeys(["grid", "day"], setTab);

  const settings = useMemo(() => getFactorySettings(rows), [rows]);
  const shifts = (rows.shifts ?? []) as Shift[];
  const workers = useMemo(() => sortWorkers(rows).filter((w) => isActiveInMonth(w, month) || (w.doj && w.doj <= monthEnd(month))), [rows, month]);
  const allWorkers = useMemo(() => sortWorkers(rows), [rows]);
  const national = useMemo(() => ((rows.national_holidays ?? []) as NationalHoliday[]).filter((h) => h.month === month), [rows.national_holidays, month]);
  const festival = useMemo(() => ((rows.festival_holidays ?? []) as FestivalHoliday[]).filter((h) => h.month === month), [rows.festival_holidays, month]);
  const entries = useMemo(() => ((rows.attendance_entries ?? []) as AttendanceEntry[]).filter((e) => e.month === month), [rows.attendance_entries, month]);
  const weekRates = useMemo(() => ((rows.wage_week_rates ?? []) as WageWeekRate[]).filter((r) => r.month === month), [rows.wage_week_rates, month]);

  const days = useMemo(() => monthDays(month), [month]);
  const weeks = useMemo(() => buildWageWeeks(month, settings.week_start_day), [month, settings.week_start_day]);
  const nationalSet = useMemo(() => new Set(national.map((h) => h.date)), [national]);
  const festivalSet = useMemo(() => new Set(festival.map((h) => h.date)), [festival]);
  const dayCols = useMemo(
    () =>
      days.map((date) => {
        const dt = dayTypeOf(date, settings.weekly_off_day, nationalSet, festivalSet);
        const wk = weeks.find((w) => w.days.includes(date))?.week ?? 0;
        return { date, dom: Number(date.slice(8)), weekday: WEEKDAY_SHORT[dow(date)], dayType: dt, week: wk };
      }),
    [days, settings.weekly_off_day, nationalSet, festivalSet, weeks],
  );
  const entryMap = useMemo(() => new Map(entries.map((e) => [`${e.worker_id}|${e.date}`, e.code])), [entries]);

  const [setupWorker, setSetupWorker] = useState<Worker | null>(null);
  const [setupForm, setSetupForm] = useState({ pay_type: "Daily", shift: "", monthly_salary: "", day_wage: "", esi_applies: "Yes" });
  const [rateDraft, setRateDraft] = useState<Record<string, string>>({});
  const [dayViewDate, setDayViewDate] = useState(() => (month === todayISO().slice(0, 7) ? todayISO() : monthStart(month)));

  const getCode = (workerId: string, date: string) => entryMap.get(`${workerId}|${date}`);
  const currentDayType = (date: string): DayType => dayCols.find((d) => d.date === date)?.dayType ?? "WORK";

  const setCell = async (w: Worker, date: string, next: string) => {
    const dt = currentDayType(date);
    if (!isCodeAllowed(dt, next)) {
      toast.error(dt !== "WORK" ? `${dt} cells fill automatically. Only blank or P (worked) can be typed.` : "Invalid attendance code.");
      return;
    }
    const id = `${w.id}|${date}`;
    if (next === "") {
      if (entryMap.has(`${w.id}|${date}`)) await remove("attendance_entries", id);
    } else {
      await upsert("attendance_entries", { id, worker_id: w.id, date, month, code: next });
    }
  };

  const tapCell = async (w: Worker, date: string) => {
    if (!isEmployedOn(w, date)) return;
    const dt = currentDayType(date);
    const cycle = dt === "WORK" ? CYCLE_WORK : CYCLE_OFF;
    const cur = (getCode(w.id, date) ?? "") as AttCode;
    const next = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
    await setCell(w, date, next);
  };

  const markAllPresent = async (date: string) => {
    const dt = currentDayType(date);
    if (dt !== "WORK") {
      toast.info(`${fmtDate(date)} is ${dt === "WO" ? "a weekly off" : dt === "NH" ? "a national holiday" : "a festival holiday"} — it is paid automatically. Type P only for workers who actually worked.`);
      return;
    }
    const list = workers.filter((w) => isEmployedOn(w, date));
    if (!list.length) return toast.info("No worker is employed on that date.");
    await upsertMany(
      "attendance_entries",
      list.map((w) => ({ id: `${w.id}|${date}`, worker_id: w.id, date, month, code: "P" })),
    );
    toast.success(`Marked ${list.length} worker(s) present on ${fmtDate(date)}`);
  };

  const openSetup = (w: Worker) => {
    setSetupWorker(w);
    setSetupForm({
      pay_type: w.pay_type ?? "Daily", shift: w.shift ?? "", monthly_salary: String(w.monthly_salary ?? ""), day_wage: String(w.day_wage ?? ""),
      esi_applies: w.esi_applies === false ? "No" : "Yes",
    });
  };
  const saveSetup = async () => {
    if (!setupWorker) return;
    await upsert("workers", {
      id: setupWorker.id, pay_type: setupForm.pay_type, shift: setupForm.shift || (setupForm.pay_type === "Monthly" ? "Staff General" : "Labour Day"),
      monthly_salary: Number(setupForm.monthly_salary) || 0, day_wage: Number(setupForm.day_wage) || 0, esi_applies: setupForm.esi_applies !== "No",
    });
    toast.success(`${setupWorker.name}: pay setup saved (applies to every month)`);
    setSetupWorker(null);
  };

  const saveWeekRate = async (w: Worker, week: number, value: string) => {
    const id = `${w.id}|${month}|${week}`;
    await upsert("wage_week_rates", { id, worker_id: w.id, month, week, rate: value.trim() === "" ? null : Number(value) });
  };

  const exportCsv = () => {
    const out: Record<string, unknown>[] = [];
    for (const w of workers) {
      const row: Record<string, unknown> = { worker: w.name, worker_id: w.worker_id, pay_type: w.pay_type, shift: w.shift };
      for (const d of dayCols) row[`day_${d.dom}`] = dayStatus(w, d.date, getCode(w.id, d.date), d.dayType, settings);
      weeks.forEach((wk) => (row[`week_${wk.week}_rate`] = w.pay_type === "Daily" ? effectiveWeekRate(w, wk.week, weekRates.filter((r) => r.worker_id === w.id), settings.carry_forward_rate) : ""));
      out.push(row);
    }
    downloadCsv(`attendance-${month}`, out);
  };
  useExportKey(exportCsv);

  const summary = useMemo(() => {
    const counts = { P: 0, A: 0, EL: 0, CL: 0, ML: 0, OL: 0, WO: 0, NH: 0, FH: 0, blank: 0 };
    for (const w of workers) {
      for (const d of dayCols) {
        if (!isEmployedOn(w, d.date)) continue;
        const code = getCode(w.id, d.date);
        if (code) counts[code as keyof typeof counts] = (counts[code as keyof typeof counts] ?? 0) + 1;
        else counts[d.dayType === "WORK" ? "blank" : d.dayType]++;
      }
    }
    return counts;
  }, [workers, dayCols, entryMap, settings]);

  return (
    <div>
      <PageHead
        title="Attendance"
        sub="One row per worker, one code per day. Tap a cell to cycle: P → A → EL → CL → ML → OL → blank (weekly off / holiday cells only go blank ↔ P). Weekly off and holiday cells fill automatically. Set pay type, shift, salary/day wage and ESI once per worker. Keys: 1/2 tabs, [ / ] month, E CSV, P print."
        month={month}
        onMonth={setMonth}
      >
        <PrintButton />
        <Btn variant="outline" onClick={exportCsv}><Download size={15} /> CSV</Btn>
      </PageHead>

      <div className="no-print">
        <Tabs tabs={[{ key: "grid", label: `Month grid (${monthLabel(month)})` }, { key: "day", label: "Quick day view" }]} value={tab} onChange={setTab} />
      </div>

      {tab === "grid" && (
        <>
          <div className="mb-2 text-[11px] text-slate-600 no-print flex flex-wrap gap-2 items-center">
            <Badge tone="green">P</Badge> Present <Badge tone="red">A</Badge> Absent <Badge tone="blue">EL / CL / ML / OL</Badge> paid leave
            <Badge>WO / NH / FH</Badge> auto (weekly off, national holiday, festival holiday) · tap the small "P" under a day to mark all present
          </div>
          <div className="print-area overflow-x-auto border border-slate-300 rounded-md bg-white">
            <div className="hidden print:block mb-2 text-center">
              <div className="font-bold">K.A.R. Leathers (P) Ltd., Dindigul — Attendance Register — {monthLabel(month)}</div>
            </div>
            {workers.length === 0 ? (
              <Empty>No workers employed in this month. Add workers on Form 12 first.</Empty>
            ) : (
              <table className="text-[11px] border-collapse print-landscape [&_th]:border [&_th]:border-slate-300 [&_td]:border [&_td]:border-slate-300 [&_th]:px-1 [&_th]:py-0.5 [&_td]:px-0.5 [&_td]:py-0.5 [&_th]:bg-slate-100">
                <thead>
                  <tr>
                    <th rowSpan={3} className="text-left sticky left-0 z-20 bg-slate-100 min-w-[170px]">Worker</th>
                    {weeks.map((wk) => (
                      <th key={wk.week} colSpan={wk.days.length} className="text-center whitespace-nowrap">
                        Week {wk.week} <span className="font-normal text-[10px] text-slate-600">({fmtDate(wk.start).slice(0, 5)} – {fmtDate(wk.end).slice(0, 5)})</span>
                      </th>
                    ))}
                    <th colSpan={weeks.length} className="text-center">Day wage rate by week (Rs)</th>
                  </tr>
                  <tr>
                    {dayCols.map((d) => (
                      <th key={d.date} className={cx("text-center w-8", d.dayType === "WO" ? "bg-slate-200" : d.dayType !== "WORK" ? "bg-amber-100" : "")}>{d.weekday[0]}</th>
                    ))}
                    {weeks.map((wk) => (
                      <th key={wk.week} rowSpan={2} className="text-center align-bottom whitespace-nowrap">
                        Wk {wk.week}
                        <div className="font-normal text-[9px] text-slate-600">{fmtDate(wk.start).slice(0, 5)}<br />to {fmtDate(wk.end).slice(0, 5)}</div>
                      </th>
                    ))}
                  </tr>
                  <tr>
                    {dayCols.map((d) => (
                      <th key={d.date} className={cx("text-center !px-0", d.dayType === "WO" ? "bg-slate-200" : d.dayType !== "WORK" ? "bg-amber-100" : "")}>
                        <div>{d.dom}</div>
                        <div className={cx("text-[8px] leading-none h-3 font-bold", d.dayType === "NH" || d.dayType === "FH" ? "text-amber-800" : "text-slate-500")}>{d.dayType === "WORK" ? "" : d.dayType}</div>
                        {d.dayType === "WORK" && <button type="button" className="no-print text-[8px] leading-none text-emerald-700 hover:underline" onClick={() => void markAllPresent(d.date)} title={`Mark all present on ${fmtDate(d.date)}`}>all P</button>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {workers.map((w) => {
                    const myRates = weekRates.filter((r) => r.worker_id === w.id);
                    return (
                      <tr key={w.id}>
                        <td className="sticky left-0 z-10 bg-white whitespace-nowrap">
                          <button type="button" onClick={() => openSetup(w)} className="text-left no-print hover:bg-amber-50 rounded px-1 py-0.5 w-full" title="Set pay type, shift, salary / day wage, ESI">
                            <span className="font-semibold">{w.serial}. {w.name}</span>
                            <span className="block text-[10px] text-slate-500">{w.worker_id} · <Badge tone={w.pay_type === "Monthly" ? "blue" : "slate"}>{w.pay_type}</Badge> {w.pay_type === "Monthly" ? `Rs ${Number(w.monthly_salary || 0).toLocaleString("en-IN")}` : `Rs ${Number(w.day_wage || 0)}/day`}{w.esi_applies === false ? " · ESI No" : ""}</span>
                          </button>
                          <div className="hidden print:block px-1">
                            <div className="font-semibold">{w.serial}. {w.name}</div>
                            <div className="text-[9px]">{w.worker_id} · {w.pay_type}</div>
                          </div>
                        </td>
                        {dayCols.map((d) => {
                          const employed = isEmployedOn(w, d.date);
                          const code = getCode(w.id, d.date);
                          const st = dayStatus(w, d.date, code, d.dayType, settings);
                          return (
                            <td key={d.date} className={cx("text-center p-0", d.dayType === "WO" ? "bg-slate-100" : d.dayType !== "WORK" ? "bg-amber-50" : "")}>
                              {employed ? (
                                <button type="button" onClick={() => void tapCell(w, d.date)} className={cx("w-8 h-7 text-[10px] leading-none hover:ring-1 hover:ring-amber-500 no-print", statusTone(st))} title={`${w.name} · ${fmtDate(d.date)} — ${st}`}>
                                  {st === "A" && d.dayType === "WORK" && !code && settings.blank_is_absent ? <span className="text-slate-300 font-normal">·</span> : st === "-" ? "" : st}
                                </button>
                              ) : (
                                <span className={cx("block w-8 h-7 leading-7 text-[10px]", statusTone(st))}>{st === "-" || st === "X" ? st : ""}</span>
                              )}
                              <span className="hidden print:inline text-[9px]">{st}</span>
                            </td>
                          );
                        })}
                        {weeks.map((wk) => {
                          const key = `${w.id}|${wk.week}`;
                          const typed = myRates.find((r) => Number(r.week) === wk.week)?.rate;
                          const eff = effectiveWeekRate(w, wk.week, myRates, settings.carry_forward_rate);
                          const val = rateDraft[key] ?? (typed === null || typed === undefined ? "" : String(typed));
                          return (
                            <td key={wk.week} className="text-center">
                              {w.pay_type === "Daily" ? (
                                <>
                                  <input
                                    type="number" inputMode="numeric" min={0}
                                    value={val}
                                    onChange={(e) => setRateDraft((d) => ({ ...d, [key]: e.target.value }))}
                                    onFocus={() => setRateDraft((d) => (key in d ? d : { ...d, [key]: typed === null || typed === undefined ? "" : String(typed) }))}
                                    onBlur={(e) => { const v = e.target.value; void saveWeekRate(w, wk.week, v); setRateDraft((d) => { const n = { ...d }; delete n[key]; return n; }); }}
                                    placeholder={String(eff)}
                                    className="w-14 text-right bg-[#fff8dc] border border-amber-400/60 rounded px-1 py-0.5 text-[11px] no-print"
                                    title={`Week ${wk.week}: blank carries forward the previous rate. Effective rate now: Rs ${eff}`}
                                  />
                                  <span className="hidden print:inline">{eff}</span>
                                </>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-600">
            <span>P {summary.P}</span><span>A/blank-absent {summary.A + summary.blank}</span><span>EL {summary.EL}</span><span>CL {summary.CL}</span><span>ML {summary.ML}</span><span>OL {summary.OL}</span>
            <span>Auto weekly offs {summary.WO}</span><span>National holidays {summary.NH}</span><span>Festival holidays {summary.FH}</span>
            <span className="text-slate-400">Blank working day counts as {settings.blank_is_absent ? "Absent" : "Present"} (setting). Wage rate is typed per week, never by date; blank carries forward.</span>
          </div>
        </>
      )}

      {tab === "day" && (
        <div className="no-print">
          <Card className="mb-3">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Day">
                <YSelect value={dayViewDate} onChange={(e) => setDayViewDate(e.target.value)} options={dayCols.map((d) => ({ value: d.date, label: `${String(d.dom).padStart(2, "0")} ${monthLabel(month).split(" ")[0].slice(0, 3)} — ${d.weekday}${d.dayType === "WORK" ? "" : ` (${d.dayType})`}` }))} className="!w-56" />
              </Field>
              <Badge tone={currentDayType(dayViewDate) === "WORK" ? "green" : "amber"}>{currentDayType(dayViewDate) === "WORK" ? "Working day" : currentDayType(dayViewDate) === "WO" ? "Weekly off — auto" : currentDayType(dayViewDate) === "NH" ? "National holiday — auto" : "Festival holiday — auto"}</Badge>
              <Btn onClick={() => void markAllPresent(dayViewDate)}>Mark all present</Btn>
              <span className="text-xs text-slate-600 pb-1">Tap a code for each worker. Weekly off / holiday cells fill automatically; use P only if the worker actually worked.</span>
            </div>
          </Card>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
            {workers.filter((w) => isEmployedOn(w, dayViewDate)).map((w) => {
              const dt = currentDayType(dayViewDate);
              const code = getCode(w.id, dayViewDate);
              const st = dayStatus(w, dayViewDate, code, dt, settings);
              return (
                <div key={w.id} className="rounded-lg border border-slate-200 bg-white p-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{w.serial}. {w.name}</div>
                    <div className="text-[11px] text-slate-500">{w.worker_id} · {w.pay_type} · status: <span className="font-bold text-slate-800">{st}</span></div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {(["P", "A", "EL", "CL", "ML", "OL"] as const).map((c) => {
                      const allowed = isCodeAllowed(dt, c);
                      const active = code === c;
                      return (
                        <button key={c} type="button" disabled={!allowed} onClick={() => void setCell(w, dayViewDate, active ? "" : c)} className={cx("px-2 py-1.5 rounded text-xs font-bold border", active ? "bg-[#1b4332] text-white border-[#1b4332]" : allowed ? "bg-white border-slate-300 hover:bg-slate-50" : "bg-slate-100 text-slate-300 border-slate-200 cursor-not-allowed")} title={allowed ? ATT_CODE_LABEL[c] : "Auto cell — locked"}>
                          {c}
                        </button>
                      );
                    })}
                    <button type="button" onClick={() => void setCell(w, dayViewDate, "")} className={cx("px-2 py-1.5 rounded text-xs font-semibold border", !code && dt === "WORK" ? "bg-[#1b4332] text-white border-[#1b4332]" : "bg-white border-slate-300 hover:bg-slate-50")} title="Clear (blank)">
                      Blank
                    </button>
                  </div>
                </div>
              );
            })}
            {workers.filter((w) => isEmployedOn(w, dayViewDate)).length === 0 && <Empty>No worker is employed on {fmtDate(dayViewDate)}.</Empty>}
          </div>
        </div>
      )}

      <Modal open={!!setupWorker} title={`Pay setup — ${setupWorker?.name ?? ""}`} onClose={() => setSetupWorker(null)} footer={<><Btn variant="outline" onClick={() => setSetupWorker(null)}>Cancel</Btn><Btn onClick={saveSetup}>Save setup</Btn></>}>
        <p className="text-xs text-slate-600 mb-3">Set once per worker. These values carry over to every month; pick a new month and the attendance starts clear while pay type, shift, salary / day wage and ESI stay.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Pay type"><YSelect value={setupForm.pay_type} onChange={(e) => setSetupForm({ ...setupForm, pay_type: e.target.value })} options={[{ value: "Monthly", label: "Monthly" }, { value: "Daily", label: "Daily" }]} /></Field>
          <Field label="Shift"><YSelect value={setupForm.shift} onChange={(e) => setSetupForm({ ...setupForm, shift: e.target.value })} placeholder="Default" options={shifts.map((s) => ({ value: s.name, label: `${s.name} (${s.commence}–${s.end})` }))} /></Field>
          <Field label="Monthly salary (Rs)"><YInput type="number" value={setupForm.monthly_salary} onChange={(e) => setSetupForm({ ...setupForm, monthly_salary: e.target.value })} /></Field>
          <Field label="Day wage (Rs)"><YInput type="number" value={setupForm.day_wage} onChange={(e) => setSetupForm({ ...setupForm, day_wage: e.target.value })} /></Field>
          <Field label="ESI applies?"><YSelect value={setupForm.esi_applies} onChange={(e) => setSetupForm({ ...setupForm, esi_applies: e.target.value })} options={[{ value: "Yes", label: "Yes" }, { value: "No", label: "No" }]} /></Field>
        </div>
      </Modal>
    </div>
  );
}
