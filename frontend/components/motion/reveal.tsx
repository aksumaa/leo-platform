"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { useWide } from "@/components/landing/use-wide";

export function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const mobile = useWide("(max-width: 767px)");

  return (
    <motion.div
      className={className}
      data-light-rise=""
      initial={reduce ? false : { opacity: 0, y: mobile ? 0 : 24 }}
      whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: mobile ? 0.2 : 0.55, delay: mobile ? 0 : delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
