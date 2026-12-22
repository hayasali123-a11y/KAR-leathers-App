// AppExtras: small bits of chrome that the app shell needs.
import React from "react";
import { Badge } from "@/components/ui/badge";

export function OfflineBadge({ online }: { online: boolean }) {
  return <Badge variant={online ? "secondary" : "destructive"}>{online ? "Online" : "Offline"}</Badge>;
}

export function PageTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="text-xl font-semibold tracking-tight">{children}</h1>;
}

export default AppExtras;
