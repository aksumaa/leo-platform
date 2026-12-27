"use client";

import { motion, useMotionValue, useSpring } from "framer-motion";
import type { PointerEvent, ReactNode } from "react";
import { useDesktopMotion, useWide } from "@/components/landing/use-wide";

export function Rise({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const mobile = useWide("(max-width: 767px)");
  return (
    <motion.div
      data-rise=""
      data-light-rise=""
      className={className}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: mobile ? 0.25 : 0.6, delay: mobile ? 0 : delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function SectionIntro({ title, body, className = "" }: { title: string; body: string; className?: string }) {
  return (
    <Rise className={`min-w-0 ${className}`}>
      <h2 className="display text-3xl leading-tight text-navy max-sm:text-2xl sm:text-4xl md:text-5xl">{title}</h2>
      <p className="mt-4 max-w-xl text-base leading-7 text-muted sm:text-lg sm:leading-8">{body}</p>
    </Rise>
  );
}

export function Section({
  id,
  children,
  className = "",
  split = true,
}: {
  id: string;
  children: ReactNode;
  className?: string;
  split?: boolean;
}) {
  return (
    <section
      id={id}
      className={`landing-section mx-auto grid w-full max-w-6xl grid-cols-1 gap-8 px-5 py-14 md:gap-10 md:py-20 ${split ? "lg:grid-cols-2 lg:items-center lg:gap-14" : ""} ${className}`}
    >
      {children}
    </section>
  );
}

export function TiltCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  const enabled = useDesktopMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotateX = useSpring(x, { stiffness: 220, damping: 20 });
  const rotateY = useSpring(y, { stiffness: 220, damping: 20 });

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!enabled || event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    x.set(-py * 8);
    y.set(px * 8);
  };
  const reset = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.div
      data-tilt=""
      className={className}
      onPointerMove={move}
      onPointerLeave={reset}
      style={enabled ? { rotateX, rotateY, transformPerspective: 900 } : undefined}
    >
      {children}
    </motion.div>
  );
}
