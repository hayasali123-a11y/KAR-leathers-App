// App shell: the root layout wraps every route and hosts the providers.
import React from "react";
import { Outlet, createRootRoute } from "@tanstack/react-router";

import { AppShell } from "@/components/app-shell";
import { Toaster } from "@/components/ui/sonner";

export const Route = createRootRoute({
  component: RootComponent,
});

function RootComponent() {
  return (
    <>
      <AppShell>
        <Outlet />
      </AppShell>
      <Toaster />
    </>
  );
}
