// BrandLogo: the wordmark and mark used in the header.
import React from "react";

export function BrandLogo({ className }: { className?: string }) {
  return (
    <div className={className}>
      <p className="text-sm font-semibold tracking-tight">K.A.R. Leathers</p>
      <p className="text-xs text-muted-foreground">Dindigul</p>
    </div>
  );
}

export default BrandLogo;
