"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useDesktopMotion } from "@/components/landing/use-wide";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const styles: Record<Variant, string> = {
  primary: "bg-accent text-accent-ink shadow-[0_10px_24px_rgba(109,40,217,0.22)] hover:brightness-105",
  secondary: "bg-accent-soft text-ink hover:brightness-95",
  ghost: "bg-transparent text-ink hover:bg-accent-soft",
  danger: "bg-transparent text-danger hover:bg-accent-soft",
};

export function Button({
  children,
  variant = "primary",
  className = "",
  type = "button",
  disabled,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  variant?: Variant;
}) {
  const reduce = useReducedMotion();
  const desktop = useDesktopMotion();

  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      whileHover={reduce || disabled || !desktop ? undefined : { y: -1 }}
      whileTap={reduce || disabled || !desktop ? undefined : { scale: 0.98 }}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium transition duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`}
      aria-label={props["aria-label"]}
    >
      {children}
    </motion.button>
  );
}
