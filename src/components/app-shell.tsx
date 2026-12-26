import { Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/kar/store";
import { NAV, ALL_PAGES, isPageKey } from "@/lib/kar/nav";
import { SHORTCUTS, PAGE_SHORTCUTS, isTypingTarget, modalOpen, pageByShortcut, stepMonth } from "@/lib/kar/shortcuts";
import { HardDrive, Keyboard, Menu, Wifi, WifiOff, RefreshCw, X, Factory, FlaskConical, ScrollText, Settings2, ShieldCheck } from "lucide-react";
import { cx, Modal } from "@/components/kar/ui";

function SyncPill() {
  const { sync, refresh } = useStore();
  if (!sync.signedIn) {
    return (
      <span
        title="Data is saved in this app on this device."
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e5dfd3] bg-white/80 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 sm:px-3"
      >
        <HardDrive size={13} className="text-[#a5844a]" />
        <span className="sm:hidden">Saved</span>
        <span className="hidden sm:inline">Saved on this device</span>
      </span>
    );
  }
  const label = !sync.online
    ? `Offline · ${sync.pending} pending`
    : sync.syncing
      ? "Syncing…"
      : sync.pending > 0
        ? `${sync.pending} waiting`
        : !sync.serverOk
          ? "Not synced"
          : "Synced";
  const tone =
    !sync.online || sync.pending > 0 || !sync.serverOk
      ? "border-amber-200 bg-amber-50 text-amber-800"
      : sync.syncing
        ? "border-sky-200 bg-sky-50 text-sky-700"
        : "border-emerald-200 bg-emerald-50 text-emerald-700";
  return (
    <button
      type="button"
      onClick={() => void refresh()}
      title={sync.lastError || "Click to refresh data from the server"}
      className={cx("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors", tone)}
    >
      {sync.online ? <Wifi size={13} /> : <WifiOff size={13} />}
      {label}
      <RefreshCw size={12} className={sync.syncing ? "animate-spin" : ""} />
    </button>
  );
}

