import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useStore } from "@/lib/kar/store";
import { suppliersForChemical } from "@/lib/kar/derive";
import { ROUND_DP_OPTIONS, kgDpText, kgStep, roundTo, suggestSupplierCode, supplierInitials } from "@/lib/kar/codes";
import { useExportKey, useTabKeys } from "@/lib/kar/shortcuts";
import { fmtDate, todayISO } from "@/lib/kar/dates";
import { num, downloadCsv } from "@/lib/kar/db";
import { appConfirm } from "@/components/confirm-provider";
import { Badge, Btn, Card, Empty, Field, PageHead, RegTable, Tabs, YDate, YInput, YSelect, useMonth, cx } from "@/components/kar/ui";
import { GRADES, STAGES, stageMeta, type Chemical, type Grade, type HideSupplier, type Holiday, type PhMaster, type RecipeLine, type Supplier, type SupplierMapRow } from "@/lib/kar/types";
import { Download, Plus, Trash2 } from "lucide-react";

const TABS = [
  { key: "recipe", label: "Recipe" },
  { key: "chemicals", label: "Chemicals" },
  { key: "suppliers", label: "Chemical Suppliers" },
  { key: "map", label: "Supplier Map" },
  { key: "hide", label: "Hide Suppliers" },
  { key: "ph", label: "pH Master" },
  { key: "holidays", label: "Holidays" },
  { key: "numbering", label: "Batch numbering & rounding" },
];
const TAB_KEYS = TABS.map((t) => t.key);

export default function Masters() {
  const { rows } = useStore();
  const [tab, setTab] = useState("recipe");
  useTabKeys(TAB_KEYS, setTab);
  const chemicals = useMemo(() => ([...(rows.chemicals ?? [])] as Chemical[]).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)), [rows.chemicals]);

  return (
    <div>
      <PageHead title="Tannery Masters" sub="Recipe, chemicals, supplier codes, supplier map, hide suppliers, pH by grade, holidays, batch numbering and chemical kg rounding. Recipe seed values are editable and flagged “confirm recipe values”. Keys 1–8 switch tabs; E = CSV on the Recipe tab." />
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {tab === "recipe" && <RecipeTab chemicals={chemicals} />}
      {tab === "chemicals" && <ChemicalsTab chemicals={chemicals} />}
      {tab === "suppliers" && <SuppliersTab chemicals={chemicals} />}
      {tab === "map" && <SupplierMapTab chemicals={chemicals} />}
      {tab === "hide" && <HideTab />}
      {tab === "ph" && <PhTab />}
      {tab === "holidays" && <HolidaysTab />}
      {tab === "numbering" && <NumberingTab />}
    </div>
  );
}

/* ---------------------------------- Recipe ---------------------------------- */

type RecipeDraft = Record<string, string>;
const pctKeys = ["pct_i", "pct_ii", "pct_iii", "pct_iv", "pct_heavy"] as const;
const timeKeys = ["time_i", "time_ii", "time_iii", "time_iv", "time_heavy"] as const;

function recipeDraft(l: RecipeLine): RecipeDraft {
  const d: RecipeDraft = {
    chemical_id: l.chemical_id ?? "",
    line_note: l.line_note ?? "",
    container: l.container ?? "Pit",
    pct_basis: l.pct_basis ?? "Soaking Wt",
    usual_supplier_code: l.usual_supplier_code ?? "",
  };
  for (const k of [...pctKeys, ...timeKeys]) d[k] = (l as any)[k] === null || (l as any)[k] === undefined ? "" : String((l as any)[k]);
  return d;
}

