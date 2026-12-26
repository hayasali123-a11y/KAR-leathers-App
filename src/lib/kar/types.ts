/** Data model for KAR Factory Suite. All dates are ISO strings (yyyy-mm-dd); all weights are kg. */

export const GRADES = ["I", "II", "III", "IV", "Heavy"] as const;
export type Grade = (typeof GRADES)[number];

export const STAGES = [
  { key: "soaking", label: "Soaking", section: "Beamhouse", basis: "Soaking Wt" },
  { key: "pasting", label: "Pasting", section: "Beamhouse", basis: "Soaking Wt" },
  { key: "liming", label: "Liming", section: "Beamhouse", basis: "Soaking Wt" },
  { key: "reliming", label: "Re-Liming", section: "Beamhouse", basis: "Soaking Wt" },
  { key: "deliming", label: "De-Liming", section: "Beamhouse", basis: "Flesh Wt" },
  { key: "washing", label: "Washing", section: "Beamhouse", basis: "Flesh Wt" },
  { key: "pickling", label: "Pickling", section: "Beamhouse", basis: "Flesh Wt" },
  { key: "tanning", label: "Tanning", section: "Tanning", basis: "Flesh Wt" },
  { key: "myrobing", label: "Myrobing", section: "Tanning", basis: "Flesh Wt" },
  { key: "retanning", label: "Re-Tanning (G.S. Powder)", section: "Tanning", basis: "Flesh Wt" },
  { key: "oiling", label: "Oiling", section: "Tanning", basis: "Flesh Wt" },
] as const;

export type StageKey = (typeof STAGES)[number]["key"];
export const STAGE_KEYS = STAGES.map((s) => s.key) as StageKey[];
export const stageMeta = (key: StageKey) => STAGES.find((s) => s.key === key)!;
export const SHEET1_STAGES: StageKey[] = ["soaking", "pasting", "liming", "reliming", "deliming", "washing", "pickling"];
export const SHEET2_STAGES: StageKey[] = ["tanning", "myrobing", "retanning", "oiling"];

/** Date override columns on a batch. A null value means "auto-compute". */
export const OP_DATE_FIELDS = [
  "pasting_date",
  "liming_date",
  "reliming_date",
  "deliming_date",
  "washing_date",
  "pickling_date",
  "tanning_date",
  "myrobing_date",
  "oiling_date",
] as const;
export type OpDateField = (typeof OP_DATE_FIELDS)[number];
export const OP_DATE_LABEL: Record<OpDateField, string> = {
  pasting_date: "Pasting",
  liming_date: "Liming",
  reliming_date: "Re-Liming",
  deliming_date: "De-Liming",
  washing_date: "Washing",
  pickling_date: "Pickling",
  tanning_date: "Tanning",
  myrobing_date: "Myrobing",
  oiling_date: "Oiling",
};

export const TABLES = [
  // Tannery
  "settings",
  "chemicals",
  "suppliers",
  "supplier_map",
  "hide_suppliers",
  "ph_master",
  "holidays",
  "recipe_lines",
  "opening_stock",
  "lots",
  "soakings",
  "batches",
  "batch_lots",
  "receipts",
  "manual_issues",
  // Factories Act
  "workers",
  "attendance_entries",
  "wage_week_rates",
  "shifts",
  "factory_settings",
  "month_settings",
  "national_holidays",
  "festival_holidays",
  "form15_entries",
  "form25_remarks",
] as const;
export type TableName = (typeof TABLES)[number];

export type BaseRow = { id: string; org_id?: string; created_at?: string; updated_at?: string };
export type Row = BaseRow & Record<string, any>;

export type Settings = BaseRow & { batch_prefix: string; batch_start: number };
export type Chemical = BaseRow & { name: string; min_level: number; sort_order: number; note?: string | null };
export type Supplier = BaseRow & { code: string; name: string; chemical_id: string };
export type SupplierMapRow = BaseRow & { chemical_id: string; supplier_code: string; priority: number };
export type HideSupplier = BaseRow & { code: string; name: string };
export type PhMaster = BaseRow & { grade: Grade; ph: number | null };
export type Holiday = BaseRow & { date: string; name: string; skip: boolean };

export type RecipeLine = BaseRow & {
  section: string;
  stage: StageKey;
  stage_label: string;
  container: string;
  line_note?: string | null;
  chemical_id: string | null;
  pct_basis: "Soaking Wt" | "Flesh Wt";
  pct_i: number | null;
  pct_ii: number | null;
  pct_iii: number | null;
  pct_iv: number | null;
  pct_heavy: number | null;
  time_i: number | null;
  time_ii: number | null;
  time_iii: number | null;
  time_iv: number | null;
  time_heavy: number | null;
  usual_supplier_code: string | null;
  sort_order: number;
  needs_confirm: boolean;
};

export type OpeningStock = BaseRow & {
  chemical_id: string;
  stock_on_start: number;
  start_date: string | null;
  opening_batch_no: string | null;
  kg_per_bag: number | null;
  supplier_code: string | null;
  supplier_name: string | null;
};

