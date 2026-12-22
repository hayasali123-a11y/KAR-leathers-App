// Global context for the factory suite: the active month and the org user.
import React from "react";

import { currentMonthSetup, type MonthSetup } from "@/lib/kar/useMonthSetup";

export type KarUser = {
  id: string;
  name: string;
  role: "admin" | "accountant" | "operator";
  factory_id: string | null;
};

export type KarContextValue = {
  month: MonthSetup;
  setMonth: (month: MonthSetup) => void;
  user: KarUser | null;
  setUser: (user: KarUser | null) => void;
  loading: boolean;
  error: string | null;
};

export const KarContext = React.createContext<KarContextValue | null>(null);

export function useKar(): KarContextValue {
  const context = React.useContext(KarContext);
  if (!context) throw new Error("useKar must be used within a KarProvider");
  return context;
}

export function KarProvider({ children }: { children: React.ReactNode }) {
  const [month, setMonth] = React.useState<MonthSetup>(currentMonthSetup);
  const [user, setUser] = React.useState<KarUser | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    // In the local prototype the context is seeded in the app shell; the
    // flag only exists so components can render a loading state while the
    // first query is in flight.
    setLoading(false);
  }, []);

  const value: KarContextValue = { month, setMonth, user, setUser, loading, error };
  return <KarContext.Provider value={value}>{children}</KarContext.Provider>;
}