function RecipeTab({ chemicals }: { chemicals: Chemical[] }) {
  const { rows, upsert, remove } = useStore();
  const recipes = useMemo(() => ([...(rows.recipe_lines ?? [])] as RecipeLine[]).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)), [rows.recipe_lines]);
  const suppliers = (rows.suppliers ?? []) as Supplier[];
  const [addOpen, setAddOpen] = useState(false);
  const [draft, setDraft] = useState({ stage: "soaking", container: "Pit", chemical_id: "", line_note: "" });
  const [busy, setBusy] = useState(false);

  const chemOptions = chemicals.map((c) => ({ value: c.id, label: c.name }));
  const supOptions = suppliers.map((s) => ({ value: `${s.code}|${s.code} — ${s.name} (${s.chemical_id})`, label: `${s.code} — ${s.name} (${s.chemical_id})` }));

  const addLine = async () => {
    if (!draft.chemical_id) return toast.error("Pick the chemical (or Water).");
    const st = stageMeta(draft.stage as any);
    const usual = suppliersForChemical(rows, draft.chemical_id)[0]?.code ?? "";
    setBusy(true);
    try {
      await upsert("recipe_lines", {
        id: `${draft.stage}|${Date.now()}`,
        section: st.section, stage: st.key, stage_label: st.label, container: draft.container, line_note: draft.line_note.trim() || null,
        chemical_id: draft.chemical_id, pct_basis: st.basis, pct_i: null, pct_ii: null, pct_iii: null, pct_iv: null, pct_heavy: null,
        time_i: null, time_ii: null, time_iii: null, time_iv: null, time_heavy: null, usual_supplier_code: usual || null,
        sort_order: (recipes.reduce((a, r) => Math.max(a, r.sort_order ?? 0), 0) || 0) + 1, needs_confirm: true,
      });
      toast.success("Recipe line added — enter the % and time by grade.");
      setAddOpen(false);
      setDraft({ stage: draft.stage, container: draft.container, chemical_id: "", line_note: "" });
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () =>
    downloadCsv(
      "recipe-lines",
      recipes.map((l) => ({
        section: l.section, stage: l.stage_label, container: l.container, addition_note: l.line_note ?? "", chemical: l.chemical_id ?? "(to confirm)",
        "pct_basis": l.pct_basis, pct_I: l.pct_i ?? "", pct_II: l.pct_ii ?? "", pct_III: l.pct_iii ?? "", pct_IV: l.pct_iv ?? "", pct_Heavy: l.pct_heavy ?? "",
        time_I: l.time_i ?? "", time_II: l.time_ii ?? "", time_III: l.time_iii ?? "", time_IV: l.time_iv ?? "", time_Heavy: l.time_heavy ?? "",
        usual_supplier_code: l.usual_supplier_code ?? "", confirm_recipe_values: l.needs_confirm ? "CONFIRM" : "",
      })),
    );
  useExportKey(exportCsv);

  return (
    <div className="space-y-3">
      <Card
        title={`Recipe lines (${recipes.length})`}
        sub="Soaking, Pasting, Liming and Re-Liming % are of SOAKING weight; De-Liming onwards are of FLESH weight. Mixed-grade batches are computed lot by lot."
        right={
          <>
            <Badge tone="amber">Confirm recipe values</Badge>
            <Btn variant="outline" size="sm" onClick={exportCsv}><Download size={13} /> CSV</Btn>
            <Btn size="sm" onClick={() => setAddOpen((v) => !v)}><Plus size={14} /> Add line</Btn>
          </>
        }
        className="no-print"
      >
        {addOpen && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 items-end">
            <Field label="Stage">
              <YSelect value={draft.stage} onChange={(e) => setDraft({ ...draft, stage: e.target.value, container: stageMeta(e.target.value as any).basis === "Flesh Wt" ? (e.target.value === "pickling" ? "Paddle" : "Drum") : "Pit" })} options={STAGES.filter((s) => s.key !== "soaking" || true).map((s) => ({ value: s.key, label: `${s.section} — ${s.label}` }))} />
            </Field>
            <Field label="Container">
              <YSelect value={draft.container} onChange={(e) => setDraft({ ...draft, container: e.target.value })} options={["Pit", "Paddle", "Drum"].map((v) => ({ value: v, label: v }))} />
            </Field>
            <Field label="Chemical / product">
              <YSelect value={draft.chemical_id} onChange={(e) => setDraft({ ...draft, chemical_id: e.target.value })} placeholder="Select" options={[...chemOptions, { value: "Water", label: "Water (not tracked in stock)" }]} />
            </Field>
            <Field label="Addition note (optional)">
              <YInput value={draft.line_note} onChange={(e) => setDraft({ ...draft, line_note: e.target.value })} placeholder="e.g. 2nd addition" />
            </Field>
            <div className="flex gap-2">
              <Btn onClick={addLine} disabled={busy}>Add</Btn>
              <Btn variant="outline" onClick={() => setAddOpen(false)}>Cancel</Btn>
            </div>
          </div>
        )}
      </Card>

      <div className="overflow-x-auto border border-slate-300 rounded-md bg-white">
        <table className="text-[11px] border-collapse min-w-[1500px] w-full [&_th]:border [&_th]:border-slate-300 [&_td]:border [&_td]:border-slate-300 [&_th]:px-1 [&_th]:py-1 [&_th]:bg-slate-100 [&_th]:whitespace-nowrap [&_td]:px-1 [&_td]:py-1 [&_td]:align-middle">
          <thead>
            <tr>
              <th rowSpan={2}>Section / Stage</th><th rowSpan={2}>Container</th><th rowSpan={2}>Chemical / product</th><th rowSpan={2}>Addition</th>
              <th rowSpan={2}>% of</th>
              {GRADES.map((g) => <th key={g} className="text-center">% {g}</th>)}
              {GRADES.map((g) => <th key={g} className="text-center">Time {g} (min)</th>)}
              <th rowSpan={2}>Usual supplier</th><th rowSpan={2}>Save</th>
            </tr>
            <tr><th colSpan={10} className="text-center text-slate-500 font-normal">Yellow = type · grey = automatic</th></tr>
          </thead>
          <tbody>
            {recipes.map((l) => (
              <RecipeEditorRow key={`${l.id}-${l.updated_at ?? ""}`} line={l} chemOptions={chemOptions} supOptions={supOptions} onSave={(patch) => upsert("recipe_lines", { id: l.id, ...patch })} onDelete={async () => { if (await appConfirm({ title: `Delete recipe line ${l.chemical_id ?? l.line_note} (${l.stage_label})?`, destructive: true, confirmText: "Delete" })) await remove("recipe_lines", l.id); }} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RecipeEditorRow({ line, chemOptions, supOptions, onSave, onDelete }: { line: RecipeLine; chemOptions: { value: string; label: string }[]; supOptions: { value: string; label: string }[]; onSave: (patch: Partial<RecipeLine>) => Promise<any>; onDelete: () => Promise<void> }) {
  const initial = recipeDraft(line);
  const [d, setD] = useState<RecipeDraft>(initial);
  useEffect(() => setD(recipeDraft(line)), [line.id, line.updated_at]);
  const dirty = JSON.stringify(d) !== JSON.stringify(initial);
  const set = (k: string, v: string) => setD((x) => ({ ...x, [k]: v }));
  const save = async () => {
    const patch: Record<string, any> = {
      chemical_id: d.chemical_id || null, line_note: d.line_note || null, container: d.container, pct_basis: d.pct_basis,
      usual_supplier_code: d.usual_supplier_code || null,
    };
    for (const k of pctKeys) patch[k] = d[k] === "" ? null : Number(d[k]);
    for (const k of timeKeys) patch[k] = d[k] === "" ? null : Number(d[k]);
    await onSave(patch);
    toast.success("Recipe line saved");
  };
  const cell = "bg-[#fff8dc] border border-amber-400/50 rounded px-1 py-0.5 text-[11px] w-full";
  return (
    <tr>
      <td className="whitespace-nowrap"><div className="font-semibold">{line.stage_label}</div><div className="text-[10px] text-slate-500">{line.section}</div></td>
      <td><select className={cell} value={d.container} onChange={(e) => set("container", e.target.value)}>{["Pit", "Paddle", "Drum"].map((c) => <option key={c}>{c}</option>)}</select></td>
      <td><select className={cell} value={d.chemical_id} onChange={(e) => set("chemical_id", e.target.value)}><option value="">(to confirm)</option>{chemOptions.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}<option value="Water">Water</option></select></td>
      <td><input className={cx(cell, "w-24")} value={d.line_note} onChange={(e) => set("line_note", e.target.value)} placeholder="—" /></td>
      <td><select className={cell} value={d.pct_basis} onChange={(e) => set("pct_basis", e.target.value)}><option>Soaking Wt</option><option>Flesh Wt</option></select></td>
      {pctKeys.map((k) => <td key={k}><input type="number" step="0.01" className={cx(cell, "w-14 text-right")} value={d[k]} onChange={(e) => set(k, e.target.value)} /></td>)}
      {timeKeys.map((k) => <td key={k}><input type="number" step="1" className={cx(cell, "w-14 text-right")} value={d[k]} onChange={(e) => set(k, e.target.value)} /></td>)}
      <td><select className={cx(cell, "min-w-[140px]")} value={d.usual_supplier_code} onChange={(e) => set("usual_supplier_code", e.target.value)}><option value="">—</option>{supOptions.map((s) => { const code = s.value.split("|")[0]; return <option key={code} value={code}>{s.label}</option>; })}</select></td>
      <td className="whitespace-nowrap">
        <button type="button" disabled={!dirty} onClick={save} className={cx("px-1.5 py-0.5 rounded text-[11px] font-semibold border", dirty ? "bg-[#1b4332] text-white border-[#1b4332]" : "bg-slate-100 text-slate-400 border-slate-200")}>Save</button>
        <button type="button" onClick={onDelete} className="ml-1 p-0.5 text-red-700 hover:bg-red-50 rounded" title="Delete line"><Trash2 size={12} /></button>
      </td>
    </tr>
  );
}

/* -------------------------------- Chemicals -------------------------------- */

function ChemicalsTab({ chemicals }: { chemicals: Chemical[] }) {
  const { rows, upsert, remove } = useStore();
  const [name, setName] = useState("");
  const [minDraft, setMinDraft] = useState<Record<string, string>>({});
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});

  const add = async () => {
    const n = name.trim();
    if (!n) return toast.error("Enter the chemical name.");
    if (chemicals.some((c) => c.id.toLowerCase() === n.toLowerCase())) return toast.error("That chemical already exists.");
    await upsert("chemicals", { id: n, name: n, min_level: 0, sort_order: (chemicals.reduce((a, c) => Math.max(a, c.sort_order ?? 0), 0) || 0) + 1, note: "" });
    setName("");
    toast.success("Chemical added. Set its minimum level and map its suppliers.");
  };

  const del = async (c: Chemical) => {
    const used = (rows.recipe_lines ?? []).some((r: any) => r.chemical_id === c.id) || (rows.receipts ?? []).some((r: any) => r.chemical_id === c.id) || (rows.manual_issues ?? []).some((r: any) => r.chemical_id === c.id) || (rows.opening_stock ?? []).some((r: any) => r.chemical_id === c.id) || (rows.suppliers ?? []).some((r: any) => r.chemical_id === c.id) || (rows.supplier_map ?? []).some((r: any) => r.chemical_id === c.id);
    if (used) return toast.error("This chemical is used in the recipe, stock or suppliers. It cannot be deleted.");
    if (!(await appConfirm({ title: `Delete chemical ${c.name}?`, destructive: true, confirmText: "Delete" }))) return;
    await remove("chemicals", c.id);
  };

  return (
    <div className="space-y-3">
      <Card title="Add chemical" noPrint>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Chemical name" className="min-w-[260px]"><YInput value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. New Product X" /></Field>
          <Btn onClick={add}><Plus size={15} /> Add chemical</Btn>
        </div>
      </Card>
      <Card title={`Chemicals (${chemicals.length})`}>
        <RegTable>
          <thead><tr><th>#</th><th>Chemical (ledger id)</th><th className="text-right">Min level kg</th><th>Note</th><th>Suppliers mapped</th><th className="no-print">Actions</th></tr></thead>
          <tbody>
            {chemicals.map((c, i) => {
              const mapped = suppliersForChemical(rows, c.id);
              return (
                <tr key={c.id}>
                  <td>{i + 1}</td>
                  <td className="font-medium whitespace-nowrap">{c.name}</td>
                  <td className="text-right">
                    <input type="number" step="0.01" value={minDraft[c.id] ?? String(c.min_level ?? 0)} onChange={(e) => setMinDraft((m) => ({ ...m, [c.id]: e.target.value }))} onBlur={() => { const v = num(minDraft[c.id]); if (minDraft[c.id] !== undefined && v !== Number(c.min_level || 0)) void upsert("chemicals", { id: c.id, min_level: v }); }} className="w-24 text-right bg-[#fff8dc] border border-amber-400/60 rounded px-1 py-0.5 text-xs no-print" />
                    <span className="hidden print:inline">{c.min_level}</span>
                  </td>
                  <td>
                    <input value={noteDraft[c.id] ?? c.note ?? ""} onChange={(e) => setNoteDraft((m) => ({ ...m, [c.id]: e.target.value }))} onBlur={() => { if (noteDraft[c.id] !== undefined && noteDraft[c.id] !== (c.note ?? "")) void upsert("chemicals", { id: c.id, note: noteDraft[c.id] }); }} className="w-full bg-[#fff8dc] border border-amber-400/60 rounded px-1 py-0.5 text-xs no-print" placeholder="—" />
                    <span className="hidden print:inline">{c.note ?? ""}</span>
                  </td>
                  <td className="text-[11px]">{mapped.map((m) => `${m.code} ${m.name}`).join("; ") || "—"}</td>
                  <td className="no-print"><button type="button" onClick={() => del(c)} className="p-1 text-red-700 hover:bg-red-50 rounded" title="Delete"><Trash2 size={13} /></button></td>
                </tr>
              );
            })}
          </tbody>
        </RegTable>
      </Card>
    </div>
  );
}

/* ---------------------------- Chemical Suppliers ---------------------------- */

function SuppliersTab({ chemicals }: { chemicals: Chemical[] }) {
  const { rows, upsert, remove } = useStore();
  const suppliers = (rows.suppliers ?? []) as Supplier[];
  const [name, setName] = useState("");
  const [chem, setChem] = useState("");
  const [edit, setEdit] = useState<Supplier | null>(null);
  const [editName, setEditName] = useState("");
  const [search, setSearch] = useState("");

  const previewCode = name.trim() && chem ? suggestSupplierCode(name, chem, suppliers) : "";
  const filtered = suppliers.filter((s) => {
    const q = search.trim().toLowerCase();
    return !q || [s.code, s.name, s.chemical_id].some((v) => String(v ?? "").toLowerCase().includes(q));
  }).sort((a, b) => a.code.localeCompare(b.code));

  const add = async () => {
    const n = name.trim();
    if (!n) return toast.error("Enter the supplier name.");
    if (!chem) return toast.error("Pick the chemical this supplier supplies.");
    const code = suggestSupplierCode(n, chem, suppliers);
    if (suppliers.some((s) => s.code === code)) return toast.error("That supplier + chemical pair already exists with code " + code + ".");
    await upsert("suppliers", { id: code, code, name: n, chemical_id: chem });
    toast.success(`Supplier saved as ${code}`);
    setName("");
    setChem("");
  };

  const del = async (s: Supplier) => {
    const used = (rows.receipts ?? []).some((r: any) => r.supplier_code === s.code) || (rows.supplier_map ?? []).some((m: any) => m.supplier_code === s.code) || (rows.opening_stock ?? []).some((o: any) => o.supplier_code === s.code);
    if (used) return toast.error("This supplier code is used in receipts, opening stock or Supplier Map. Remove those first.");
    if (!(await appConfirm({ title: `Delete supplier ${s.code} — ${s.name} (${s.chemical_id})?`, destructive: true, confirmText: "Delete" }))) return;
    await remove("suppliers", s.code);
  };

  const saveEdit = async () => {
    if (!edit || !editName.trim()) return;
    await upsert("suppliers", { id: edit.code, name: editName.trim() });
    setEdit(null);
    toast.success("Supplier name updated");
  };

  return (
    <div className="space-y-3">
      <Card title="Add supplier + chemical" sub="ONE code per supplier + chemical pair. The code is made from the supplier name (GAFOOR TRADERS → GT-01). The same supplier supplying another chemical gets a different code." noPrint>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <Field label="Supplier name"><YInput value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Gafoor Traders" /></Field>
          <Field label="Chemical supplied"><YSelect value={chem} onChange={(e) => setChem(e.target.value)} placeholder="Select chemical" options={chemicals.map((c) => ({ value: c.id, label: c.name }))} /></Field>
          <Field label="Code (auto)"><div className="rounded bg-slate-100 border border-slate-300 px-2 py-1.5 text-sm font-bold">{previewCode || "—"}</div></Field>
          <div><Btn onClick={add}><Plus size={15} /> Add supplier</Btn></div>
        </div>
      </Card>
      <Card title={`Chemical suppliers (${filtered.length})`} right={<input className="border border-slate-300 rounded px-2 py-1 text-xs w-48" placeholder="Search code / name / chemical" value={search} onChange={(e) => setSearch(e.target.value)} />}>
        {filtered.length === 0 ? <Empty>No suppliers found.</Empty> : (
          <RegTable>
            <thead><tr><th>Code</th><th>Supplier name</th><th>Chemical supplied</th><th>Usual for this chemical?</th><th>Used in receipts</th><th>Actions</th></tr></thead>
            <tbody>
              {filtered.map((s) => {
                const usual = (rows.supplier_map ?? []).some((m: any) => m.chemical_id === s.chemical_id && m.supplier_code === s.code);
                const used = (rows.receipts ?? []).filter((r: any) => r.supplier_code === s.code).length;
                return (
                  <tr key={s.id}>
                    <td className="font-semibold">{s.code}</td>
                    <td>{s.name}</td>
                    <td>{s.chemical_id}</td>
                    <td>{usual ? <Badge tone="green">Mapped</Badge> : <Badge tone="amber">Not mapped</Badge>}</td>
                    <td className="text-right">{used}</td>
                    <td className="whitespace-nowrap">
                      <button type="button" onClick={() => { setEdit(s); setEditName(s.name); }} className="text-[11px] px-1.5 py-0.5 rounded border border-slate-300 hover:bg-slate-50">Edit name</button>
                      <button type="button" onClick={() => del(s)} className="ml-1 p-1 text-red-700 hover:bg-red-50 rounded" title="Delete"><Trash2 size={13} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </RegTable>
        )}
        {edit && (
          <div className="mt-3 flex flex-wrap items-end gap-2 rounded border border-slate-300 p-3 bg-slate-50">
            <Field label={`Edit name for ${edit.code} (${edit.chemical_id})`} className="min-w-[260px]"><YInput value={editName} onChange={(e) => setEditName(e.target.value)} /></Field>
            <Btn onClick={saveEdit}>Save name</Btn>
            <Btn variant="outline" onClick={() => setEdit(null)}>Cancel</Btn>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------- Supplier Map ------------------------------- */

function SupplierMapTab({ chemicals }: { chemicals: Chemical[] }) {
  const { rows, upsert, remove } = useStore();
  const suppliers = (rows.suppliers ?? []) as Supplier[];
  const map = (rows.supplier_map ?? []) as SupplierMapRow[];
  const [filter, setFilter] = useState("");

  const setSlot = async (chemical: string, priority: number, code: string) => {
    const existing = map.find((m) => m.chemical_id === chemical && Number(m.priority) === priority);
    if (!code) {
      if (existing) await remove("supplier_map", existing.id);
      return;
    }
    // remove rows of this chemical that hold the same supplier in another slot, or the same priority
    const clash = map.filter((m) => m.chemical_id === chemical && m.id !== existing?.id && (m.supplier_code === code || Number(m.priority) === priority));
    for (const c of clash) await remove("supplier_map", c.id);
    await upsert("supplier_map", { id: existing?.id ?? `${chemical}|${code}`, chemical_id: chemical, supplier_code: code, priority });
  };

  const shown = chemicals.filter((c) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    const names = suppliersForChemical(rows, c.id).map((s) => `${s.name} ${s.code}`).join(" ");
    return `${c.name} ${names}`.toLowerCase().includes(q);
  });

  // reverse view: supplier → chemicals
  const reverse = useMemo(() => {
    const m = new Map<string, { code: string; name: string; chemicals: string[] }>();
    for (const s of suppliers) m.set(s.code, { code: s.code, name: s.name, chemicals: [] });
    for (const row of [...map].sort((a, b) => Number(a.priority) - Number(b.priority))) {
      const s = suppliers.find((x) => x.code === row.supplier_code);
      if (!s) continue;
      const entry = m.get(s.code) ?? { code: s.code, name: s.name, chemicals: [] };
      entry.chemicals.push(`${row.chemical_id}${rows.suppliers.find((x: any) => x.code === row.supplier_code && x.chemical_id === row.chemical_id) ? "" : " (not in master)"}`);
      m.set(s.code, entry);
    }
    return [...m.values()];
  }, [map, suppliers, rows.suppliers]);

  return (
    <div className="space-y-3">
      <Card title="Supplier Map — up to 3 usual suppliers per chemical" sub="Receipts suggest these suppliers and codes. A supplier can serve many chemicals; a chemical can have several suppliers." right={<input className="border border-slate-300 rounded px-2 py-1 text-xs w-48" placeholder="Filter chemical / supplier" value={filter} onChange={(e) => setFilter(e.target.value)} />}>
        <div className="overflow-x-auto border border-slate-300 rounded-md">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-slate-100">
              <tr><th className="text-left px-1.5 py-1 border border-slate-300">Chemical</th><th className="text-left px-1.5 py-1 border border-slate-300">Usual supplier 1</th><th className="text-left px-1.5 py-1 border border-slate-300">Usual supplier 2</th><th className="text-left px-1.5 py-1 border border-slate-300">Usual supplier 3</th></tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <td className="px-1.5 py-1 border border-slate-300 font-medium whitespace-nowrap">{c.name}</td>
                  {[1, 2, 3].map((p) => {
                    const current = map.find((m) => m.chemical_id === c.id && Number(m.priority) === p)?.supplier_code ?? "";
                    const opts = suppliers.filter((s) => s.chemical_id === c.id);
                    const others = suppliers.filter((s) => s.chemical_id !== c.id);
                    const cur = suppliers.find((s) => s.code === current);
                    return (
                      <td key={p} className="px-1.5 py-1 border border-slate-300">
                        <select
                          value={current}
                          onChange={(e) => void setSlot(c.id, p, e.target.value)}
                          className="bg-[#fff8dc] border border-amber-400/60 rounded px-1 py-0.5 text-xs w-full min-w-[180px]"
                        >
                          <option value="">—</option>
                          {opts.map((s) => <option key={s.code} value={s.code}>{s.code} — {s.name}</option>)}
                          {cur && !opts.some((s) => s.code === cur.code) && <option value={cur.code}>{cur.code} — {cur.name} (not mapped in master)</option>}
                          {p === 1 && others.length > 0 && (
                            <optgroup label="Other suppliers (pair not in master)">
                              {others.map((s) => <option key={s.code} value={s.code}>{s.code} — {s.name} [{s.chemical_id}]</option>)}
                            </optgroup>
                          )}
                        </select>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Reverse view — supplier → chemicals" noPrint>
        <RegTable>
          <thead><tr><th>Code</th><th>Supplier</th><th>Mapped chemicals</th></tr></thead>
          <tbody>
            {reverse.map((r) => (
              <tr key={r.code}><td className="font-semibold">{r.code}</td><td>{r.name}</td><td>{r.chemicals.join("; ") || "—"}</td></tr>
            ))}
          </tbody>
        </RegTable>
      </Card>
    </div>
  );
}

/* ------------------------------ Hide Suppliers ------------------------------ */

function nextHideCode(name: string, existing: { code: string }[]): string {
  const prefix = supplierInitials(name).slice(0, 2);
  const nums = existing.map((h) => { const m = new RegExp(`^${prefix}-(\\d+)$`).exec((h.code || "").toUpperCase()); return m ? Number(m[1]) : 0; }).filter((n) => n > 0);
  return `${prefix}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(2, "0")}`;
}

function HideTab() {
  const { rows, upsert, remove } = useStore();
  const hide = ([...(rows.hide_suppliers ?? [])] as HideSupplier[]).sort((a, b) => a.code.localeCompare(b.code));
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [editId, setEditId] = useState<string | null>(null);

  const save = async () => {
    const n = name.trim();
    if (!n) return toast.error("Enter the hide supplier name.");
    const c = (editId ? code : code.trim() || nextHideCode(n, hide)).toUpperCase();
    if (hide.some((h) => h.code === c && h.id !== editId)) return toast.error("Code already used.");
    if (editId) {
      await upsert("hide_suppliers", { id: editId, code: c, name: n });
      // update stored names on lots that used this supplier
      for (const lot of rows.lots ?? []) if (lot.hide_supplier_code === c && lot.hide_supplier_name !== n) await upsert("lots", { id: lot.id, hide_supplier_name: n });
      toast.success("Hide supplier updated");
    } else {
      await upsert("hide_suppliers", { id: c, code: c, name: n });
      toast.success(`Hide supplier saved as ${c}`);
    }
    setName(""); setCode(""); setEditId(null);
  };

  return (
    <div className="space-y-3">
      <Card title="Hide suppliers" sub="Code + name. Used in the Lot Register." noPrint>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <Field label="Supplier name"><YInput value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Gafoor Traders" /></Field>
          <Field label={editId ? "Code" : "Code (blank = auto)"}><YInput value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder={editId ? "" : name ? nextHideCode(name, hide) : "Auto"} disabled={!!editId} /></Field>
          <div className="flex gap-2">
            <Btn onClick={save}><Plus size={15} /> {editId ? "Update" : "Add"}</Btn>
            {editId && <Btn variant="outline" onClick={() => { setEditId(null); setName(""); setCode(""); }}>Cancel</Btn>}
          </div>
        </div>
      </Card>
      <Card title={`Hide suppliers (${hide.length})`}>
        <RegTable>
          <thead><tr><th>Code</th><th>Name</th><th>Lots received</th><th>Actions</th></tr></thead>
          <tbody>
            {hide.map((h) => (
              <tr key={h.id}>
                <td className="font-semibold">{h.code}</td><td>{h.name}</td>
                <td>{(rows.lots ?? []).filter((l: any) => l.hide_supplier_code === h.code).length}</td>
                <td className="whitespace-nowrap">
                  <button type="button" className="text-[11px] px-1.5 py-0.5 rounded border border-slate-300 hover:bg-slate-50" onClick={() => { setEditId(h.id); setName(h.name); setCode(h.code); }}>Edit</button>
                  <button type="button" className="ml-1 p-1 text-red-700 hover:bg-red-50 rounded" onClick={async () => { if ((rows.lots ?? []).some((l: any) => l.hide_supplier_code === h.code)) return toast.error("Lots use this supplier. It cannot be deleted."); if (await appConfirm({ title: `Delete hide supplier ${h.code} — ${h.name}?`, destructive: true, confirmText: "Delete" })) await remove("hide_suppliers", h.id); }}><Trash2 size={13} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </RegTable>
      </Card>
    </div>
  );
}

/* --------------------------------- pH Master --------------------------------- */

function PhTab() {
  const { rows, upsert } = useStore();
  const ph = (rows.ph_master ?? []) as PhMaster[];
  const [draft, setDraft] = useState<Record<string, string>>({});
  return (
    <Card title="pH master by grade" sub="Shown on process sheet stage headers. Leave blank if not set — the sheet then prints a blank line for pen entry.">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 max-w-3xl">
        {GRADES.map((g: Grade) => {
          const row = ph.find((p) => p.grade === g);
          return (
            <Field key={g} label={`Grade ${g} pH`}>
              <YInput
                type="number" step="0.1"
                value={draft[g] ?? (row?.ph === null || row?.ph === undefined ? "" : String(row.ph))}
                onChange={(e) => setDraft((d) => ({ ...d, [g]: e.target.value }))}
                onBlur={() => { if (draft[g] !== undefined) void upsert("ph_master", { id: g, grade: g, ph: draft[g] === "" ? null : Number(draft[g]) }); }}
                placeholder="not set"
              />
            </Field>
          );
        })}
      </div>
    </Card>
  );
}

/* --------------------------------- Holidays --------------------------------- */

function HolidaysTab() {
  const { rows, upsert, remove } = useStore();
  const [year, setYear] = useState("2026");
  const holidays = ([...(rows.holidays ?? [])] as Holiday[]).filter((h) => !year || String(h.date).startsWith(year)).sort((a, b) => a.date.localeCompare(b.date));
  const [form, setForm] = useState({ date: todayISO(), name: "", skip: "Y" });

  const add = async () => {
    if (!form.date) return toast.error("Pick the holiday date.");
    if (!form.name.trim()) return toast.error("Enter the holiday name.");
    if ((rows.holidays ?? []).some((h: any) => h.date === form.date)) return toast.error("A holiday already exists on that date. Edit it in the list.");
    await upsert("holidays", { id: form.date, date: form.date, name: form.name.trim(), skip: form.skip === "Y", year: Number(form.date.slice(0, 4)) });
    setForm({ date: form.date, name: "", skip: "Y" });
    toast.success("Holiday added");
  };

  const years = [...new Set(["2026", ...(rows.holidays ?? []).map((h: any) => String(h.date).slice(0, 4))])].sort();

  return (
    <div className="space-y-3">
      <Card title="Tamil Nadu approved holidays" sub="Skip = Y means the day is a non-working day everywhere dates are auto-computed (Sundays are always non-working). Skip = N keeps it as a working day." noPrint>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end">
          <Field label="Date"><YDate type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          <Field label="Holiday name" className="md:col-span-2"><YInput value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Pongal" /></Field>
          <Field label="Skip working day?"><YSelect value={form.skip} onChange={(e) => setForm({ ...form, skip: e.target.value })} options={[{ value: "Y", label: "Y — non-working day" }, { value: "N", label: "N — working day" }]} /></Field>
          <div><Btn onClick={add}><Plus size={15} /> Add holiday</Btn></div>
        </div>
      </Card>
      <Card title={`Holidays${year ? ` — ${year}` : ""} (${holidays.length})`} right={<YSelect value={year} onChange={(e) => setYear(e.target.value)} options={[{ value: "", label: "All years" }, ...years.map((y) => ({ value: y, label: y }))]} className="!w-28 !py-1" />}>
        <RegTable>
          <thead><tr><th>#</th><th>Date</th><th>Day</th><th>Holiday</th><th>Skip (non-working)</th><th className="no-print">Actions</th></tr></thead>
          <tbody>
            {holidays.map((h, i) => (
              <tr key={h.id}>
                <td>{i + 1}</td>
                <td className="whitespace-nowrap">{fmtDate(h.date)}</td>
                <td>{new Date(h.date + "T12:00:00").toLocaleDateString("en-IN", { weekday: "short" })}</td>
                <td>{h.name}</td>
                <td>
                  <select value={h.skip !== false ? "Y" : "N"} onChange={(e) => void upsert("holidays", { id: h.id, skip: e.target.value === "Y" })} className="bg-[#fff8dc] border border-amber-400/60 rounded px-1.5 py-0.5 text-xs no-print">
                    <option value="Y">Y</option><option value="N">N</option>
                  </select>
                  <span className="hidden print:inline">{h.skip !== false ? "Y" : "N"}</span>
                </td>
                <td className="no-print">
                  <button type="button" className="p-1 text-red-700 hover:bg-red-50 rounded" onClick={async () => { if (await appConfirm({ title: `Delete holiday ${h.name} (${fmtDate(h.date)})?`, destructive: true, confirmText: "Delete" })) await remove("holidays", h.id); }}><Trash2 size={13} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </RegTable>
      </Card>
    </div>
  );
}

/* ------------------------------- Batch numbering ------------------------------- */

function NumberingTab() {
  const { rows, upsert } = useStore();
  const s = (rows.settings ?? []).find((r: any) => r.id === "app");
  const [prefix, setPrefix] = useState(s?.batch_prefix ?? "A");
  const [start, setStart] = useState(String(s?.batch_start ?? 513));
  useEffect(() => { setPrefix(s?.batch_prefix ?? "A"); setStart(String(s?.batch_start ?? 513)); }, [s?.batch_prefix, s?.batch_start]);
  const maxSeq = (rows.batches ?? []).reduce((a: number, b: any) => Math.max(a, Number(b.batch_seq) || 0), 0);
  const nextSeq = Math.max(maxSeq, num(start) - 1) + 1;
  const roundDp = Number(s?.round_dp ?? 2);
  const saveRounding = async (value: string) => {
    const dp = Number(value);
    await upsert("settings", { id: "app", round_dp: dp });
    toast.success(`Chemical kg rounding set to ${kgDpText(dp)}`);
  };
  return (
    <div className="space-y-3">
      <Card title="Batch prefix and start number" sub="batch_no = prefix + running number in entry order. Batch numbers are unique and never reused.">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end max-w-3xl">
          <Field label="Batch prefix"><YInput value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase())} placeholder="A" /></Field>
          <Field label="Series starts at"><YInput type="number" min={1} value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label="Next batch no. (auto)"><div className="rounded bg-slate-100 border border-slate-300 px-2 py-1.5 text-sm font-bold">{prefix || "A"}{nextSeq}</div></Field>
          <div><Btn onClick={async () => { if (!prefix.trim()) return toast.error("Enter a prefix."); await upsert("settings", { id: "app", batch_prefix: prefix.trim(), batch_start: Math.max(1, Math.round(num(start))) }); toast.success("Batch numbering saved"); }}>Save numbering</Btn></div>
        </div>
        <p className="text-[11px] text-slate-500 mt-2">Existing batches keep their numbers. The next number is the higher of the start series and the last number already used.</p>
      </Card>

      <Card
        title="Chemical kg rounding"
        sub="Option for every chemical quantity: recipe, stock ledger, FIFO register, shortages, usage, receipts and process sheets. Rounding is half up."
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end max-w-3xl">
          <Field label="Decimal places" hint={`Step = ${kgStep(roundDp)} kg`}>
            <YSelect
              value={String([0, 1, 2, 3, 4].includes(roundDp) ? roundDp : 2)}
              onChange={(e) => void saveRounding(e.target.value)}
              options={ROUND_DP_OPTIONS.map((dp) => ({ value: String(dp), label: `${dp} — ${kgDpText(dp)}` }))}
            />
          </Field>
          <div className="rounded bg-slate-100 border border-slate-300 px-3 py-2 text-xs text-slate-700 md:col-span-2">
            Example: 12.3456 kg → <b>{roundTo(12.3456, [0, 1, 2, 3, 4].includes(roundDp) ? roundDp : 2).toFixed([0, 1, 2, 3, 4].includes(roundDp) ? roundDp : 2)}</b> kg ·
            12.5 kg → <b>{roundTo(12.5, [0, 1, 2, 3, 4].includes(roundDp) ? roundDp : 2).toFixed([0, 1, 2, 3, 4].includes(roundDp) ? roundDp : 2)}</b> kg
          </div>
        </div>
        <p className="text-[11px] text-slate-500 mt-2">Default is 2 decimals (0.01 kg). Changing this recalculates every screen and CSV at once. Receipt, opening and manual-issue quantities that you typed stay as entered.</p>
      </Card>
    </div>
  );
}
