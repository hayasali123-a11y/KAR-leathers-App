// Types for the KAR Factory Suite (Module A: Tannery Process & Chemical Ledger,
// Module B: TN Factories Forms & Attendance/Payroll).

export type PageId =
  | "dashboard"
  | "process"
  | "chemicals"
  | "ledger"
  | "forms"
  | "attendance"
  | "payroll"
  | "settings";

export type ProcessStage = "raw" | "crushing" | "wetting" | "pulping" | "drying" | "tanning" | "retanning" | "finishing";

export type LedgerDirection = "in" | "out";

export interface LedgerEntry {
  id: string;
  org_id: string;
  date: string;
  description: string;
  category: string;
  amount: number;
  direction: LedgerDirection;
  stock_item_id: string | null;
  created_at: string;
}

export interface StockMovement {
  id: string;
  item_id: string;
  date: string;
  quantity: number;
  unit_cost: number;
  kind: "opening" | "purchase" | "issue" | "wastage" | "adjustment";
  reference: string | null;
}

export interface ProcessBatch {
  id: string;
  process_stage: ProcessStage;
  date: string;
  quantity: number;
  output_quantity: number;
  description: string | null;
}

export interface ChemicalUsage {
  id: string;
  batch_id: string;
  chemical_id: string;
  quantity: number;
  unit: string;
  consumed: boolean;
}

export interface Employee {
  id: string;
  employee_code: string;
  name: string;
  department: string | null;
  designation: string | null;
  daily_wage: number;
  joining_date: string;
  active: boolean;
}

export interface AttendanceEntry {
  id: string;
  employee_id: string;
  date: string;
  status: "present" | "absent" | "leave" | "half_day";
  hours: number | null;
}

export interface PayrollEntry {
  id: string;
  employee_id: string;
  month: string;
  days_present: number;
  days_absent: number;
  days_leave: number;
  overtime_hours: number;
  overtime_rate: number;
  bonus: number;
  deduction: number;
  net_pay: number;
  paid_at: string | null;
}
