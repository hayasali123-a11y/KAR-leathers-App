// Error reporting to Lovable's endpoint, when a key is configured.
export interface LovableReport {
  message: string;
  context?: string;
}

export function reportError(report: LovableReport): void {
  const key = import.meta.env.VITE_LOVABLE_ERROR_REPORTING_KEY as string | undefined;
  if (!key) return;
  if (typeof window === "undefined") return;

  fetch("https://api.lovable.dev/v1/error-reporting", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify(report),
  }).catch(() => undefined);
}