export type Lot = BaseRow & {
  lot_no: string;
  received_date: string;
  hide_supplier_code: string;
  hide_supplier_name: string;
  invoice_no: string;
  invoice_date: string;
  total_pieces: number;
};

export type Soaking = BaseRow & {
  date: string;
  lot_id: string;
  lot_no: string;
  grade: Grade;
  pieces: number;
  soaking_wt_kg: number;
};

export type Batch = BaseRow & {
  batch_no: string;
  batch_seq: number;
  date: string;
  flesh_wt_kg: number;
  pasting_date?: string | null;
  liming_date?: string | null;
  reliming_date?: string | null;
  deliming_date?: string | null;
  washing_date?: string | null;
  pickling_date?: string | null;
  tanning_date?: string | null;
  myrobing_date?: string | null;
  oiling_date?: string | null;
  tanning_drum?: string | null;
  myrobing_drum?: string | null;
  oiling_drum?: string | null;
  remarks?: string | null;
};

export type BatchLot = BaseRow & {
  batch_id: string;
  lot_key: string;
  lot_id: string;
  lot_no: string;
  soak_date: string;
  part: string;
  grade: Grade;
  pieces: number;
  position: number;
};

export type Receipt = BaseRow & {
  date: string;
  chemical_id: string;
  bill_no: string;
  supplier_code: string;
  supplier_name: string;
  rate_per_kg: number;
  qty_kg: number;
  remarks?: string | null;
  chemical_batch_no: string;
  kg_per_bag: number;
};

export type ManualIssue = BaseRow & {
  date: string;
  chemical_id: string;
  qty_kg: number;
  reason: string;
};

/* ------------------------------ Module B ------------------------------ */

export type Gender = "Male" | "Female" | "Male Adolescent" | "Female Adolescent";
export type PayType = "Monthly" | "Daily";

export type Worker = BaseRow & {
  serial: number;
  name: string;
  worker_id: string;
  gender: Gender | string;
  father_spouse: string;
  dob: string;
  present_address: string;
  permanent_address: string;
  aadhaar: string;
  doj: string;
  designation: string;
  epf_uan: string;
  esic_no: string;
  bank_details: string;
  mobile: string;
  exit_date: string;
  exit_reason?: string;
  remarks?: string;
  permanent_date?: string;
  suspension_period?: string;
  email?: string;
  pay_type: PayType;
  shift: string;
  monthly_salary: number;
  day_wage: number;
  esi_applies: boolean;
};

export type AttCode = "" | "P" | "A" | "EL" | "CL" | "ML" | "OL";
export const ATT_CODES: AttCode[] = ["P", "A", "EL", "CL", "ML", "OL"];
export const ATT_CODE_LABEL: Record<string, string> = {
  P: "Present",
  A: "Absent",
  EL: "Earned leave",
  CL: "Casual leave",
  ML: "Medical leave",
  OL: "Other leave",
  WO: "Weekly off",
  NH: "National holiday",
  FH: "Festival holiday",
};

export type AttendanceEntry = BaseRow & { worker_id: string; date: string; month: string; code: Exclude<AttCode, ""> };
export type WageWeekRate = BaseRow & { worker_id: string; month: string; week: number; rate: number | null };
export type Shift = BaseRow & { name: string; commence: string; rest: string; end: string; hours: number; sort_order: number };
export type PayRuleMode = "Yes" | "No" | "Conditional";

export type FactorySettings = BaseRow & {
  factory_name: string;
  address: string;
  registration_no: string;
  occupier: string;
  manager: string;
  weekly_off_day: number;
  week_start_day: number;
  weekly_off_rule: PayRuleMode;
  holiday_rule: PayRuleMode;
  min_days_for_weekly_off: number;
  leave_counts_for_weekly_off: boolean;
  holiday_check_nearest_working: boolean;
  apply_rules_to_monthly: boolean;
  blank_is_absent: boolean;
  pf_rate: number;
  pf_ceiling: number;
  esi_rate: number;
  esi_limit: number;
  lwf: number;
  days_divisor: number;
  default_shift_monthly: string;
  default_shift_daily: string;
  carry_forward_rate: boolean;
};

export type MonthSettings = BaseRow & { month: string };
export type NationalHoliday = BaseRow & { month: string; date: string; name: string };
export type FestivalHoliday = BaseRow & {
  month: string;
  date: string;
  name: string;
  proceedings_no?: string;
  proceedings_date?: string;
};
export type Form15Entry = BaseRow & {
  worker_id: string;
  month: string;
  leave_opening_typed: number | null;
  leave_earned: number;
  leave_from: string;
  leave_to: string;
  leave_availed_days: number;
  remarks?: string;
};
export type Form25Remark = BaseRow & { worker_id: string; month: string; remarks: string };

export const KAR_ORG_ID = "11111111-1111-4111-8111-111111111111";
