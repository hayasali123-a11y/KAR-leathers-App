// Layout route for signed-in users: redirects anonymous visitors to /auth.
import React from "react";
import { Outlet, createRoute } from "@tanstack/react-router";

import { useAuth } from "@/lib/auth-hooks";
import { Navigate, redirect } from "@tanstack/react-router";

export const Route = createRoute({ id: "_authenticated", component: AuthenticatedLayout });

function AuthenticatedLayout(): React.JSX.Element {
  const { user, loading } = useAuth();

  React.useEffect(() => {
    if (loading) return;
    if (!user) {
      redirect({ to: "/auth" });
    }
  }, [loading, user]);

  if (loading || !user) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;

  return <Outlet />;
}

export { Navigate };
