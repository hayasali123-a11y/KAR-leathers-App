import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/app/$page", params: { page: "dashboard" } });
  },
  component: () => null,
});
