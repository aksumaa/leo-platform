"use client";

import Link from "next/link";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { LandingImage } from "@/components/landing/landing-image";
import { Button } from "@/components/ui/button";

export function FinalCta({
  title,
  body,
  primary,
  secondary,
}: {
  title: string;
  body: string;
  primary: string;
  secondary: string;
}) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const scale = useTransform(scrollYProgress, [0, 1], [reduce ? 1 : 1.12, reduce ? 1 : 1]);
  const y = useTransform(scrollYProgress, [0, 1], [reduce ? 0 : 24, reduce ? 0 : -16]);

  return (
    <section ref={ref} className="relative mx-5 mb-16 overflow-hidden rounded-[36px] md:mx-auto md:max-w-6xl">
      <motion.div className="absolute inset-0" style={{ scale }}>
        <LandingImage src="/landing/reader-window.jpg" alt="A reader sitting with a book among library shelves beside a bright window" sizes="100vw" />
        <div className="absolute inset-0 bg-[color-mix(in_srgb,var(--navy)_58%,transparent)]" />
      </motion.div>
      <motion.div className="relative px-6 py-20 text-white md:px-16" style={{ y }}>
        <h2 className="display max-w-3xl text-4xl md:text-6xl">{title}</h2>
        <p className="mt-5 max-w-xl text-lg text-white/80">{body}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/signup">
            <Button>{primary}</Button>
          </Link>
          <a href="#ecosystem" className="inline-flex items-center justify-center rounded-full bg-surface px-4 py-2.5 text-sm font-medium" style={{ color: "var(--ink)" }}>
            {secondary}
          </a>
        </div>
      </motion.div>
    </section>
  );
}
