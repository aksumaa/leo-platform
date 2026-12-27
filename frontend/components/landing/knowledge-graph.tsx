"use client";

import { motion, useInView } from "framer-motion";
import { useRef } from "react";
import { Rise, Section, SectionIntro } from "@/components/landing/section";
import { useStill } from "@/components/landing/use-wide";
import { useApp } from "@/components/providers/app-provider";

export function KnowledgeGraph() {
  const { t } = useApp();
  const still = useStill();
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.4 });
  const nodes = [
    { id: "thought", label: t.landing.graphThought, x: 20, y: 24 },
    { id: "library", label: t.landing.graphLibrary, x: 50, y: 14 },
    { id: "insight", label: t.landing.graphInsight, x: 80, y: 30 },
    { id: "book", label: t.landing.graphBook, x: 70, y: 78 },
    { id: "learning", label: t.landing.graphLearning, x: 28, y: 74 },
  ];
  const edges = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [0, 4],
    [1, 4],
    [1, 3],
  ];

  return (
    <Section id="connected">
      <SectionIntro title={t.landing.connectedTitle} body={t.landing.connectedBody} className="lg:order-2" />
      <Rise delay={0.1} className="min-w-0 lg:order-1">
        <div ref={ref} className="relative h-72 overflow-hidden rounded-[28px] border border-line bg-surface shadow-[var(--shadow)] sm:h-80">
          <div className="absolute inset-0 bg-gradient-to-br from-surface via-bg to-accent-soft" />
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {edges.map(([from, to], index) => (
              <motion.path
                key={`${from}-${to}`}
                d={`M${nodes[from].x} ${nodes[from].y} L${nodes[to].x} ${nodes[to].y}`}
                fill="none"
                stroke="var(--accent)"
                strokeOpacity="0.5"
                strokeWidth="0.5"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: still || seen ? 1 : 0 }}
                transition={{ duration: still ? 0 : 0.8, delay: still ? 0 : index * 0.08 }}
              />
            ))}
          </svg>
          {nodes.map((node) => (
            <span
              key={node.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-line bg-surface px-2.5 py-1 text-xs whitespace-nowrap text-ink shadow-[var(--shadow-soft)] sm:px-4 sm:py-2 sm:text-sm"
              style={{ left: `${node.x}%`, top: `${node.y}%` }}
            >
              {node.label}
            </span>
          ))}
        </div>
      </Rise>
    </Section>
  );
}
