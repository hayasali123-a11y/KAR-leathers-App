// AppPages: the router shell for the factory suite with a sidebar, active
// link and a mobile page picker.
import React from "react";
import { Link, useRouterState } from "@tanstack/react-router";

import { NAV_ITEMS, visibleNav } from "@/lib/kar/nav";

const ICONS: Record<string, string> = {
  "layout-dashboard": "\u25a6",
  factory: "\u2699",
  "flask-conical": "\u2697",
  receipt: "\u20b9",
  "file-text": "\u25a4",
  clock: "\u25f7",
  banknote: "\u20b9",
  settings: "\u2699",
};

export function AppPages(): React.JSX.Element {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [role] = React.useState("admin");
  const items = visibleNav(role);

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-56 shrink-0 flex-col border-r p-3 md:flex">
        <p className="mb-3 px-2 text-sm font-semibold">KAR Factory Suite</p>
        <nav className="space-y-1">
          {items.map((item) => (
            <Link
              key={item.id}
              to={item.id === "dashboard" ? "/app/kar/dashboard" : "/app/kar/" + item.id}
              className={"flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent" + (pathname.includes(item.id) ? " bg-accent" : "")}
            >
              <span aria-hidden="true">{ICONS[item.icon] ?? "\u2022"}</span>
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>

      <main className="min-w-0 flex-1 p-4 sm:p-6">
        <div className="md:hidden">
          <select
            aria-label="Page"
            className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            defaultValue="dashboard"
            onChange={(event) => {
              const id = event.target.value;
              window.location.assign(id === "dashboard" ? "/app/kar/dashboard" : "/app/kar/" + id);
            }}
          >
            {items.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </div>
        <div className="pt-4" />
      </main>
    </div>
  );
}

export default AppPages;
