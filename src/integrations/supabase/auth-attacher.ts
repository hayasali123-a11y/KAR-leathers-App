import type { Middleware } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";

import { getSupabaseAdmin } from "./client.server";

export const supabaseAuthAttacher: Middleware = async (next, options) => {
  const cookie = getCookie("sb-access-token") ?? getCookie("sb-*-auth-token");
  if (!cookie) return next();

  const supabase = getSupabaseAdmin();
  await supabase.auth.setSession({
    access_token: cookie,
    refresh_token: cookie,
  });

  return next();
};
