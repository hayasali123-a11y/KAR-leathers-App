import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { KarStoreProvider } from "@/lib/kar/store";

// Sign-in is skipped for now. When it is needed again, build it fresh and add the
// auth check back here and in AppShell.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  component: AppLayout,
});

function AppLayout() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  if (!ready) return null;

  return (
    <KarStoreProvider>
      <AppShell>
        <Outlet />
      </AppShell>
    </KarStoreProvider>
  );
}
