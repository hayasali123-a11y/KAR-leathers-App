// Navigation for the factory suite.
import type { PageId } from "@/lib/kar/types";

export interface NavItem {
  id: PageId;
  label: string;
  icon: string;
  group: "process" | "financials" | "staff";
  adminOnly?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: "layout-dashboard", group: "process" },
  { id: "process", label: "Tannery Process", icon: "factory", group: "process" },
  { id: "chemicals", label: "Chemical Ledger", icon: "flask-conical", group: "process" },
  { id: "ledger", label: "Ledger", icon: "receipt", group: "financials", adminOnly: true },
  { id: "forms", label: "TN Factories Forms", icon: "file-text", group: "financials", adminOnly: true },
  { id: "attendance", label: "Attendance", icon: "clock", group: "staff" },
  { id: "payroll", label: "Payroll", icon: "banknote", group: "staff", adminOnly: true },
  { id: "settings", label: "Settings", icon: "settings", group: "staff" },
];

export function visibleNav(role: string): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.adminOnly || role === "admin");
}

export function pagePath(page: PageId): string {
  return `/app/${page === "dashboard" ? "dashboard" : page}`;
}
