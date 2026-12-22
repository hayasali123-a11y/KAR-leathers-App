// Permission checks by role.
export type Role = "admin" | "accountant" | "operator";

const ADMIN_ONLY = "admin";

export function can(role: Role | null | undefined, action: "admin_only" | "delete" | "financial"): boolean {
  if (role === "admin") return true;
  if (action === "admin_only" || action === "delete") return false;
  return role === "accountant" || role === "operator";
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  accountant: "Accountant",
  operator: "Operator",
};

export { ADMIN_ONLY };
