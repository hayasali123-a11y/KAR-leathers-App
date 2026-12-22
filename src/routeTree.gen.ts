// Generated route tree. Do not edit by hand: the build regenerates this file
// from src/routes/.
export interface FileRoutes {
  "/": typeof IndexRoute;
  "$page": typeof AppPageRoute;
  auth: typeof AuthRoute;
  "reset-password": typeof ResetPasswordRoute;
  _authenticated: typeof AuthenticatedRoute;
}

import { IndexRoute } from "./routes/index";
import { AuthRoute } from "./routes/auth";
import { ResetPasswordRoute } from "./routes/reset-password";
import { AuthenticatedRoute } from "./routes/_authenticated/route";
import { AppPageRoute } from "./routes/_authenticated/app.$page";

export const routeTree = {
  __root__: RootRoute,
  routes: [IndexRoute, AuthRoute, ResetPasswordRoute, AuthenticatedRoute, AppPageRoute],
};

import { RootRoute } from "./routes/__root";
