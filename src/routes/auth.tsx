import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { useSession } from "@/lib/auth-hooks";
import { authErrorMessage } from "@/lib/auth-messages";
import { lastUser, rememberUser } from "@/lib/offline-auth";
import { Factory, Eye, EyeOff, Loader2, ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/auth")({
  component: AuthPage,
  head: () => ({
    meta: [
      { title: "Sign in — KAR Factory Suite" },
      { name: "description", content: "Sign in to KAR Factory Suite for K.A.R. Leathers (P) Ltd., Dindigul." },
    ],
  }),
});

type Mode = "signin" | "reset";

const emailOk = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

function AuthPage() {
  const navigate = useNavigate();
  const { session } = useSession();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState(() => lastUser()?.email ?? "");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (session?.user) navigate({ to: "/app/$page", params: { page: "dashboard" }, replace: true });
  }, [session, navigate]);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setNotice(null);
    setPassword("");
  };

  const onSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setNotice(null);
    const mail = email.trim().toLowerCase();
    if (!emailOk(mail)) return setError("Enter a valid email address.");
    if (!password) return setError("Enter your password.");
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return setError("No internet connection. Connect to the internet to sign in.");
    }
    setBusy(true);
    try {
      const { data, error: err } = await supabase.auth.signInWithPassword({ email: mail, password });
      if (err) return setError(authErrorMessage(err.message));
      if (data.user) rememberUser(data.user);
      setPassword("");
      toast.success("Signed in");
      navigate({ to: "/app/$page", params: { page: "dashboard" }, replace: true });
    } catch (e: any) {
      setError(authErrorMessage(e?.message));
    } finally {
      setBusy(false);
    }
  };

  const onSendReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setNotice(null);
    const mail = email.trim().toLowerCase();
    if (!emailOk(mail)) return setError("Enter a valid email address.");
    setBusy(true);
    try {
      const redirectTo = `${window.location.origin}/reset-password`;
      const { error: err } = await supabase.auth.resetPasswordForEmail(mail, { redirectTo });
      if (err) return setError(authErrorMessage(err.message));
      setNotice("If an account exists for this email, a reset link is on its way. Open the link on this device to set a new password.");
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
          <p className="text-xs text-emerald-100/60 mt-1">Tannery Process &amp; Chemical Ledger · TN Factories Forms &amp; Payroll</p>
        </div>

        <Card className="p-6">
          {mode === "signin" ? (
            <form onSubmit={onSignIn} className="space-y-4" noValidate>
              <div className="space-y-1">
                <h2 className="text-lg font-semibold">Sign in</h2>
                <p className="text-xs text-muted-foreground">Use the email and password set up for the factory.</p>
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError(null);
                  }}
                  required
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="name@example.com"
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  <button
                    type="button"
                    onClick={() => switchMode("reset")}
                    className="text-xs font-medium text-[#1b4332] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPw ? "text" : "password"}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError(null);
                    }}
                    required
                    autoComplete="current-password"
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
              {error && (
                <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {error}
                </p>
              )}
              <Button type="submit" disabled={busy} className="w-full">
                {busy && <Loader2 size={15} className="mr-1 animate-spin" />}
                {busy ? "Signing in…" : "Sign in"}
              </Button>
              <p className="text-xs text-muted-foreground text-center">
                New accounts are created by the factory administrator. After one sign-in on this device, the app also opens
                offline and syncs when the internet returns.
              </p>
            </form>
          ) : (
            <form onSubmit={onSendReset} className="space-y-4" noValidate>
              <div className="space-y-1">
                <h2 className="text-lg font-semibold">Reset password</h2>
                <p className="text-xs text-muted-foreground">Enter your email. We will send a link to set a new password.</p>
              </div>
              <div>
                <Label htmlFor="reset-email">Email</Label>
                <Input
                  id="reset-email"
                  type="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError(null);
                  }}
                  required
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="name@example.com"
                />
              </div>
              {error && (
                <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {error}
                </p>
              )}
              {notice && (
                <p role="status" className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                  {notice}
                </p>
              )}
              <Button type="submit" disabled={busy} className="w-full">
                {busy && <Loader2 size={15} className="mr-1 animate-spin" />}
                {busy ? "Sending…" : "Send reset link"}
              </Button>
              <button
                type="button"
                onClick={() => switchMode("signin")}
                className="mx-auto flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft size={13} /> Back to sign in
              </button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
