/** Turns Supabase auth errors into plain words for the sign-in screens. */
export function authErrorMessage(message?: string | null): string {
  const raw = (message ?? "").trim();
  const m = raw.toLowerCase();
  if (!raw) return "Something went wrong. Try again.";
  if (m.includes("invalid login credentials")) return "Email or password is not correct.";
  if (m.includes("email not confirmed")) return "Confirm your email first. Open the link in your inbox, then sign in.";
  if (m.includes("user not found")) return "No account exists for this email. Ask the factory administrator to create it.";
  if (m.includes("already registered") || m.includes("already exists")) return "An account already exists for this email. Sign in instead.";
  if (m.includes("too many") || m.includes("rate limit")) return "Too many attempts. Wait a minute and try again.";
  if (m.includes("should be different")) return "Choose a password that is different from the old password.";
  if (m.includes("password should be") || m.includes("password is too short") || m.includes("weak password"))
    return "Use a stronger password with at least 8 characters.";
  if (m.includes("expired") || m.includes("invalid token") || m.includes("otp"))
    return "This link has expired or was already used. Ask for a new link.";
  if (m.includes("failed to fetch") || m.includes("network") || m.includes("timeout"))
    return "Cannot reach the server. Check the internet connection and try again.";
  return raw;
}
