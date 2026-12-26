import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useStore, useTable } from "@/lib/kar/store";
import { fmtDate, todayISO } from "@/lib/kar/dates";
import { service480Status, validateWorker } from "@/lib/kar/payroll";
import { num, downloadCsv, parseCsv } from "@/lib/kar/db";
import { useExportKey, useNewKey } from "@/lib/kar/shortcuts";
import { appConfirm } from "@/components/confirm-provider";
import { Badge, Btn, Card, Empty, Field, Modal, PageHead, PrintButton, RegTable, YDate, YInput, YSelect, YText, cx } from "@/components/kar/ui";
import type { Shift, Worker } from "@/lib/kar/types";
import { Download, Pencil, Plus, Trash2, Upload } from "lucide-react";

const GENDERS = ["Male", "Female", "Male Adolescent", "Female Adolescent"];

type F = Record<string, string>;
const blank = (): F => ({
  name: "", worker_id: "", gender: "Male", father_spouse: "", dob: "", present_address: "", permanent_address: "", aadhaar: "",
  doj: todayISO(), designation: "", epf_uan: "", esic_no: "", bank_details: "", mobile: "", exit_date: "", exit_reason: "", remarks: "",
  permanent_date: "", suspension_period: "", email: "", pay_type: "Daily", shift: "", monthly_salary: "", day_wage: "", esi_applies: "Yes",
});

function toIso(s: string): string {
  const t = (s || "").trim();
  if (!t) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(t);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return "";
}

const fromWorker = (w: Worker): F => ({
  name: w.name ?? "", worker_id: w.worker_id ?? "", gender: w.gender ?? "Male", father_spouse: w.father_spouse ?? "", dob: w.dob ?? "",
  present_address: w.present_address ?? "", permanent_address: w.permanent_address ?? "", aadhaar: w.aadhaar ?? "", doj: w.doj ?? "",
  designation: w.designation ?? "", epf_uan: w.epf_uan ?? "", esic_no: w.esic_no ?? "", bank_details: w.bank_details ?? "", mobile: w.mobile ?? "",
  exit_date: w.exit_date ?? "", exit_reason: w.exit_reason ?? "", remarks: w.remarks ?? "", permanent_date: w.permanent_date ?? "",
  suspension_period: w.suspension_period ?? "", email: w.email ?? "", pay_type: w.pay_type ?? "Daily", shift: w.shift ?? "",
  monthly_salary: String(w.monthly_salary ?? ""), day_wage: String(w.day_wage ?? ""), esi_applies: w.esi_applies === false ? "No" : "Yes",
});

const IMPORT_ALIASES: Record<string, string> = {
  name: "name", worker_name: "name", worker_identity_no: "worker_id", worker_id: "worker_id", worker_id_no: "worker_id", gender: "gender",
  father_spouse: "father_spouse", father_spouse_name: "father_spouse", father_name: "father_spouse", dob: "dob", date_of_birth: "dob",
  present_address: "present_address", permanent_address: "permanent_address", aadhaar: "aadhaar", aadhaar_no: "aadhaar", aadhar_no: "aadhaar",
  doj: "doj", date_of_entry_into_service: "doj", date_of_joining: "doj", designation: "designation", designation_nature_of_work: "designation",
  nature_of_work: "designation", epf_uan: "epf_uan", epf_no: "epf_uan", epf_no_uan_no: "epf_uan", uan: "epf_uan", esic_no: "esic_no",
  bank_details: "bank_details", bank_a_c_number_name_of_bank_branch_ifsc: "bank_details", mobile: "mobile", mobile_number: "mobile",
  exit_date: "exit_date", date_of_exit: "exit_date", exit_reason: "exit_reason", reason_for_exit: "exit_reason", remarks: "remarks",
  pay_type: "pay_type", shift: "shift", monthly_salary: "monthly_salary", day_wage: "day_wage", esi_applies: "esi_applies", email: "email",
};

