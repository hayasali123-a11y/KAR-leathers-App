import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppExtras } from "@/components/app-extras";

type Opts = {
  title: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
  /** when set, an input is shown and the resolved value is the typed string (or null) */
  input?: { placeholder?: string; type?: string; defaultValue?: string; inputMode?: "text" | "decimal" | "numeric" | "tel" };
};

type Req = Opts & { resolve: (v: any) => void };

let push: ((r: Req) => void) | null = null;

/** App-styled replacement for window.confirm(). */
export function appConfirm(opts: Opts | string): Promise<boolean> {
  const o = typeof opts === "string" ? { title: opts } : opts;
  if (!push) return Promise.resolve(typeof window !== "undefined" ? window.confirm(o.title) : false);
  return new Promise<boolean>((resolve) => push!({ ...o, input: undefined, resolve }));
}

/** App-styled replacement for window.prompt(). Resolves null on cancel. */
export function appPrompt(title: string, opts: Omit<Opts, "title"> = {}): Promise<string | null> {
  if (!push) return Promise.resolve(typeof window !== "undefined" ? window.prompt(title) : null);
  return new Promise<string | null>((resolve) =>
    push!({ title, confirmText: "Save", ...opts, input: opts.input ?? {}, resolve }),
  );
}

export function ConfirmHost() {
  const [req, setReq] = useState<Req | null>(null);
  const [val, setVal] = useState("");

  useEffect(() => {
    push = (r) => { setVal(r.input?.defaultValue ?? ""); setReq(r); };
    return () => { push = null; };
  }, []);

  const close = (ok: boolean) => {
    if (!req) return;
    req.resolve(req.input ? (ok ? val : null) : ok);
    setReq(null);
  };

  return (
    <>
    <AppExtras />
    <Dialog open={!!req} onOpenChange={(o) => { if (!o) close(false); }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{req?.title}</DialogTitle>
          {req?.description && <DialogDescription>{req.description}</DialogDescription>}
        </DialogHeader>
        {req?.input && (
          <Input
            autoFocus
            value={val}
            type={req.input.type ?? "text"}
            inputMode={req.input.inputMode}
            placeholder={req.input.placeholder}
            onChange={(e) => setVal(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); close(true); } }}
          />
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => close(false)}>{req?.cancelText ?? "Cancel"}</Button>
          <Button variant={req?.destructive ? "destructive" : "default"} onClick={() => close(true)}>
            {req?.confirmText ?? "Confirm"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}
