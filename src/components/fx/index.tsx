import * as React from "react";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { richOn, useEffectsFlags } from "@/lib/effects";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------- Stagger ---- */

/**
 * Staggered reveal container. With rich effects OFF children simply fade in
 * with a single plain transition.
 */
export function Stagger({
  children,
  className,
  delay = 0,
  step = 0.045,
  as: _as,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  step?: number;
  as?: never;
}) {
  const { rich } = useEffectsFlags();
  if (!rich) {
    return <div className={cn("animate-fade-in", className)}>{children}</div>;
  }
  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="show"
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: step, delayChildren: delay } },
      }}
    >
      {React.Children.map(children, (child, i) =>
        child == null ? child : <StaggerItem key={i}>{child}</StaggerItem>,
      )}
    </motion.div>
  );
}

export function StaggerItem({ children, className }: { children: React.ReactNode; className?: string }) {
  const { rich } = useEffectsFlags();
  if (!rich) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      variants={{
        hidden: { opacity: 0, y: 14, scale: 0.985 },
        show: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 420, damping: 34, mass: 0.7 } },
      }}
    >
      {children}
    </motion.div>
  );
}

/* ------------------------------------------------------------- TiltCard ---- */

/** Pointer-only 3D tilt. Touch devices and rich-off get a plain wrapper. */
export function TiltCard({
  children,
  className,
  max = 7,
}: {
  children: React.ReactNode;
  className?: string;
  max?: number;
}) {
  const { rich } = useEffectsFlags();
  const [fine, setFine] = React.useState(false);
  React.useEffect(() => {
    setFine(window.matchMedia?.("(pointer: fine)").matches ?? false);
  }, []);

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [max, -max]), { stiffness: 260, damping: 22 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-max, max]), { stiffness: 260, damping: 22 });

  if (!rich || !fine) return <div className={className}>{children}</div>;

  return (
    <motion.div
      className={className}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 900 }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width - 0.5);
        my.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => { mx.set(0); my.set(0); }}
    >
      {children}
    </motion.div>
  );
}

/* ------------------------------------------------------------ FlipBadge ---- */

/** CSS 3D flip when the label changes. Falls back to a plain swap. */
export function FlipBadge({ value, className }: { value: React.ReactNode; className?: string }) {
  const { rich } = useEffectsFlags();
  const key = typeof value === "string" || typeof value === "number" ? String(value) : undefined;
  const [flipKey, setFlipKey] = React.useState(key);
  const [flipping, setFlipping] = React.useState(false);

  React.useEffect(() => {
    if (key === flipKey) return;
    setFlipKey(key);
    if (!rich) return;
    setFlipping(true);
    const t = setTimeout(() => setFlipping(false), 420);
    return () => clearTimeout(t);
  }, [key, flipKey, rich]);

  return (
    <span className={cn("inline-block [transform-style:preserve-3d]", flipping && "fx-flip", className)}>
      {value}
    </span>
  );
}

/* -------------------------------------------------------------- Confetti --- */

/** One-shot canvas confetti (~1s) that removes itself. No-op when rich is off. */
export function fireConfetti(opts?: { count?: number }) {
  if (typeof document === "undefined") return;
  if (!richOn()) return;

  const count = opts?.count ?? 90;
  const canvas = document.createElement("canvas");
  canvas.style.cssText =
    "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999";
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) { canvas.remove(); return; }
  ctx.scale(dpr, dpr);

  const colors = ["#c9a227", "#0f6b52", "#e9c46a", "#2a9d8f", "#ffffff"];
  const W = window.innerWidth, H = window.innerHeight;
  const parts = Array.from({ length: count }, () => ({
    x: W / 2 + (Math.random() - 0.5) * W * 0.4,
    y: H * 0.35 + (Math.random() - 0.5) * 40,
    vx: (Math.random() - 0.5) * 9,
    vy: -Math.random() * 11 - 3,
    s: 4 + Math.random() * 5,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.4,
    c: colors[(Math.random() * colors.length) | 0],
  }));

  const start = performance.now();
  const DURATION = 1050;
  let raf = 0;
  const tick = (t: number) => {
    const elapsed = t - start;
    ctx.clearRect(0, 0, W, H);
    const fade = Math.max(0, 1 - elapsed / DURATION);
    ctx.globalAlpha = fade;
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.32; p.vx *= 0.995; p.r += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6);
      ctx.restore();
    }
    if (elapsed < DURATION) raf = requestAnimationFrame(tick);
    else { cancelAnimationFrame(raf); canvas.remove(); }
  };
  raf = requestAnimationFrame(tick);
}

/* -------------------------------------------------------------- Reveal ----- */

/** Simple presence-safe reveal used for single elements. */
export function Reveal({ children, className, y = 10 }: { children: React.ReactNode; className?: string; y?: number }) {
  const { rich } = useEffectsFlags();
  if (!rich) return <div className={cn("animate-fade-in", className)}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
    >
      {children}
    </motion.div>
  );
}
