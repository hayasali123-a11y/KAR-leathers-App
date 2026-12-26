import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useStore } from "@/lib/kar/store";
import { getFactorySettings } from "@/lib/kar/derive";
import { useEnsureMonth } from "@/lib/kar/useMonthSetup";
import { fmtDate, monthLabel, monthStart, todayISO, WEEKDAY_LONG, dow } from "@/lib/kar/dates";
import { num } from "@/lib/kar/db";
import { appConfirm } from "@/components/confirm-provider";
import { Badge, Btn, Card, Empty, Field, PageHead, RegTable, YDate, YInput, YSelect, useMonth, cx } from "@/components/kar/ui";
import type { FactorySettings as FS, FestivalHoliday, NationalHoliday, Shift } from "@/lib/kar/types";
import { Plus, Trash2 } from "lucide-react";

export default function FactorySettings() {
  const { rows, upsert, remove } = useStore();
  const [month, setMonth] = useMonth();
  useEnsureMonth(month);
  const settings = useMemo(() => getFactorySettings(rows), [rows]) as FS;
  const shifts = ([...(rows.shifts ?? [])] as Shift[]).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const national = ((rows.national_holidays ?? []) as NationalHoliday[]).filter((h) => h.month === month).sort((a, b) => a.date.localeCompare(b.date));
  const festival = ((rows.festival_holidays ?? []) as FestivalHoliday[]).filter((h) => h.month === month).sort((a, b) => a.date.localeCompare(b.date));

  const save = (patch: Record<string, any>) => upsert("factory_settings", { id: "main", ...patch });

  return (
    <div>
      <PageHead
        title="Factory Settings — Module B"
        sub="Month, national and festival holidays, factory details, weekly-off & holiday pay rules, statutory rates and shifts. Each field saves when you leave it. Week-off / holiday lists are saved for the month selected above."
        month={month}
        onMonth={setMonth}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {/* Factory details */}
        <Card title="Factory details (used in all form headers)">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <TextField label="Factory name" value={settings.factory_name} onSave={(v) => save({ factory_name: v })} className="md:col-span-2" />
            <TextField label="Address" value={settings.address} onSave={(v) => save({ address: v })} className="md:col-span-2" />
            <TextField label="Registration no." value={settings.registration_no} onSave={(v) => save({ registration_no: v })} />
            <TextField label="Occupier" value={settings.occupier} onSave={(v) => save({ occupier: v })} />
            <TextField label="Manager" value={settings.manager} onSave={(v) => save({ manager: v })} />
          </div>
        </Card>

        {/* Statutory */}
        <Card title="Statutory deductions">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <NumberField label="PF rate (%)" value={settings.pf_rate} pct onSave={(v) => save({ pf_rate: v / 100 })} hint="Employee share, default 12%" />
            <NumberField label="PF wage ceiling (Rs)" value={settings.pf_ceiling} onSave={(v) => save({ pf_ceiling: v })} hint="Default 99,999" />
            <NumberField label="ESI rate (%)" value={settings.esi_rate} pct onSave={(v) => save({ esi_rate: v / 100 })} hint="Employee share, default 0.75%" />
            <NumberField label="ESI wage limit (Rs)" value={settings.esi_limit} onSave={(v) => save({ esi_limit: v })} hint="ESI only if total wages ≤ limit; default 21,000" />
            <NumberField label="Labour Welfare Fund (Rs / worker)" value={settings.lwf} onSave={(v) => save({ lwf: v })} hint="Default 0" />
            <NumberField label="Days divisor" value={settings.days_divisor} onSave={(v) => save({ days_divisor: Math.max(0, Math.round(v)) })} hint="0 = actual days in month" />
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            PF (employee) = ROUND(MIN(wage basis, ceiling) × rate, 0) — monthly workers: wage basis = monthly salary; daily workers: wage basis = total wages. ESI (employee) = ROUNDUP(total wages × rate, 0) when total wages ≤ limit and worker's ESI flag ≠ No.
          </div>
        </Card>

        {/* Rules */}
        <Card title="Weekly off & holiday pay rules">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <Field label="Weekly off day"><YSelect value={String(settings.weekly_off_day)} onChange={(e) => void save({ weekly_off_day: Number(e.target.value) })} options={WEEKDAY_LONG.map((d, i) => ({ value: String(i), label: d }))} /></Field>
            <Field label="Wage week starts on" hint="Weeks run start day + 6; first week starts on or before the 1st"><YSelect value={String(settings.week_start_day)} onChange={(e) => void save({ week_start_day: Number(e.target.value) })} options={WEEKDAY_LONG.map((d, i) => ({ value: String(i), label: d }))} /></Field>
            <Field label="Weekly off pay"><YSelect value={settings.weekly_off_rule} onChange={(e) => void save({ weekly_off_rule: e.target.value })} options={[{ value: "Yes", label: "Yes — always paid" }, { value: "Conditional", label: "Conditional — paid only if present N days in the wage week" }, { value: "No", label: "No — never paid" }]} /></Field>
            <NumberField label="Minimum days for conditional weekly off" value={settings.min_days_for_weekly_off} onSave={(v) => save({ min_days_for_weekly_off: Math.max(0, Math.round(v)) })} hint="Default 6. A week cut by month end needs only its working days." />
            <Field label="Paid leave counts for weekly off?"><YSelect value={settings.leave_counts_for_weekly_off ? "Yes" : "No"} onChange={(e) => void save({ leave_counts_for_weekly_off: e.target.value === "Yes" })} options={[{ value: "Yes", label: "Yes — EL/CL/ML/OL count as present" }, { value: "No", label: "No — only P counts" }]} /></Field>
            <Field label="National / festival holiday pay"><YSelect value={settings.holiday_rule} onChange={(e) => void save({ holiday_rule: e.target.value })} options={[{ value: "Yes", label: "Yes — always paid" }, { value: "Conditional", label: "Conditional — paid if present on working day before or after" }, { value: "No", label: "No — never paid" }]} /></Field>
            <Field label="Holiday presence check"><YSelect value={settings.holiday_check_nearest_working ? "Nearest" : "Immediate"} onChange={(e) => void save({ holiday_check_nearest_working: e.target.value === "Nearest" })} options={[{ value: "Nearest", label: "Nearest working day before / after (skips Sundays & other holidays)" }, { value: "Immediate", label: "Only the immediate previous / next day" }]} /></Field>
            <Field label="Apply Sunday / holiday rules to MONTHLY staff?"><YSelect value={settings.apply_rules_to_monthly ? "Yes" : "No"} onChange={(e) => void save({ apply_rules_to_monthly: e.target.value === "Yes" })} options={[{ value: "No", label: "No — monthly salary reduced only by absent days" }, { value: "Yes", label: "Yes — unpaid WO / holidays also reduce monthly salary" }]} /></Field>
            <Field label="Blank working day counts as"><YSelect value={settings.blank_is_absent ? "Absent" : "Present"} onChange={(e) => void save({ blank_is_absent: e.target.value === "Absent" })} options={[{ value: "Absent", label: "Absent" }, { value: "Present", label: "Present" }]} /></Field>
            <Field label="Day-wage rate for a week left blank"><YSelect value={settings.carry_forward_rate ? "Carry" : "Worker"} onChange={(e) => void save({ carry_forward_rate: e.target.value === "Carry" })} options={[{ value: "Carry", label: "Follow the previous week's rate" }, { value: "Worker", label: "Use the worker's day wage" }]} /></Field>
            <Field label="Default shift — monthly staff"><YSelect value={settings.default_shift_monthly} onChange={(e) => void save({ default_shift_monthly: e.target.value })} options={shifts.map((s) => ({ value: s.name, label: s.name }))} /></Field>
            <Field label="Default shift — daily labour"><YSelect value={settings.default_shift_daily} onChange={(e) => void save({ default_shift_daily: e.target.value })} options={shifts.map((s) => ({ value: s.name, label: s.name }))} /></Field>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            Conditional weekly off: paid only if the worker came (present, plus paid leave EL/CL/ML/OL when the setting says so) at least {settings.min_days_for_weekly_off} days in that Sat–Fri week; a week cut by the month end (or by joining / exit) needs only its working days. Sunday / holiday cells in Attendance are never typed as absent — paid or unpaid is decided here. CL counts under “Other leave” in totals.
          </p>
        </Card>

        {/* Shifts */}
        <Card title={`Shift table (${shifts.length} of 6)`}>
          <ShiftsEditor shifts={shifts} workers={rows.workers ?? []} />
        </Card>

        {/* National holidays */}
        <MonthHolidays kind="national" month={month} list={national} />
        {/* Festival holidays */}
        <MonthHolidays kind="festival" month={month} list={festival} />
      </div>
    </div>
  );
}

