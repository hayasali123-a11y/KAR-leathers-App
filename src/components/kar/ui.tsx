import { useEffect, useState, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes, type ButtonHTMLAttributes } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Printer, X } from "lucide-react";
import { addMonths } from "@/lib/kar/dates";
import { MONTH_STEP_EVENT } from "@/lib/kar/shortcuts";

export function cx(...xs: (string | false | null | undefined)[]) {
  return xs.filter(Boolean).join(" ");
}

export const cls = {
  y: "w-full rounded-xl border border-[#e3ce93] bg-[#fff8dc] px-3 py-2 text-base sm:text-[13.5px] text-slate-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] outline-none transition-all placeholder:text-slate-400 focus:border-[#c99a45] focus:bg-[#fff9e2] focus:ring-4 focus:ring-[#c99a45]/15 disabled:cursor-not-allowed disabled:opacity-60",
  calc: "inline-block w-full min-h-[40px] rounded-xl border border-[#e5e0d6] bg-[#f2efe8] px-3 py-2 text-[13.5px] text-slate-700 tabular-nums",
  cellY: "w-full rounded-lg border border-[#e3ce93] bg-[#fff8dc] px-2 py-1 text-base sm:text-[12.5px] text-slate-900 outline-none transition-all focus:border-[#c99a45] focus:bg-[#fff9e2] focus:ring-2 focus:ring-[#c99a45]/20",
  cellCalc: "w-full rounded-lg border border-[#e6e1d7] bg-[#f2efe8] px-2 py-1 text-[12.5px] text-slate-700 tabular-nums",
  btn: "inline-flex items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold transition-all duration-150 active:scale-[0.985] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b4332]/35 focus-visible:ring-offset-2",
};

export function Btn({
  variant = "primary",
  size = "md",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "outline" | "ghost" | "danger" | "amber"; size?: "sm" | "md" }) {
  const variants: Record<string, string> = {
    primary:
      "bg-gradient-to-b from-[#215940] to-[#173f2f] text-white shadow-[0_1px_2px_rgba(15,40,30,0.28),inset_0_1px_0_rgba(255,255,255,0.14)] hover:from-[#246246] hover:to-[#1a4734]",
    amber:
      "bg-gradient-to-b from-[#e4b960] to-[#c8973c] text-[#241b08] shadow-[0_1px_2px_rgba(120,85,20,0.25),inset_0_1px_0_rgba(255,255,255,0.3)] hover:from-[#e9c26f] hover:to-[#d2a246]",
    outline:
      "border border-[#e0d9cc] bg-white text-slate-700 shadow-[0_1px_2px_rgba(20,35,29,0.05)] hover:border-[#d1c8b8] hover:bg-[#faf8f3]",
    ghost: "text-slate-600 hover:bg-[#ece7dc] hover:text-slate-900",
    danger:
      "bg-gradient-to-b from-[#c23229] to-[#a8211a] text-white shadow-[0_1px_2px_rgba(120,20,15,0.25)] hover:from-[#cf3a31] hover:to-[#b3261e]",
  };
  return (
    <button
      type="button"
      {...rest}
      className={cx(cls.btn, variants[variant], size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2", className)}
    />
  );
}

export function YInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cx(cls.y, className)} />;
}

/** Yellow date input (ISO value, yyyy-mm-dd). */
export const YDate = YInput;

export function YText({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cx(cls.y, "min-h-[72px]", className)} />;
}

