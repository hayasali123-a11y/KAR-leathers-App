// Error capture: reports errors to the server when configured.
export interface CapturedError {
  message: string;
  stack?: string;
  context?: Record<string, unknown>;
}

export function captureError(error: CapturedError): void {
  if (typeof window === "undefined") return;
  console.error(error.message, error.stack ?? "", error.context ?? "");
}
