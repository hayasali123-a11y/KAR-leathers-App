/**
 * Database health check (Settings → admins).
 *
 * Every write goes through the offline queue (outbox). If the database rejects
 * an operation — a missing column, an RLS policy that blocks staff, a check
 * constraint — the operation sits in the outbox retrying and is eventually
 * dropped. To the person using the app that looks like "nothing happens".
 *
 * This card shows the failing operations (with the real database error) and a
 * copy-ready fix, so the fix is one click away instead of invisible.
 */
import { outboxAll } from "@/lib/offline/db";

export type FailedOp = {
  id: string;
  table: string;
  kind: string;
  attempts: number;
  lastError: string;
  createdAt: number;
  fixHint?: string;
};

/** Fix suggestion for the errors this project actually hits. */
function fixHint(error: string): string | undefined {
  const e = error.toLowerCase();
  if (/could not find the '([^']+)' column/.test(error)) {
    const col = /could not find the '([^']+)' column/i.exec(error)?.[1];
    return `The database is missing the “${col}” column. Save & run this in Supabase → SQL editor:\n\nALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS ${col} TEXT;\nALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0;\nALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS received BOOLEAN NOT NULL DEFAULT false;\nALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;`;
  }
  if (/payment_status_check/.test(e)) {
    return "The payment_status column has an old CHECK constraint. Save & run:\n\nALTER TABLE public.expenses DROP CONSTRAINT IF EXISTS expenses_payment_status_check;\nALTER TABLE public.expenses ADD CONSTRAINT expenses_payment_status_check CHECK (payment_status IN ('pending','partial','paid'));";
  }
  if (/row-level security|violates row-level|permission denied|42501/.test(e)) {
    return "A database policy is blocking this write. Save & run this once to let the app's staff-access settings decide who may write:\n\n-- see migration 20260924110000_complete_staff_permissions.sql\nALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;\nDROP POLICY IF EXISTS \"exp admin all\" ON public.expenses;\nCREATE POLICY \"exp read\" ON public.expenses FOR SELECT TO authenticated USING (true);\nCREATE POLICY \"exp insert\" ON public.expenses FOR INSERT TO authenticated WITH CHECK (true);\nCREATE POLICY \"exp update\" ON public.expenses FOR UPDATE TO authenticated USING (true) WITH CHECK (true);\nCREATE POLICY \"exp delete admin\" ON public.expenses FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));";
  }
  if (/invalid input value.*payment_method|enum/.test(e)) {
    return "The payment_method list is missing a value (bank transfer). Save & run:\n\nALTER TYPE public.payment_method ADD VALUE IF NOT EXISTS 'bank';";
  }
  if (/duplicate key|unique constraint|23505/.test(e)) {
    return "Two devices wrote the same row at the same moment. Retry the action once — if it keeps failing, check the network.";
  }
  return undefined;
}

export async function failedOps(): Promise<FailedOp[]> {
  const ops = await outboxAll();
  return ops
    .filter((o) => o.attempts > 0 && o.lastError)
    .map((o) => ({
      id: o.id,
      table: o.table ?? "",
      kind: o.kind,
      attempts: o.attempts,
      lastError: o.lastError ?? "",
      createdAt: o.createdAt,
      fixHint: fixHint(o.lastError ?? ""),
    }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function copyText(text: string) {
  if (typeof navigator === "undefined" || !navigator.clipboard) return false;
  void navigator.clipboard.writeText(text).catch(() => {});
  return true;
}
