"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { HonestNote } from "@/components/landing/honest-note";
import { LandingImage } from "@/components/landing/landing-image";
import { useWide } from "@/components/landing/use-wide";
import { useApp } from "@/components/providers/app-provider";

export function KnowledgeGraph() {
  const { t } = useApp();
  const reduce = useReducedMotion();
  const wide = useWide();
  const pin = Boolean(wide && !reduce);
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const line = useTransform(scrollYProgress, [0.18, 0.72], [pin ? 0 : 1, 1]);
  const expand = useTransform(scrollYProgress, [0.1, 0.7], [pin ? 0.86 : 1, 1]);
  const nodes = [
    { id: "thought", label: t.landing.graphThought, x: 16, y: 28 },
    { id: "library", label: t.landing.graphLibrary, x: 38, y: 16 },
    { id: "insight", label: t.landing.graphInsight, x: 62, y: 22 },
    { id: "book", label: t.landing.graphBook, x: 82, y: 42 },
    { id: "learning", label: t.landing.graphLearning, x: 48, y: 76 },
  ];
  const edges = [
    ["thought", "library"],
    ["library", "insight"],
    ["insight", "book"],
    ["book", "learning"],
    ["thought", "learning"],
    ["library", "learning"],
  ] as const;
  const journey = [
    t.landing.journey1,
    t.landing.journey2,
    t.landing.journey3,
    t.landing.journey4,
    t.landing.journey5,
    t.landing.journey6,
    t.landing.journey7,
  ];

  return (
    <section id="connected" ref={ref} className={`landing-section relative ${pin ? "lg:h-[200vh]" : ""}`}>
      <div className="mx-auto w-full max-w-6xl px-5 py-24 lg:sticky lg:top-0 lg:flex lg:min-h-screen lg:flex-col lg:justify-center lg:py-16">
        <p className="text-xs font-medium tracking-[0.18em] text-accent uppercase">{t.landing.ecosystemOrganize}</p>
        <h2 className="display mt-4 max-w-3xl text-4xl text-navy md:text-6xl">{t.landing.connectedTitle}</h2>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-muted">{t.landing.connectedBody}</p>
        <div key={pin ? "pin" : "flat"} className="relative mt-8 h-[340px] overflow-hidden rounded-[32px] border border-line bg-surface shadow-[var(--shadow)] md:h-[380px]">
          <div className="absolute inset-0 opacity-25">
            <LandingImage src="/landing/team-notes.jpg" alt="People reviewing notes and connecting ideas around a table" sizes="100vw" />
          </div>
          <div className="absolute inset-0 bg-gradient-to-br from-surface/80 via-[color-mix(in_srgb,var(--bg)_70%,transparent)] to-[color-mix(in_srgb,var(--accent-soft)_80%,transparent)]" />
          <motion.div className="absolute inset-0" style={{ scale: expand }}>
            <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {edges.map(([from, to]) => {
                const start = nodes.find((node) => node.id === from)!;
                const end = nodes.find((node) => node.id === to)!;
                return (
                  <motion.line
                    key={`${from}-${to}`}
                    x1={start.x}
                    y1={start.y}
                    x2={end.x}
                    y2={end.y}
                    stroke="var(--accent)"
                    strokeWidth="0.38"
                    style={{ pathLength: line }}
                  />
                );
              })}
            </svg>
            {nodes.map((node) => (
              <span
                key={`${node.id}-dot`}
                className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-accent-soft"
                style={{ left: `${node.x}%`, top: `${node.y}%` }}
              />
            ))}
            {nodes.map((node, index) => (
              <GraphLabel key={node.id} label={node.label} x={node.x} y={node.y} index={index} progress={scrollYProgress} pin={pin} />
            ))}
          </motion.div>
        </div>
        <ol className="mt-6 grid gap-2 text-sm text-muted md:grid-cols-2">
          {journey.map((step, index) => (
            <li key={step}>
              {index + 1}. {step}
              {index === 1 || index === 5 ? <span className="ml-2 text-xs text-accent"> · {t.landing.inDevelopment}</span> : null}
            </li>
          ))}
        </ol>
        <HonestNote>{t.landing.journeyHonest}</HonestNote>
      </div>
    </section>
  );
}

function GraphLabel({
  label,
  x,
  y,
  index,
  progress,
  pin,
}: {
  label: string;
  x: number;
  y: number;
  index: number;
  progress: ReturnType<typeof useScroll>["scrollYProgress"];
  pin: boolean;
}) {
  const reduce = useReducedMotion();
  const start = 0.08 + index * 0.08;
  const opacity = useTransform(progress, [start, start + 0.12], [pin ? 0 : 1, 1]);
  const scale = useTransform(progress, [start, start + 0.12], [pin ? 0.86 : 1, 1]);

  return (
    <motion.div
      className="absolute -translate-x-1/2 -translate-y-[140%] rounded-full border border-line bg-surface/92 px-4 py-2 text-sm text-navy shadow-[var(--shadow-soft)]"
      style={{ left: `${x}%`, top: `${y}%`, opacity: reduce ? 1 : opacity, scale: reduce ? 1 : scale }}
    >
      {label}
    </motion.div>
  );
}
