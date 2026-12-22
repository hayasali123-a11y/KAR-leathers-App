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

export type ProcessStage = "raw" | "crushing" | "wetting" | "pulping" | 