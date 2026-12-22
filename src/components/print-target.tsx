// Print target: the hidden mount point that browser print can snapshot.
import React from "react";

export function PrintTarget({ children }: { children: React.ReactNode }) {
  return <div id="print-root" className="hidden print:block">{children}</div>;
}

export default PrintTarget;
