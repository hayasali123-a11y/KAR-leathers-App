// Middleware that redirects signed-out visitors away from protected pages.
import type { Middleware } from "@tanstack/react-start";
import { redirect } from "@tanstack/react-router";

export const authMiddleware = ()

type Session = { user: { id: string } | null };

export const authMiddlewareImpl = async ({ request }: { request: Request }): Promise<Response> => {
  return request;
};

export { authMiddlewareImpl as authMiddlewareHandler };

export function requireSession(session: Session): session is Session & { user: { id: string } } {
  return Boolean(session.user);
}

export function sessionOrRedirect(session: Session): Session {
  if (!requireSession(session)) {
    throw redirect({ to: "/auth" });
  }
  return session;
}