/* ------------------------------ small inputs ------------------------------ */

function TextField({ label, value, onSave, className, hint }: { label: string; value: string; onSave: (v: string) => void | Promise<any>; className?: string; hint?: string }) {
  const [d, setD] = useState(value ?? "");
  useEffect(() => setD(value ?? ""), [value]);
  return (
    <Field label={label} className={className} hint={hint}>
      <YInput value={d} onChange={(e) => setD(e.target.value)} onBlur={() => { if (d !== (value ?? "")) void onSave(d); }} />
    </Field>
  );
}

function NumberField({ label, value, onSave, pct, hint }: { label: string; value: number; onSave: (v: number) => void | Promise<any>; pct?: boolean; hint?: string }) {
  const shown = pct ? String(Math.round(Number(value || 0) * 10000) / 100) : String(value ?? 0);
  const [d, setD] = useState(shown);
  useEffect(() => setD(shown), [shown]);
  return (
    <Field label={label} hint={hint}>
      <YInput type="number" step={pct ? "0.01" : "1"} value={d} onChange={(e) => setD(e.target.value)} onBlur={() => { if (d !== shown) void onSave(num(d)); }} />
    </Field>
  );
}

/* -------------------------------- Shifts -------------------------------- */

function ShiftsEditor({ shifts, workers }: { shifts: Shift[]; workers: any[] }) {
  const { upsert, remove } = useStore();
  const [form, setForm] = useState({ name: "", commence: "07:00", rest: "13:00", end: "16:00", hours: "8" });
  const [drafts, setDrafts] = useState<Record<string, Partial<Record<"name" | "commence" | "rest" | "end" | "hours", string>>>>({});

  const field = (s: Shift, k: "name" | "commence" | "rest" | "end" | "hours") =>
    (drafts[s.id]?.[k] ?? String((s as any)[k] ?? ""));
  const setField = (s: Shift, k: string, v: string) => setDrafts((d) => ({ ...d, [s.id]: { ...(d[s.id] ?? {}), [k]: v } }));
  const commit = async (s: Shift, k: "name" | "commence" | "rest" | "end" | "hours") => {
    const v = drafts[s.id]?.[k];
    if (v === undefined) return;
    const patch: Record<string, any> = k === "hours" ? { hours: num(v) } : { [k]: v.trim() };
    if (k === "name" && !String(v).trim()) { toast.error("Shift name cannot be blank."); return; }
    await upsert("shifts", { id: s.id, ...patch });
    setDrafts((d) => { const mine = { ...(d[s.id] ?? {}) }; delete (mine as any)[k]; return { ...d, [s.id]: mine }; });
  };

  const del = async (s: Shift) => {
    if (workers.some((w) => w.shift === s.name)) return toast.error("Workers use this shift. Change their shift on Form 12 / Attendance first.");
    if (s.name === getFactoryShiftGuard()) return;
    if (!(await appConfirm({ title: `Delete shift ${s.name}?`, destructive: true, confirmText: "Delete" }))) return;
    await remove("shifts", s.id);
  };

  const add = async () => {
    if (shifts.length >= 6) return toast.error("Maximum of 6 shifts.");
    const n = form.name.trim();
    if (!n) return toast.error("Enter the shift name.");
    if (shifts.some((s) => s.name.toLowerCase() === n.toLowerCase())) return toast.error("A shift with that name already exists.");
    await upsert("shifts", { id: `shift-${Date.now()}`, name: n, commence: form.commence, rest: form.rest, end: form.end, hours: num(form.hours) || 8, sort_order: shifts.reduce((a, s) => Math.max(a, s.sort_order ?? 0), 0) + 1 });
    setForm({ name: "", commence: "07:00", rest: "13:00", end: "16:00", hours: "8" });
    toast.success("Shift added");
  };

  const cell = "bg-[#fff8dc] border border-amber-400/60 rounded px-1 py-0.5 text-xs w-full";
  return (
    <div className="space-y-2">
      <RegTable>
        <thead><tr><th>Shift name</th><th>Work commences</th><th>Rest interval</th><th>Work ends</th><th className="text-right">Hours / day</th><th className="no-print"></th></tr></thead>
        <tbody>
          {shifts.map((s) => (
            <tr key={s.id}>
              <td><input className={cx(cell, "min-w-[110px]")} value={field(s, "name")} onChange={(e) => setField(s, "name", e.target.value)} onBlur={() => void commit(s, "name")} /></td>
              {(["commence", "rest", "end"] as const).map((k) => (
                <td key={k}><input type="time" className={cx(cell, "w-[95px]")} value={field(s, k)} onChange={(e) => setField(s, k, e.target.value)} onBlur={() => void commit(s, k)} /></td>
              ))}
              <td><input type="number" step="0.5" className={cx(cell, "w-16 text-right")} value={field(s, "hours")} onChange={(e) => setField(s, "hours", e.target.value)} onBlur={() => void commit(s, "hours")} /></td>
              <td className="no-print"><button type="button" onClick={() => void del(s)} className="p-1 text-red-700 hover:bg-red-50 rounded" title="Delete shift"><Trash2 size={13} /></button></td>
            </tr>
          ))}
        </tbody>
      </RegTable>
      {shifts.length < 6 && (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end no-print">
          <Field label="New shift name" className="md:col-span-2"><YInput value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Shift 4" /></Field>
          <Field label="Commences"><YInput type="time" value={form.commence} onChange={(e) => setForm({ ...form, commence: e.target.value })} /></Field>
          <Field label="Rest"><YInput type="time" value={form.rest} onChange={(e) => setForm({ ...form, rest: e.target.value })} /></Field>
          <Field label="Ends"><YInput type="time" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} /></Field>
          <div className="flex gap-1 items-end">
            <YInput type="number" className="!w-16" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} title="Hours / day" />
            <Btn size="sm" onClick={add}><Plus size={14} /> Add</Btn>
          </div>
        </div>
      )}
      <p className="text-[11px] text-slate-500">Up to 6 shifts. Shift timings flow to Form 25 and the payroll view. Staff General 09:00 / 13:00 / 17:00 · Labour Day 07:00 / 13:00 / 16:00 · Shift 3 is the night shift 22:00 / 02:00 / 06:00.</p>
    </div>
  );
}

