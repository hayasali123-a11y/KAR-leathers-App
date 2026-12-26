import * as React from "react";
import { motion, LayoutGroup } from "motion/react";
import { useEffectsFlags } from "@/lib/effects";

/**
 * Shared-element morph target. Two elements with the same `id` (e.g. a row and
 * its detail dialog) morph into one another when rich effects are ON.
 * With effects OFF this renders a plain div with no layout animation.
 */
export function SharedElement({
  id,
  children,
  className,
}: {
  id: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { rich } = useEffectsFlags();
  if (!rich) return <div className={className}>{children}</div>;
  return (
    <motion.div
      layoutId={id}
      layout="position"
      className={className}
      transition={{ type: "spring", stiffness: 400, damping: 36 }}
    >
      {children}
    </motion.div>
  );
}

export function SharedGroup({ id, children }: { id: string; children: React.ReactNode }) {
  return <LayoutGroup id={id}>{children}</LayoutGroup>;
}