export default function Form12() {
  const { rows, upsert, upsertMany, remove } = useStore();
  const workers = useTable<Worker>("workers");
  const shifts = useTable<Shift>("shifts");
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<F>(blank);
  const [busy, setBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [search, setSearch] = useState("");
  const today = todayISO();

  const sorted = useMemo(() => [...workers].sort((a, b) => (a.serial ?? 0) - (b.serial ?? 0) || String(a.name).localeCompare(String(b.name))), [workers]);
  const filtered = sorted.filter((w) => {
    const q = search.trim().toLowerCase();
    return !q || [w.name, w.worker_id, w.designation, w.mobile, w.gender].some((v) => String(v ?? "").toLowerCase().includes(q));
  });
  const set = (p: Partial<F>) => setForm((f) => { const n: F = { ...f }; for (const [k, v] of Object.entries(p)) if (v !== undefined) n[k] = v; return n; });
  const s480 = form.doj ? service480Status(form.doj, today) : null;

  const startNew = () => {
    if (workers.length >= 200) return toast.error("Form 12 holds a maximum of 200 workers.");
    setEditingId(null);
    const b = blank();
    b.shift = shifts.find((s) => s.name === "Labour Day")?.name ?? shifts[0]?.name ?? "";
    setForm(b);
    setOpen(true);
  };
  const startEdit = (w: Worker) => {
    setEditingId(w.id);
    setForm(fromWorker(w));
    setOpen(true);
  };

  const save = async () => {
    if (!form.name.trim()) return toast.error("Enter the worker name.");
    if (!form.doj) return toast.error("Enter the date of entry into service.");
    const check = validateWorker(
      { worker_id: form.worker_id, doj: form.doj, exit_date: form.exit_date, dob: form.dob, gender: form.gender } as any,
      workers,
      editingId ?? undefined,
    );
    if (check.errors.length) return toast.error(check.errors[0]);
    const existing = editingId ? workers.find((w) => w.id === editingId) : null;
    const serial = existing?.serial ?? (workers.reduce((a, w) => Math.max(a, Number(w.serial) || 0), 0) + 1);
    setBusy(true);
    try {
      await upsert("workers", {
        id: editingId ?? undefined,
        serial,
        name: form.name.trim(), worker_id: form.worker_id.trim(), gender: form.gender, father_spouse: form.father_spouse.trim(),
        dob: form.dob, present_address: form.present_address.trim(), permanent_address: form.permanent_address.trim(), aadhaar: form.aadhaar.trim(),
        doj: form.doj, designation: form.designation.trim(), epf_uan: form.epf_uan.trim(), esic_no: form.esic_no.trim(),
        bank_details: form.bank_details.trim(), mobile: form.mobile.trim(), exit_date: form.exit_date, exit_reason: form.exit_reason.trim(),
        remarks: form.remarks.trim(), permanent_date: form.permanent_date, suspension_period: form.suspension_period.trim(), email: form.email.trim(),
        pay_type: form.pay_type, shift: form.shift || (form.pay_type === "Monthly" ? "Staff General" : "Labour Day"),
        monthly_salary: num(form.monthly_salary), day_wage: num(form.day_wage), esi_applies: form.esi_applies !== "No",
      });
      toast.success(editingId ? "Worker updated" : `Worker ${form.name.trim()} added to Form 12`);
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const del = async (w: Worker) => {
    const used = (rows.attendance_entries ?? []).some((r: any) => r.worker_id === w.id) || (rows.wage_week_rates ?? []).some((r: any) => r.worker_id === w.id) || (rows.form15_entries ?? []).some((r: any) => r.worker_id === w.id) || (rows.form25_remarks ?? []).some((r: any) => r.worker_id === w.id);
    if (used) return toast.error("This worker has attendance or form history. Workers with history cannot be deleted — set a date of exit instead.");
    if (!(await appConfirm({ title: `Delete worker ${w.name} (${w.worker_id})?`, description: "Remove workers only if they were added by mistake.", destructive: true, confirmText: "Delete" }))) return;
    await remove("workers", w.id);
  };

  const exportCsv = () => {
    downloadCsv(
      "form-12-workers",
      sorted.map((w) => ({
        serial: w.serial, name: w.name, worker_id: w.worker_id, gender: w.gender, father_spouse: w.father_spouse, dob: fmtDate(w.dob),
        present_address: w.present_address, permanent_address: w.permanent_address, aadhaar: w.aadhaar, doj: fmtDate(w.doj), designation: w.designation,
        epf_uan: w.epf_uan, esic_no: w.esic_no, completion_480_days: service480Status(w.doj, today).label === "Not Completed" ? "Not Completed" : fmtDate(service480DateSafe(w.doj)),
        permanent_date: fmtDate(w.permanent_date), suspension_period: w.suspension_period ?? "", mobile: w.mobile, bank_details: w.bank_details, email: w.email ?? "",
        date_of_exit: fmtDate(w.exit_date), exit_reason: w.exit_reason ?? "", remarks: w.remarks ?? "", pay_type: w.pay_type, shift: w.shift,
        monthly_salary: w.monthly_salary, day_wage: w.day_wage, esi_applies: w.esi_applies === false ? "No" : "Yes",
      })),
    );
  };

  useNewKey(startNew);
  useExportKey(exportCsv);

  const runImport = async () => {
    const parsed = parseCsv(importText);
    if (parsed.length === 0) return toast.error("No rows found. Paste CSV text with a header row.");
    const existingIds = new Set(workers.map((w) => (w.worker_id || "").trim().toLowerCase()).filter(Boolean));
    const seen = new Set<string>();
    let serial = workers.reduce((a, w) => Math.max(a, Number(w.serial) || 0), 0);
    const good: Record<string, any>[] = [];
    const problems: string[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const raw = parsed[i];
      const o: Record<string, string> = {};
      for (const [k, v] of Object.entries(raw)) {
        const key = IMPORT_ALIASES[k];
        if (key && o[key] === undefined && v !== "") o[key] = v;
      }
      const name = (o.name || "").trim();
      if (!name) { problems.push(`Row ${i + 2}: name is missing.`); continue; }
      const doj = toIso(o.doj || "");
      if (!doj) { problems.push(`Row ${i + 2} (${name}): date of entry is missing or not a date.`); continue; }
      const dob = toIso(o.dob || "");
      const exit_date = toIso(o.exit_date || "");
      if (exit_date && exit_date < doj) { problems.push(`Row ${i + 2} (${name}): exit date is before joining date.`); continue; }
      const wid = (o.worker_id || "").trim();
      if (wid && (existingIds.has(wid.toLowerCase()) || seen.has(wid.toLowerCase()))) { problems.push(`Row ${i + 2} (${name}): worker ID ${wid} is duplicated.`); continue; }
      if (wid) seen.add(wid.toLowerCase());
      if (workers.length + good.length >= 200) { problems.push("Maximum of 200 workers reached."); break; }
      serial++;
      const pay_type = /monthly/i.test(o.pay_type || "") ? "Monthly" : "Daily";
      good.push({
        serial, name, worker_id: wid, gender: GENDERS.find((g) => g.toLowerCase() === (o.gender || "male").toLowerCase()) ?? (o.gender || "Male"),
        father_spouse: o.father_spouse || "", dob, present_address: o.present_address || "", permanent_address: o.permanent_address || "", aadhaar: o.aadhaar || "",
        doj, designation: o.designation || "", epf_uan: o.epf_uan || "", esic_no: o.esic_no || "", bank_details: o.bank_details || "", mobile: o.mobile || "",
        exit_date, exit_reason: o.exit_reason || "", remarks: o.remarks || "", email: o.email || "", pay_type,
        shift: o.shift || (pay_type === "Monthly" ? "Staff General" : "Labour Day"), monthly_salary: num(o.monthly_salary), day_wage: num(o.day_wage),
        esi_applies: !/^no$/i.test(o.esi_applies || ""),
      });
    }
    if (good.length === 0) return toast.error(problems[0] || "Nothing to import.");
    setBusy(true);
    try {
      await upsertMany("workers", good);
      toast.success(`Imported ${good.length} worker(s)${problems.length ? `; ${problems.length} row(s) skipped` : ""}`);
      if (problems.length) toast.warning(problems.slice(0, 4).join(" "));
      setImportText("");
      setImportOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const onFile = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImportText(String(reader.result || ""));
    reader.readAsText(file);
  };

  return (
    <div>
      <PageHead
        title="Form 12 — Register of Adult Workers and Young Persons"
        sub="Tamil Nadu Factories Rules, 1950 (SRO A-9/2021). Add each worker here ONCE — Form 12 is the master. Attendance, payroll, Form 15 and Form 25 follow from this register. N = add worker · E = CSV · P = print."
      >
        <Btn onClick={startNew}><Plus size={15} /> Add worker</Btn>
        <Btn variant="outline" onClick={() => setImportOpen(true)}><Upload size={15} /> Import CSV</Btn>
        <Btn variant="outline" onClick={exportCsv}><Download size={15} /> CSV</Btn>
        <PrintButton />
      </PageHead>

      <Card title={`Workers (${sorted.length} of 200)`} className="print-area" right={<input className="border border-slate-300 rounded px-2 py-1 text-xs w-48 no-print" placeholder="Search name / ID / designation" value={search} onChange={(e) => setSearch(e.target.value)} />}>
        <div className="hidden print:block mb-2 text-center">
          <div className="font-bold text-base">FORM No. 12</div>
          <div className="font-bold">REGISTER OF ADULT WORKERS AND YOUNG PERSONS</div>
          <div className="text-[10px]">(Prescribed under rules 80, 86) — Tamil Nadu Factories Rules, 1950, as substituted by SRO A-9/2021 dated 24.03.2021</div>
          <div className="text-[11px] mt-1">Name and Address of the Factory: <b>K.A.R. LEATHERS PVT.LTD</b>, Dindigul · Registration No: ______________</div>
        </div>
        {filtered.length === 0 ? (
          <Empty>No workers yet. Click "Add worker" to build Form 12.</Empty>
        ) : (
          <RegTable className="print-landscape">
            <thead>
              <tr>
                <th>Sl.</th><th>Name of worker</th><th>Worker ID</th><th>Gender</th><th>Father / Spouse</th><th>Date of birth</th><th>Designation</th>
                <th>Date of entry</th><th>480-day completion</th><th>Present address</th><th>Permanent address</th><th>Aadhaar no.</th>
                <th>EPF / UAN</th><th>ESIC no.</th><th>Mobile</th><th>Bank details</th><th>Date of exit</th><th>Pay type</th><th className="no-print">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((w) => {
                const s = service480Status(w.doj, today);
                const dup = (w.worker_id || "").trim() && workers.filter((x) => (x.worker_id || "").trim().toLowerCase() === (w.worker_id || "").trim().toLowerCase()).length > 1;
                return (
                  <tr key={w.id}>
                    <td>{w.serial}</td>
                    <td className="font-semibold whitespace-nowrap">{w.name} {dup && <Badge tone="red">Duplicate ID</Badge>}</td>
                    <td>{w.worker_id}</td>
                    <td className="whitespace-nowrap">{w.gender}</td>
                    <td>{w.father_spouse}</td>
                    <td className="whitespace-nowrap">{fmtDate(w.dob)}</td>
                    <td>{w.designation}</td>
                    <td className="whitespace-nowrap">{fmtDate(w.doj)}</td>
                    <td className="whitespace-nowrap">{s.completed ? fmtDate(s.date) : <Badge tone="amber">Not Completed</Badge>}</td>
                    <td>{w.present_address}</td>
                    <td>{w.permanent_address}</td>
                    <td>{w.aadhaar}</td>
                    <td>{w.epf_uan}</td>
                    <td>{w.esic_no}</td>
                    <td>{w.mobile}</td>
                    <td>{w.bank_details}</td>
                    <td className="whitespace-nowrap">{w.exit_date ? fmtDate(w.exit_date) : ""}</td>
                    <td>{w.pay_type}</td>
                    <td className="no-print whitespace-nowrap">
                      <button type="button" onClick={() => startEdit(w)} className="p-1 rounded hover:bg-slate-100" title="Edit"><Pencil size={14} /></button>
                      <button type="button" onClick={() => del(w)} className="p-1 rounded hover:bg-red-50 text-red-700" title="Delete"><Trash2 size={14} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </RegTable>
        )}
      </Card>

      <Modal
        open={open}
        title={editingId ? "Edit worker — Form 12" : "Add worker — Form 12"}
        onClose={() => setOpen(false)}
        wide
        footer={<><Btn variant="outline" onClick={() => setOpen(false)}>Cancel</Btn><Btn onClick={save} disabled={busy}>{editingId ? "Update worker" : "Save worker"}</Btn></>}
      >
        <div className="space-y-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Worker details</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Field label="Name of worker *" className="col-span-2"><YInput value={form.name} onChange={(e) => set({ name: e.target.value })} /></Field>
            <Field label="Worker ID / identity no."><YInput value={form.worker_id} onChange={(e) => set({ worker_id: e.target.value })} /></Field>
            <Field label="Gender">
              <YSelect value={form.gender} onChange={(e) => set({ gender: e.target.value })} options={GENDERS.map((g) => ({ value: g, label: g }))} />
            </Field>
            <Field label="Father / spouse name" className="col-span-2"><YInput value={form.father_spouse} onChange={(e) => set({ father_spouse: e.target.value })} /></Field>
            <Field label="Date of birth"><YDate type="date" value={form.dob} onChange={(e) => set({ dob: e.target.value })} /></Field>
            <Field label="Date of entry into service *"><YDate type="date" value={form.doj} onChange={(e) => set({ doj: e.target.value })} /></Field>
            <Field label="Present address" className="col-span-2"><YText value={form.present_address} onChange={(e) => set({ present_address: e.target.value })} className="min-h-[44px]" /></Field>
            <Field label="Permanent address" className="col-span-2"><YText value={form.permanent_address} onChange={(e) => set({ permanent_address: e.target.value })} className="min-h-[44px]" /></Field>
            <Field label="Aadhaar no."><YInput value={form.aadhaar} onChange={(e) => set({ aadhaar: e.target.value })} /></Field>
            <Field label="Designation / nature of work"><YInput value={form.designation} onChange={(e) => set({ designation: e.target.value })} /></Field>
            <Field label="EPF no. / UAN no."><YInput value={form.epf_uan} onChange={(e) => set({ epf_uan: e.target.value })} /></Field>
            <Field label="ESIC no."><YInput value={form.esic_no} onChange={(e) => set({ esic_no: e.target.value })} /></Field>
            <Field label="Bank A/c no., bank, branch (IFSC)" className="col-span-2"><YInput value={form.bank_details} onChange={(e) => set({ bank_details: e.target.value })} /></Field>
            <Field label="Mobile number"><YInput value={form.mobile} onChange={(e) => set({ mobile: e.target.value })} /></Field>
            <Field label="E-mail ID"><YInput value={form.email} onChange={(e) => set({ email: e.target.value })} /></Field>
            <Field label="Date of exit"><YDate type="date" value={form.exit_date} onChange={(e) => set({ exit_date: e.target.value })} /></Field>
            <Field label="Reason for exit"><YInput value={form.exit_reason} onChange={(e) => set({ exit_reason: e.target.value })} /></Field>
            <Field label="Remarks" className="col-span-2"><YInput value={form.remarks} onChange={(e) => set({ remarks: e.target.value })} /></Field>
            <Field label="480 days completion (auto)" className="col-span-2">
              <div className={cx("rounded px-2 py-1.5 text-sm border", s480?.completed ? "bg-emerald-50 border-emerald-300 text-emerald-900" : "bg-slate-100 border-slate-300 text-slate-700")}>
                {s480 ? (s480.completed ? `${fmtDate(s480.date)} — completed` : `Not Completed (will complete on ${fmtDate(s480.date)})`) : "Enter joining date"}
              </div>
            </Field>
          </div>

          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Attendance &amp; payroll setup (set once — carries to every month)</div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <Field label="Pay type">
              <YSelect value={form.pay_type} onChange={(e) => { const pt = e.target.value; const def = shifts.find((s) => s.name === (pt === "Monthly" ? "Staff General" : "Labour Day"))?.name; set({ pay_type: pt, shift: form.shift && shifts.some((s) => s.name === form.shift) ? form.shift : def ?? form.shift }); }} options={[{ value: "Monthly", label: "Monthly" }, { value: "Daily", label: "Daily" }]} />
            </Field>
            <Field label="Shift">
              <YSelect value={form.shift} onChange={(e) => set({ shift: e.target.value })} placeholder="Default" options={shifts.map((s) => ({ value: s.name, label: `${s.name} (${s.commence}–${s.end})` }))} />
            </Field>
            <Field label="Monthly salary (Rs)"><YInput type="number" step="1" value={form.monthly_salary} onChange={(e) => set({ monthly_salary: e.target.value })} disabled={form.pay_type !== "Monthly"} /></Field>
            <Field label="Day wage (Rs)"><YInput type="number" step="1" value={form.day_wage} onChange={(e) => set({ day_wage: e.target.value })} disabled={form.pay_type !== "Daily"} /></Field>
            <Field label="ESI applies?"><YSelect value={form.esi_applies} onChange={(e) => set({ esi_applies: e.target.value })} options={[{ value: "Yes", label: "Yes" }, { value: "No", label: "No" }]} /></Field>
          </div>
        </div>
      </Modal>

      <Modal
        open={importOpen}
        title="Import workers into Form 12 (CSV)"
        onClose={() => setImportOpen(false)}
        wide
        footer={<><Btn variant="outline" onClick={() => setImportOpen(false)}>Cancel</Btn><Btn onClick={runImport} disabled={busy || !importText.trim()}>Import</Btn></>}
      >
        <p className="text-xs text-slate-600 mb-2">
          Paste CSV text (first row = column names) or choose a CSV file. Columns: <code>name, worker_id, gender, father_spouse, dob, present_address, permanent_address, aadhaar, doj, designation, epf_uan, esic_no, bank_details, mobile, exit_date, pay_type, shift, monthly_salary, day_wage, esi_applies</code>. Dates may be dd-mm-yyyy or yyyy-mm-dd. Duplicate worker IDs are skipped.
        </p>
        <input type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.target.files?.[0] ?? null)} className="mb-2 text-xs" />
        <YText value={importText} onChange={(e) => setImportText(e.target.value)} className="min-h-[180px] font-mono text-xs" placeholder="name,worker_id,gender,doj,designation,pay_type,day_wage&#10;Ramesh,1001,Male,01-10-2026,Helper,Daily,600" />
        {importText.trim() && <div className="text-[11px] text-slate-600 mt-1">Rows found: <b>{parseCsv(importText).length}</b></div>}
      </Modal>
    </div>
  );
}

function service480DateSafe(doj: string): string {
  // service480Status().label already gives the formatted value; this helper returns the raw date for CSV
  const d = new Date(doj + "T12:00:00");
  d.setDate(d.getDate() + 479);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
