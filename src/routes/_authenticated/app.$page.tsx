import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { AppPages } from "@/pages/kar/AppPages";
import { isPageKey } from "@/lib/kar/nav";

export const Route = createFileRoute("/_authenticated/app/$page")({
  component: PageRoute,
});

function PageRoute() {
  const { page } = Route.useParams();
  const navigate = useNavigate();
  const valid = isPageKey(page);
  useEffect(() => {
    if (!valid) void navigate({ to: "/app/$page", params: { page: "dashboard" }, replace: true });
  }, [valid, navigate]);
  if (!valid) return null;
  return <AppPages page={page} />;
}
