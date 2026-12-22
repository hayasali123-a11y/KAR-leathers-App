// ConfirmProvider: a small promise-based confirm dialog.
import React from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

let openFn: ((options: { title: string; description: string; confirmLabel?: string }) => Promise<boolean>) | null = null;

export function confirm(options: { title: string; description: string; confirmLabel?: string }): Promise<boolean> {
  return openFn ? openFn(options) : Promise.resolve(false);
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<{ title: string; description: string; confirmLabel?: string; resolve: (value: boolean) => void } | null>(null);

  React.useEffect(() => {
    openFn = (options) => new Promise<boolean>((resolve) => setState({ ...options, resolve }));
    return () => {
      openFn = null;
    };
  }, []);

  return (
    <>
      {children}
      <AlertDialog open={state !== null} onOpenChange={(open) => !open && state?.resolve(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{state?.title}</AlertDialogTitle>
            <AlertDialogDescription>{state?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => state?.resolve(true)}>{state?.confirmLabel ?? "Confirm"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export default ConfirmProvider;
