// Friendly messages for auth errors.
export function authErrorMessage(message: string): string {
  const text = message.toLowerCase();
  if (text.includes("invalid login credentials")) return "Wrong email or password.";
  if (text.includes("email not confirmed")) return "Please confirm your email first.";
  if (text.includes("user already registered")) return "That email already has an account.";
  if (text.includes("missing from the request")) return "Please fill in every field.";
  return "Something went wrong. Please try again.";
}
