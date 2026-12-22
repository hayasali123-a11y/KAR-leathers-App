// RequireTab: hides a tab when the signed-in role is not allowed to see it.
import React from "react";

export type Role = "admin" | "accountant" | "operator";

export function canSee(role: Role, required: Role[]): boolean {
  return required.includes(role);
}

export function RequireTab({
  role,
  required,
  children,
}: {
  role: Role;
  required: Role[];
  children: React.ReactNode;
}) {
  if (!canSee(role, required)) return null;
  return <>{children}</>;
}

export default RequireTab;
