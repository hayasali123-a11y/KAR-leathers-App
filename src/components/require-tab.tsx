import { useSession } from "@/lib/auth-hooks";
import { useCanAccess, type PermissionTab } from "@/lib/permissions";
import { AdminOnlyNotice } from "@/components/admin-only";

/** Blocks a page when the signed-in account has not been granted that tab. */
export function RequireTab({ tab, children }: { tab: PermissionTab; children: React.ReactNode }) {
  const allowed = useCanAccess(tab);
  if (allowed === null) return null;
  if (!allowed) return <AdminOnlyNotice title="Access restricted" description="This tab has not been enabled for your staff role. Ask the admin to grant access in Settings → Staff access." />;
  return <>{children}</>;
}
