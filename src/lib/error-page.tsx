// ErrorPage: the fallback shown when a route fails.
import React from "react";

import { Button } from "@/components/ui/button";

export function ErrorPage({ message }: { message?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-lg font-semibold">Something went wrong</h1>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
      <Button onClick={() => window.location.reload()}>Reload</Button>
    </div>
  );
}

export default ErrorPage;