export function AppShell({ children }: { children?: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const gPressedAt = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e)) return;
      if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-9]$/.test(e.key)) {
        const page = ALL_PAGES[Number(e.key) - 1];
        if (page) {
          e.preventDefault();
          void navigate({ to: "/app/$page", params: { page } });
        }
        return;
      }
      if (e.ctrlKey || e.metaKey) return;
      if (e.key === "?") {
        e.preventDefault();
        setHelpOpen((v) => !v);
        return;
      }
      if (helpOpen) return;
      if (modalOpen()) return;
      // G then key: go to a screen (all pages).
      if (Date.now() - gPressedAt.current < 1500) {
        gPressedAt.current = 0;
        const page = pageByShortcut(e.key);
        if (page && isPageKey(page)) {
          e.preventDefault();
          void navigate({ to: "/app/$page", params: { page } });
        }
        return;
      }
      if (e.key.toLowerCase() === "g" && !e.shiftKey && !e.altKey) {
        gPressedAt.current = Date.now();
        return;
      }
      if (e.key === "[" || e.key === "]") {
        e.preventDefault();
        stepMonth(e.key === "[" ? -1 : 1);
        return;
      }
      if (e.key.toLowerCase() === "p" && !e.shiftKey) {
        e.preventDefault();
        window.print();
        return;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, helpOpen]);
  const current = location.pathname.split("/")[2] ?? "";
  const active = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.title }))).find((i) => i.key === current);
  const activeTitle = active?.short ?? "KAR Factory Suite";

  useEffect(() => {
    setOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const groupIcon = (title: string) =>
    title === "Tannery" ? <FlaskConical size={12} /> : title === "Factories Act (TN)" ? <ScrollText size={12} /> : <Settings2 size={12} />;

  return (
    <div className="app-shell flex min-h-screen bg-transparent text-slate-900">
      {/* Sidebar */}
      <aside
        className={cx(
          "app-sidebar no-print fixed inset-y-0 left-0 z-50 flex w-[272px] flex-col bg-[#0f2a20] bg-[linear-gradient(180deg,#123125_0%,#0e251c_55%,#0a1d16_100%)] text-slate-100 shadow-[8px_0_40px_-24px_rgba(8,26,20,0.7)] transition-transform duration-300 ease-out lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:shrink-0 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="relative flex items-center justify-between gap-2 border-b border-white/[0.07] px-5 pb-4 pt-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#edd08f] via-[#d5aa55] to-[#b18431] text-[#1c2a1e] shadow-[0_8px_20px_-8px_rgba(213,170,85,0.65),inset_0_1px_0_rgba(255,255,255,0.5)]">
              <Factory size={22} />
            </div>
            <div>
              <div className="font-display text-[22px] leading-none tracking-[0.01em] text-[#f7f2e6]">KAR Factory Suite</div>
              <div className="mt-1.5 whitespace-nowrap text-[10.5px] tracking-[0.05em] text-[#d9ae5c]/85">K.A.R. Leathers · Dindigul</div>
            </div>
          </div>
          <button
            type="button"
            className="absolute right-3 top-4 rounded-lg p-1.5 text-white/70 transition hover:bg-white/10 hover:text-white lg:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 [scrollbar-color:#2b5041_transparent]">
          {NAV.map((group) => (
            <div key={group.title} className="mb-5">
              <div className="mb-1.5 flex items-center gap-1.5 px-3 text-[9.5px] font-bold uppercase tracking-[0.16em] text-[#d9ae5c]/70">
                {groupIcon(group.title)} {group.title}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = current === item.key;
                  return (
                    <Link
                      key={item.key}
                      to="/app/$page"
                      params={{ page: item.key }}
                      className={cx(
                        "group relative flex items-center rounded-xl px-3 py-2 text-[13px] transition-all",
                        isActive
                          ? "bg-white/[0.11] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ring-1 ring-white/[0.06]"
                          : "text-[#d8e0d9]/75 hover:bg-white/[0.05] hover:text-white",
                      )}
                    >
                      {isActive && (
                        <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-gradient-to-b from-[#e7c378] to-[#c08f36]" />
                      )}
                      {item.label}
                      {PAGE_SHORTCUTS[item.key] && (
                        <kbd
                          title={`Press G then ${PAGE_SHORTCUTS[item.key]} to open this screen`}
                          className="ml-auto hidden shrink-0 rounded border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-[#d8e0d9]/60 lg:inline-block"
                        >
                          G {PAGE_SHORTCUTS[item.key]}
                        </kbd>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="px-4 pb-4">
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.045] px-3.5 py-3 text-[11px] leading-relaxed text-[#c9d6cd]/80">
            <div className="flex items-center gap-1.5 font-semibold text-[#e9e2d2]">
              <ShieldCheck size={14} className="text-[#d9ae5c]" /> Works offline
            </div>
            <div className="mt-1">Data is saved on this device and stays ready without internet.</div>
          </div>
        </div>
      </aside>

      {open && <div className="no-print fixed inset-0 z-40 bg-[#06130e]/55 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)} />}

      {/* Main */}
      <div className="app-main-wrap flex min-w-0 flex-1 flex-col">
        <header className="app-topbar no-print sticky top-0 z-30 border-b border-[#e8e1d4]/70 bg-[#f6f3ec]/80 backdrop-blur-xl">
          <div className="flex h-14 items-center justify-between gap-2 px-3 md:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                className="rounded-xl border border-[#e5dfd3] bg-white/90 p-2 text-slate-700 shadow-sm transition hover:bg-white lg:hidden"
                onClick={() => setOpen(true)}
                aria-label="Open menu"
              >
                <Menu size={18} />
              </button>
              <div className="min-w-0">
                <div className="truncate font-display text-[19px] leading-none text-[#14231d] sm:text-[21px] lg:hidden">KAR Factory Suite</div>
                <div className="hidden min-w-0 items-baseline gap-2 lg:flex">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#a5844a]">
                    {active?.group ?? "KAR Factory Suite"}
                  </span>
                  <span className="text-slate-300">/</span>
                  <span className="truncate text-[13px] font-semibold text-slate-700">{activeTitle}</span>
                </div>
                {active && (
                  <div className="truncate text-[10.5px] text-slate-500 lg:hidden">
                    {active.group} · {activeTitle}
                  </div>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                title="Keyboard shortcuts (?)"
                aria-label="Keyboard shortcuts"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#e5dfd3] bg-white/80 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:bg-white"
              >
                <Keyboard size={14} className="text-[#a5844a]" />
                <span className="hidden sm:inline">Shortcuts</span>
              </button>
              <SyncPill />
            </div>
          </div>
        </header>
        <main className="app-main flex-1 px-4 py-5 md:px-6 md:py-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-[1440px]">{children ?? <Outlet />}</div>
        </main>
      </div>

      <Modal open={helpOpen} title="Keyboard shortcuts" onClose={() => setHelpOpen(false)} wide>
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">Go to screen — press G, then the key</div>
            <div className="grid grid-cols-2 gap-1.5 text-xs text-slate-700">
              {NAV.flatMap((g) => g.items).map((item) => (
                <div key={item.key} className="flex items-center justify-between gap-2 rounded-lg border border-[#f0ece3] bg-[#fbfaf7] px-2.5 py-1.5">
                  <span className="truncate">{item.short}</span>
                  <kbd className="shrink-0 rounded-md border border-[#e0d9cc] bg-white px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-slate-800">G {PAGE_SHORTCUTS[item.key]}</kbd>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">Every screen</div>
            <div className="space-y-1.5 text-sm text-slate-700">
              {SHORTCUTS.map((s) => (
                <div key={s.keys} className="flex items-start justify-between gap-4 rounded-lg border border-[#f0ece3] bg-[#fbfaf7] px-3 py-2">
                  <kbd className="shrink-0 rounded-md border border-[#e0d9cc] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">{s.keys}</kbd>
                  <span className="text-right text-xs text-slate-600">{s.action}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-3 text-[11px] text-slate-500">Shortcuts do not fire while you type in a field. Press Esc to close this list.</p>
      </Modal>
    </div>
  );
}
