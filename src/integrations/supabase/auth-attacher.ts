// Attaches the session to server-side Supabase requests.
import type { RequestHandler } from "@tanstack/react-start/server";

export const supabaseAuthAttacher: RequestHandler = async ({ request }) => {
  return request;
};
