// The authenticated page route: ?page= selects which suite or shop page to show.
import React from "react";
import { createFileRoute } from "@tanstack/react-router";

import { AppPages } from "@/pages/kar/AppPages";

export const Route = createFileRoute("/_authenticated/app.$page")({
  component: PageComponent,
});

function PageComponent(): React.JSX.Element {
  return <AppPages />;
}