function getFactoryShiftGuard(): string {
  return "__never__";
}

/* --------------------------- Month holiday lists --------------------------- */

function MonthHolidays({ kind, month, list }: { kind: "national" | "festival"; month: string; list: (NationalHoliday | FestivalHoliday)[] }) {
  const { upsert, remove } = useStore();
  const isNat = kind === "national";
  const table = isNat ? "national_holidays" : "festival_holidays";
  const max = isNat ? 10 : 5;
  const [form, setForm] = useState({ date: monthStart(month), name: "", proceedings_no: "", proceedings_date: "" });
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  useEffect(() => setForm((f) => ({ ...f, date: f.date.startsWith(month) ? f.date : monthStart(month) })), [month]);

  const add = async () => {
    if (list.length >= max) return toast.error(`Up to ${max} ${isNat ? "national" : "festival"} holidays per month.`);
    if (!form.date || !form.date.startsWith(month)) return toast.error("Pick a date inside the selected month.");
    if (!form.name.trim()) return toast.error("Enter the holiday name.");
    if (list.some((h) => h.date === form.date)) return toast.error("A holiday already exists on that date in this list.");
    const row: Record<string, any> = { id: `${month}|${form.date}`, month, date: form.date, name: form.name.trim() };
    if (!isNat) { row.proceedings_no = form.proceedings_no.trim(); row.proceedings_date = form.proceedings_date; }
    await upsert(table, row);
    toast.success(`${isNat ? "National" : "Festival"} holiday added (auto-marked ${isNat ? "NH" : "FH"} in Attendance, Form 25 and Payroll)`);
    setForm({ date: form.date, name: "", proceedings_no: "", proceedings_date: "" });
  };

  const commit = async (h: NationalHoliday | FestivalHoliday, k: string, v: string) => {
    await upsert(table, { id: h.id, [k]: v });
    setDrafts((d) => { const n = { ...d }; delete n[`${h.id}|${k}`]; return n; });
  };
  const val = (h: NationalHoliday | FestivalHoliday, k: string) => {
    const dk = `${h.id}|${k}`;
    return drafts[dk] ?? String((h as any)[k] ?? "");
  };
  const setVal = (h: NationalHoliday | FestivalHoliday, k: string, v: string) => setDrafts((d) => ({ ...d, [`${h.id}|${k}`]: v }));

  return (
    <Card
      title={`${isNat ? `National holidays — ${monthLabel(month)}` : `Approved festival holidays — ${monthLabel(month)}`} (${list.length} of ${max})`}
      sub={isNat ? "Up to 10 dates + names per month. Seeded: 26-01 Republic Day, 15-08 Independence Day, 02-10 Gandhi Jayanti (editable). Shown as NH in Attendance, Payroll and Form 25." : "Up to 5 approved festival holidays per month with proceedings no. and date. Shown as FH in Attendance, Payroll, Form 25 and Form 25 header."}
    >
      <div className="space-y-2">
        {list.length === 0 && <div className="text-xs text-slate-500">No {isNat ? "national" : "festival"} holidays listed for {monthLabel(month)}.</div>}
        {list.length > 0 && (
          <RegTable>
            <thead>
              <tr><th>Date</th><th>Day</th><th>Name</th>{!isNat && <><th>Proceedings no.</th><th>Proceedings date</th></>}<th className="no-print"></th></tr>
            </thead>
            <tbody>
              {list.map((h) => (
                <tr key={h.id}>
                  <td className="whitespace-nowrap">{fmtDate(h.date)}<input type="hidden" value={h.date} /></td>
                  <td>{WEEKDAY_LONG[dow(h.date)]}</td>
                  <td>
                    <input className="w-full min-w-[140px] bg-[#fff8dc] border border-amber-400/60 rounded px-1 py-0.5 text-xs no-print" value={val(h, "name")} onChange={(e) => setVal(h, "name", e.target.value)} onBlur={(e) => void commit(h, "name", e.target.value)} />
                    <span className="hidden print:inline">{h.name}</span>
                  </td>
                  {!isNat && (
                    <>
                      <td><input className="w-full min-w-[110px] bg-[#fff8dc] border border-amber-400/60 rounded px-1 py-0.5 text-xs no-print" value={val(h, "proceedings_no")} placeholder="G.O. / proceedings no." onChange={(e) => setVal(h, "proceedings_no", e.target.value)} onBlur={(e) => void commit(h, "proceedings_no", e.target.value)} /><span className="hidden print:inline">{(h as FestivalHoliday).proceedings_no ?? ""}</span></td>
                      <td><input type="date" className="w-[128px] bg-[#fff8dc] border border-amber-400/60 rounded px-1 py-0.5 text-xs no-print" value={val(h, "proceedings_date")} onChange={(e) => setVal(h, "proceedings_date", e.target.value)} onBlur={(e) => void commit(h, "proceedings_date", e.target.value)} /><span className="hidden print:inline">{fmtDate((h as FestivalHoliday).proceedings_date)}</span></td>
                    </>
                  )}
                  <td className="no-print">
                    <button type="button" className="p-1 text-red-700 hover:bg-red-50 rounded" title="Remove holiday" onClick={async () => { if (await appConfirm({ title: `Remove ${h.name} (${fmtDate(h.date)}) from ${isNat ? "national" : "festival"} holidays?`, description: "Attendance entries typed as P on that day stay as they are. Blank cells become working days.", destructive: true, confirmText: "Remove" })) await remove(table, h.id); }}><Trash2 size={13} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </RegTable>
        )}
        {list.length < max && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 items-end no-print pt-1">
            <Field label="Date"><YDate type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            <Field label={isNat ? "National holiday name" : "Festival holiday name"} className={isNat ? "md:col-span-2" : ""}><YInput value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={isNat ? "e.g. Republic Day" : "e.g. Pongal"} /></Field>
            {!isNat && <Field label="Proceedings no."><YInput value={form.proceedings_no} onChange={(e) => setForm({ ...form, proceedings_no: e.target.value })} /></Field>}
            {!isNat && <Field label="Proceedings date"><YDate type="date" value={form.proceedings_date} onChange={(e) => setForm({ ...form, proceedings_date: e.target.value })} /></Field>}
            <div><Btn onClick={add}><Plus size={15} /> Add</Btn></div>
          </div>
        )}
        {isNat && <p className="text-[11px] text-slate-500">If a festival holiday covers a date, remove it from this list to avoid double marking — a date is marked NH first, then FH, then WO.</p>}
      </div>
    </Card>
  );
}
