// App shell: the app chrome around every page.
import React from "react";
import { Link, useRouterState } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useAuth } from "@/lib/auth-hooks";
import { NAV_ITEMS, visibleNav } from "@/lib/kar/nav";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { user, signOut } = useAuth();
  const items = visibleNav(user?.role ?? "admin");
  const [open, setOpen] = React.useState(false);

  const isActive = (id: string) => pathname.includes(id);

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-60 shrink-0 flex-col border-r p-3 md:flex">
        <p className="mb-3 px-2 text-sm font-semibold">KAR Factory Suite</p>
        <nav className="space-y-1">
          {items.map((item) => (
            <Link
              key={item.id}
              to={"/app/" + item.id}
              className={"flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent" + (isActive(item.id) ? " bg-accent" : "")}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b px-4 py-2">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" className="md:hidden">Menu</Button>
            </SheetTrigger>
            <SheetContent side="left">
              <nav className="space-y-1">
                {items.map((item) => (
                  <Link key={item.id} to={"/app/" + item.id} className="block rounded-md px-2 py-1.5 text-sm hover:bg-accent" onClick={() => setOpen(false)}>
                    {item.label}
                  </Link>
                ))}
              </nav>
            </SheetContent>
          </Sheet>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">{user?.name ?? "Signed in"}</span>
            <Button variant="ghost" onClick={() => signOut()}>Sign out</Button>
          </div>
        </header>
        <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}

export default AppShell;
