import { Link } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shown when an account opens a page it has no permission for. */
export function AdminOnlyNotice({ title, description }: { title?: string; description?: string }) {
  return (
    <div className="p-6 max-w-md mx-auto text-center space-y-3 mt-16">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-muted text-muted-foreground">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <h1 className="text-lg font-display font-semibold">{title ?? "Admins only"}</h1>
      <p className="text-sm text-muted-foreground">{description ?? "This page is only available to the shop admin. Staff accounts work from the Tokens tab."}</p>
      <Button asChild><Link to="/">Go to home</Link></Button>
    </div>
  );
}
