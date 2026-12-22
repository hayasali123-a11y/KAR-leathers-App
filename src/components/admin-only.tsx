// AdminOnly: renders children only for an admin user.
import React from "react";
import { useAuth } from "@/lib/auth-hooks";

export function AdminOnly({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== "admin") return null;
  return <>{children}</>;
}

export default AdminOnly;
