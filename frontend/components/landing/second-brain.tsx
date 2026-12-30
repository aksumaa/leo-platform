"use client";

import { motion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { FileText, Image as ImageIcon, Lightbulb, Mic } from "lucide-react";
import { useRef } from "react";
import { pieces } from "@/components/landing/puzzle-geometry";
import { Rise } from "@/components/landing/section";
import { useStill, useWide } from "@/components/landing/use-wide";
import { useApp } from "@/components/providers/app-provider";

const INK = "#34116c";

const cards = [
  { key: "thought", icon: Lightbulb, x: 118, y: 120, tilt: -4 },
  { key: "document", icon: FileText, x: 394, y: 120, tilt: 4 },
  { key: "photo", icon: ImageIcon, x: 118, y: 400, tilt: 3 },
  { key: "voice", icon: Mic, x: 394, y: 400, tilt: -3 },
] as const;

const order = [0, 4, 1, 5, 2, 6, 3, 7];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const span = (progress: number, from: number, to: number) => clamp((progress - from) / (to - from));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function SecondBrain() {
  const { t } = useApp();
  const reduced = useStill();
  const short = useWide("(max-height: 520px)");
  const still = reduced || short;
  const wide = useWide();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const progress = useTransform(scrollYProgress, (value) => (still ? 1 : value));

  const labels = {
    thought: [t.landing.brainThought, t.landing.brainThoughtBody],
    document: [t.landing.brainDocument, t.landing.brainDocumentBody],
    photo: [t.landing.brainPhoto, t.landing.brainPhotoBody],
    voice: [t.landing.brainVoice, t.landing.brainVoiceBody],
  };

  return (
    <section id="second-brain" ref={ref} data-mode={still ? "still" : wide ? "full" : "light"} className="puzzle-track relative">
      <div className="puzzle-sticky mx-auto flex w-full max-w-6xl flex-col justify-center gap-4 px-5 lg:grid lg:grid-cols-[0.85fr_1.15fr] lg:items-center lg:gap-12">
        <Rise className="min-w-0">
          <h2 className="display text-2xl leading-tight text-navy sm:text-4xl md:text-5xl">{t.landing.secondBrainTitle}</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted sm:mt-4 sm:text-lg sm:leading-8">{t.landing.secondBrainBody}</p>
          {still ? (
            <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {cards.map((card) => (
                <li key={card.key} className="rounded-2xl border border-line bg-surface p-3">
                  <CardFace icon={card.icon} meta={labels[card.key][0]} title={labels[card.key][1]} />
                </li>
              ))}
            </ul>
          ) : null}
        </Rise>
        <div className="puzzle-stage relative mx-auto aspect-square">
          <PuzzleBook progress={progress} light={!wide} label={t.landing.brainBook} />
          {still
            ? null
            : cards.map((card, index) => (
                <DissolvingCard
                  key={card.key}
                  card={card}
                  index={index}
                  progress={progress}
                  light={!wide}
                  meta={labels[card.key][0]}
                  title={labels[card.key][1]}
                />
              ))}
        </div>
      </div>
    </section>
  );
}

function CardFace({ icon: Icon, meta, title }: { icon: typeof Lightbulb; meta: string; title: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
        <Icon size={16} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-[10px] font-semibold tracking-[0.12em] text-accent uppercase">{meta}</span>
        <span className="block text-xs leading-snug font-medium text-ink sm:text-sm">{title}</span>
      </span>
    </div>
  );
}

function DissolvingCard({
  card,
  index,
  progress,
  light,
  meta,
  title,
}: {
  card: (typeof cards)[number];
  index: number;
  progress: MotionValue<number>;
  light: boolean;
  meta: string;
  title: string;
}) {
  const from = 0.06 + index * 0.03;
  const fade = useTransform(progress, (p) => span(p, from, from + 0.14));
  const opacity = useTransform(fade, (f) => 1 - f);
  const scale = useTransform(fade, (f) => mix(1, 0.82, f));
  const spread = useTransform(fade, (f) => f * 18);
  const whole = useTransform(fade, (f) => (f > 0 ? 0 : 1));
  const halves = useTransform(fade, (f) => (f > 0 ? 1 : 0));
  const spreadBack = useTransform(spread, (s) => -s);
  const face = (
    <div className="rounded-2xl border border-line bg-surface p-2.5 shadow-[var(--shadow-soft)] sm:p-3.5">
      <CardFace icon={card.icon} meta={meta} title={title} />
    </div>
  );

  return (
    <div
      data-card=""
      className="pointer-events-none absolute w-[44%] -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${(card.x / 512) * 100}%`, top: `${(card.y / 512) * 100}%` }}
    >
      <motion.div className="relative" style={{ opacity, scale, rotate: light ? 0 : card.tilt }}>
        {light ? (
          face
        ) : (
          <>
            <motion.div style={{ opacity: whole }}>{face}</motion.div>
            <motion.div
              aria-hidden="true"
              className="absolute inset-0"
              style={{ opacity: halves, x: spreadBack, y: spreadBack, clipPath: "polygon(0 0, 55% 0, 45% 100%, 0 100%)" }}
            >
              {face}
            </motion.div>
            <motion.div
              aria-hidden="true"
              className="absolute inset-0"
              style={{ opacity: halves, x: spread, y: spread, clipPath: "polygon(55% 0, 100% 0, 100% 100%, 45% 100%)" }}
            >
              {face}
            </motion.div>
          </>
        )}
      </motion.div>
    </div>
  );
}

function PuzzleBook({ progress, light, label }: { progress: MotionValue<number>; light: boolean; label: string }) {
  const cover = useTransform(progress, (p) => easeOut(span(p, 0.22, 0.5)));
  const coverScale = useTransform(cover, (c) => mix(0.9, 1, c));
  const glow = useTransform(progress, (p) => Math.sin(span(p, 0.64, 0.8) * Math.PI));
  const sheen = useTransform(glow, (g) => g * 0.45);
  const settle = useTransform(progress, (p) => 1 + Math.sin(span(p, 0.58, 0.66) * Math.PI) * 0.025);
  const stem = useTransform(progress, (p) => easeOut(span(p, 0.76, 0.86)));
  const stemOpacity = useTransform(stem, (s) => (s > 0.01 ? 1 : 0));
  const leaf = useTransform(progress, (p) => easeOut(span(p, 0.8, 0.94)));
  const leafOpacity = useTransform(leaf, (l) => clamp(l * 3));
  const leafTurn = useTransform(leaf, (l) => (light ? 0 : mix(-18, 0, l)));

  return (
    <svg viewBox="0 0 512 512" role="img" aria-label={label} className="absolute inset-0 h-full w-full overflow-visible">
      <defs>
        {pieces.map((piece) => (
          <linearGradient key={piece.id} id={`piece-${piece.id}`} x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0" stopColor={piece.from} />
            <stop offset="1" stopColor={piece.to} />
          </linearGradient>
        ))}
        <linearGradient id="puzzle-cover" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a5af2" />
          <stop offset="1" stopColor="#5236d0" />
        </linearGradient>
        <linearGradient id="puzzle-leaf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c79dfb" />
          <stop offset="1" stopColor="#9d66f8" />
        </linearGradient>
        <radialGradient id="puzzle-glow">
          <stop offset="0" stopColor="#c4a1ff" stopOpacity="0.95" />
          <stop offset="0.55" stopColor="#a78bfa" stopOpacity="0.45" />
          <stop offset="1" stopColor="#a78bfa" stopOpacity="0" />
        </radialGradient>
      </defs>

      <motion.circle data-glow="" cx="256" cy="270" r="250" fill="url(#puzzle-glow)" style={{ opacity: glow }} />

      <motion.g style={{ scale: settle }}>
        <motion.g data-piece="" style={{ opacity: cover, scale: coverScale }} stroke={INK} strokeWidth="8" strokeLinejoin="round">
          <path
            d="M74 166 C140 186 220 206 256 240 C292 206 372 186 438 166 Q448 168 448 180 V352 Q448 364 436 368 C380 386 320 404 290 418 Q282 436 256 436 Q230 436 222 418 C192 404 132 386 76 368 Q64 364 64 352 V180 Q64 168 74 166 Z"
            fill="url(#puzzle-cover)"
          />
          <path
            d="M86 146 C160 172 230 190 256 222 C282 190 352 172 426 146 V350 C350 370 292 388 256 416 C220 388 162 370 86 350 Z"
            fill="#f1eef8"
          />
        </motion.g>

        <g data-leaf="">
          <motion.path
            d="M256 200 C254 176 256 160 262 140"
            fill="none"
            stroke={INK}
            strokeWidth="8"
            strokeLinecap="round"
            style={{ pathLength: stem, opacity: stemOpacity }}
          />
          <motion.g style={{ scale: leaf, opacity: leafOpacity, rotate: leafTurn, originX: 0.45, originY: 1 }}>
            <path d="M252 160 C222 158 202 136 202 108 C230 110 252 130 252 160 Z" fill="url(#puzzle-leaf)" stroke={INK} strokeWidth="7" strokeLinejoin="round" />
            <path d="M260 150 C254 112 280 82 322 76 C324 118 298 148 260 150 Z" fill="url(#puzzle-leaf)" stroke={INK} strokeWidth="7" strokeLinejoin="round" />
            <path d="M266 142 C278 124 290 112 302 102" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
          </motion.g>
        </g>

        {order.map((pieceIndex, step) => (
          <Piece key={pieces[pieceIndex].id} piece={pieces[pieceIndex]} step={step} progress={progress} light={light} />
        ))}

        {light ? null : (
          <motion.g style={{ opacity: sheen }} fill="#fff" pointerEvents="none">
            {pieces.map((piece) => (
              <path key={piece.id} d={piece.d} />
            ))}
          </motion.g>
        )}
      </motion.g>
    </svg>
  );
}

function Piece({
  piece,
  step,
  progress,
  light,
}: {
  piece: (typeof pieces)[number];
  step: number;
  progress: MotionValue<number>;
  light: boolean;
}) {
  const card = cards[piece.card];
  const side = step % 4 < 2 ? -1 : 1;
  const dx = card.x + side * 34 - piece.center[0];
  const dy = card.y - piece.center[1];
  const start = 0.1 + piece.card * 0.03 + (side > 0 ? 0.03 : 0);
  const end = start + 0.36;
  const flight = useTransform(progress, (p) => span(p, start, end));
  // Drift most of the way, then snap the last stretch into place.
  const travel = useTransform(flight, (f) => (f < 0.8 ? 0.92 * easeInOut(f / 0.8) : 0.92 + 0.08 * easeOut((f - 0.8) / 0.2)));
  const arc = light ? 0 : side * 44;
  const x = useTransform(travel, (t) => dx * (1 - t) + Math.sin(t * Math.PI) * arc);
  const y = useTransform(travel, (t) => dy * (1 - t) - (light ? 0 : Math.sin(t * Math.PI) * 24));
  const rotate = useTransform(travel, (t) => (light ? 0 : side * 16 * (1 - t)));
  const scale = useTransform(flight, (f) => {
    if (f < 0.8) return mix(0.6, 1.04, easeOut(f / 0.8));
    return mix(1.04, 1, easeOut((f - 0.8) / 0.2));
  });
  const opacity = useTransform(progress, (p) => span(p, start, start + 0.06));

  return (
    <motion.path
      data-piece=""
      d={piece.d}
      fill={`url(#piece-${piece.id})`}
      stroke={INK}
      strokeWidth="7"
      strokeLinejoin="round"
      style={{ x, y, rotate, scale, opacity }}
    />
  );
}
