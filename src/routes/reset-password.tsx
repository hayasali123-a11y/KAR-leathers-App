import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { authErrorMessage } from "@/lib/auth-messages";
import { Factory, Eye, EyeOff, Loader2 } from "lucide-react";

export const Route = createFileRoute("/reset-password")({
  component: ResetPasswordPage,
  head: () => ({
    meta: [
      { title: "Set new password — KAR Factory Suite" },
      { name: "description", content: "Set a new password for KAR Factory Suite." },
    ],
  }),
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<"checking" | "ready" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    // The reset link carries a recovery token. Supabase reads it and opens a short session.
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const urlError =
      new URLSearchParams(window.location.search).get("error_description") || hash.get("error_description");
    if (urlError) {
      setError(authErrorMessage(urlError));
      setStatus("invalid");
      return;
    }

    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (!alive) return;
      if (s && (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
        setStatus("ready");
      }
    });

    void supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setStatus((prev) => (data.session ? "ready" : prev === "checking" ? "invalid" : prev));
    });

    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (password.length < 8) return setError("Use at least 8 characters for the new password.");
    if (password !== confirm) return setError("The two passwords do not match.");
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) return setError(authErrorMessage(err.message));
      toast.success("Password updated. You are signed in.");
      navigate({ to: "/app/$page", params: { page: "dashboard" }, replace: true });
    } catch (e: any) {
      setError(authErrorMessage(e?.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0e2a20] via-[#173e2f] to-[#0b2119] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="text-center mb-7 flex flex-col items-center text-white">
          <div className="h-16 w-16 rounded-2xl bg-amber-400 text-[#0d2b22] flex items-center justify-center shadow-lg">
            <Factory size={34} />
          </div>
          <h1 className="mt-4 text-4xl leading-none tracking-[0.01em]">KAR Factory Suite</h1>
          <p className="text-sm text-emerald-100/80 mt-1">K.A.R. Leathers (P) Ltd., Dindigul</p>
        </div>

        <Card className="p-6">
          {status === "checking" ? (
            <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 size={16} className="animate-spin" /> Checking the reset link…
            </div>
          ) : status === "invalid" ? (
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold">Reset link not valid</h2>
                <p className="text-sm text-muted-foreground">
                  {error ?? "This link has expired or was already used. Ask for a new reset link from the sign-in page."}
                </p>
              </div>
              <Button asChild className="w-full">
                <Link to="/auth">Go to sign in</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4" noValidate>
              <div className="space-y-1">
                <h2 className="text-lg font-semibold">Set a new password</h2>
                <p className="text-xs text-muted-foreground">Use at least 8 characters. You will stay signed in on this device.</p>
              </div>
              <div>
                <Label htmlFor="new-password">New password</Label>
                <div className="relative">
                  <Input
                    id="new-password"
                    type={showPw ? "text" : "password"}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError(null);
                    }}
                    required
                    autoComplete="new-password"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground hover:text-foreground"
                    aria-label={showPw ? "Hide password" : "Show password"}
                    title={showPw ? "Hide password" : "Show password"}
                  >
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <div>
                <Label htmlFor="confirm-password">Confirm new password</Label>
                <Input
                  id="confirm-password"
                  type={showPw ? "text" : "password"}
                  value={confirm}
                  onChange={(e) => {
                    setConfirm(e.target.value);
                    setError(null);
                  }}
                  required
                  autoComplete="new-password"
                />
              </div>
              {error && (
                <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {error}
                </p>
              )}
              <Button type="submit" disabled={busy} className="w-full">
                {busy && <Loader2 size={15} className="mr-1 animate-spin" />}
                {busy ? "Saving…" : "Save password"}
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                <Link to="/auth" className="font-medium text-[#0f5132] hover:underline">
                  Back to sign in
                </Link>
              </p>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