export function YSelect({
  className,
  options,
  placeholder,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[]; placeholder?: string }) {
  return (
    <select {...rest} className={cx(cls.y, "pr-8", className)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Calc({ children, className, title }: { children?: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cx(cls.calc, className)}>
      {children}
    </span>
  );
}

export function Field({ label, hint, children, className }: { label?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      {label && <span className="mb-1.5 block text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-500">{label}</span>}
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

export function MonthPicker({ value, onChange }: { value: string; onChange: (m: string) => void }) {
  return (
    <div className="inline-flex items-center gap-2 rounded-xl border border-[#e5dfd3] bg-white/90 py-1 pl-3 pr-1.5 shadow-[0_1px_2px_rgba(20,35,29,0.04)]">
      <CalendarDays size={14} className="text-[#a5844a]" />
      <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-500">Month</span>
      <button
        type="button"
        onClick={() => value && onChange(addMonths(value, -1))}
        title="Previous month ( [ )"
        aria-label="Previous month"
        className="rounded-md p-1 text-slate-500 hover:bg-[#f1ede5] hover:text-slate-900"
      >
        <ChevronLeft size={15} />
      </button>
      <input
        type="month"
        value={value}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className="w-[150px] rounded-lg border border-[#e3ce93] bg-[#fff8dc] px-2 py-1 text-base sm:text-[13px] text-slate-900 outline-none focus:border-[#c99a45] focus:ring-2 focus:ring-[#c99a45]/20"
      />
      <button
        type="button"
        onClick={() => value && onChange(addMonths(value, 1))}
        title="Next month ( ] )"
        aria-label="Next month"
        className="rounded-md p-1 text-slate-500 hover:bg-[#f1ede5] hover:text-slate-900"
      >
        <ChevronRight size={15} />
      </button>
    </div>
  );
}

/** Selected month, kept across screens in localStorage. */
export function useMonth(initial?: string) {
  const [month, setMonth] = useState<string>(() => {
    try {
      return localStorage.getItem("kar.month") || initial || new Date().toISOString().slice(0, 7);
    } catch {
      return initial || new Date().toISOString().slice(0, 7);
    }
  });
  useEffect(() => {
    try {
      if (month) localStorage.setItem("kar.month", month);
    } catch {
      /* ignore */
    }
  }, [month]);
  useEffect(() => {
    const onStep = (e: Event) => {
      const delta = Number((e as CustomEvent).detail) || 0;
      if (delta) setMonth((m) => addMonths(m, delta));
    };
    window.addEventListener(MONTH_STEP_EVENT, onStep);
    return () => window.removeEventListener(MONTH_STEP_EVENT, onStep);
  }, []);
  return [month, setMonth] as const;
}

export function PageHead({
  title,
  sub,
  month,
  onMonth,
  children,
}: {
  title: string;
  sub?: string;
  month?: string;
  onMonth?: (m: string) => void;
  children?: ReactNode;
}) {
  return (
    <div className="no-print mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 md:mb-6">
      <div className="min-w-0">
        <h1 className="font-display text-[30px] leading-[1.05] text-[#14231d] md:text-[36px]">{title}</h1>
        {sub && <p className="mt-1.5 max-w-3xl text-[12px] leading-relaxed text-slate-500 md:text-[13px]">{sub}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {month && onMonth && <MonthPicker value={month} onChange={onMonth} />}
        {children}
      </div>
    </div>
  );
}

export function Card({
  title,
  sub,
  right,
  children,
  className,
  noPrint,
}: {
  title?: string;
  sub?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  noPrint?: boolean;
}) {
  return (
    <section
      className={cx(
        "overflow-hidden rounded-2xl border border-[#e8e2d6] bg-white shadow-[0_1px_2px_rgba(20,35,29,0.04),0_18px_44px_-36px_rgba(20,35,29,0.35)]",
        noPrint && "no-print",
        className,
      )}
    >
      {(title || right) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0ece3] bg-gradient-to-r from-[#fbfaf7] to-white px-4 py-3 md:px-5">
          <div className="min-w-0">
            {title && <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-slate-800">{title}</h2>}
            {sub && <p className="mt-0.5 text-[11.5px] leading-snug text-slate-500">{sub}</p>}
          </div>
          {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
        </header>
      )}
      <div className="p-4 md:p-5">{children}</div>
    </section>
  );
}

export function Tabs({ tabs, value, onChange }: { tabs: { key: string; label: string }[]; value: string; onChange: (k: string) => void }) {
  return (
    <div className="no-print no-scrollbar mb-4 flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-[#e8e2d6] bg-[#f1ede5] p-1">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          onClick={() => onChange(t.key)}
          className={cx(
            "shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
            value === t.key ? "bg-white text-[#173f2f] shadow-[0_1px_3px_rgba(20,35,29,0.12)]" : "text-slate-600 hover:text-slate-900",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Badge({ tone = "slate", children }: { tone?: "slate" | "green" | "red" | "amber" | "blue"; children: ReactNode }) {
  const tones: Record<string, string> = {
    slate: "bg-slate-100 text-slate-600 border-slate-200",
    green: "bg-emerald-50 text-emerald-800 border-emerald-200",
    red: "bg-rose-50 text-rose-700 border-rose-200",
    amber: "bg-amber-50 text-amber-800 border-amber-200",
    blue: "bg-sky-50 text-sky-700 border-sky-200",
  };
  return (
    <span className={cx("inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10.5px] font-semibold tracking-wide", tones[tone])}>
      {children}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-[#ddd6c8] bg-[#fbfaf7] px-4 py-10 text-center text-xs text-slate-500">{children}</div>;
}

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      data-kar-modal="open"
      className="no-print fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-[#0b1f18]/50 p-2 backdrop-blur-sm md:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={cx("my-4 w-full overflow-hidden rounded-2xl border border-white/50 bg-white shadow-2xl", wide ? "max-w-5xl" : "max-w-xl")}>
        <header className="flex items-center justify-between border-b border-[#f0ece3] bg-gradient-to-r from-[#fbfaf7] to-white px-4 py-3.5 md:px-5">
          <h3 className="text-[15px] font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-[#f1ede5] hover:text-slate-800"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </header>
        <div className="p-4 md:p-5">{children}</div>
        {footer && (
          <footer className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-[#f0ece3] bg-[#fbfaf7] px-4 py-3.5 md:px-5">{footer}</footer>
        )}
      </div>
    </div>
  );
}

export function PrintButton({ label = "Print A4" }: { label?: string }) {
  return (
    <Btn variant="outline" onClick={() => window.print()}>
      <Printer size={15} /> {label}
    </Btn>
  );
}

/** Soft-lined register table for screen; print CSS adds full borders on paper. */
export function RegTable({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("overflow-x-auto rounded-xl border border-[#e8e2d6] bg-white", className)}>
      <table className="w-full border-collapse text-[12px] [&_tbody_tr:last-child_td]:border-b-0 [&_tbody_tr:hover]:bg-[#fcfbf7] [&_td]:border-b [&_td]:border-[#f1ede5] [&_td]:px-2.5 [&_td]:py-2 [&_td]:align-middle [&_td]:text-slate-700 [&_th]:whitespace-nowrap [&_th]:border-b [&_th]:border-[#e8e2d6] [&_th]:bg-[#faf8f4] [&_th]:px-2.5 [&_th]:py-2 [&_th]:text-left [&_th]:text-[10.5px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-[0.06em] [&_th]:text-slate-500">
        {children}
      </table>
    </div>
  );
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: "red" | "amber" | "green" }) {
  const toneCls =
    tone === "red"
      ? "border-rose-200/80 bg-gradient-to-br from-rose-50 to-white"
      : tone === "amber"
        ? "border-amber-200/80 bg-gradient-to-br from-amber-50 to-white"
        : tone === "green"
          ? "border-emerald-200/80 bg-gradient-to-br from-emerald-50 to-white"
          : "border-[#e8e2d6] bg-gradient-to-br from-white to-[#fbf9f5]";
  return (
    <div className={cx("rounded-2xl border p-4 shadow-[0_1px_2px_rgba(20,35,29,0.04)]", toneCls)}>
      <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-500">{label}</div>
      <div className="mt-2 text-[24px] leading-none font-semibold tracking-[-0.025em] text-[#14231d] tabular-nums md:text-[26px]">{value}</div>
    </div>
  );
}
