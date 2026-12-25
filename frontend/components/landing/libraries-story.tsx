"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { LandingImage } from "@/components/landing/landing-image";
import { useWide } from "@/components/landing/use-wide";
import { useApp } from "@/components/providers/app-provider";

export function LibrariesStory() {
  const { t } = useApp();
  const reduce = useReducedMotion();
  const wide = useWide();
  const pin = Boolean(wide && !reduce);
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const x = useTransform(scrollYProgress, [0, 1], ["4%", pin ? "-52%" : "4%"]);
  const emerge = useTransform(scrollYProgress, [0, 0.18], [pin ? 36 : 0, 0]);

  const collections = [
    { title: t.landing.libraryThoughts, image: "/landing/planner-write.jpg", alt: "Hands writing personal thoughts in an open planner" },
    { title: t.landing.libraryReading, image: "/landing/reader-window.jpg", alt: "A reader sitting with a book among library shelves by a window" },
    { title: t.landing.libraryStudy, image: "/landing/library-study.jpg", alt: "Students studying together in a library" },
    { title: t.landing.libraryWriting, image: "/landing/journal-hands.jpg", alt: "Hands writing in a notebook beside books and a laptop" },
    { title: t.landing.libraryBooks, image: "/landing/reader-notes.jpg", alt: "A reader taking notes beside a collected stack of books" },
  ];
  const chips = [
    t.landing.libraryChip1,
    t.landing.libraryChip2,
    t.landing.libraryChip3,
    t.landing.libraryChip4,
    t.landing.libraryChip5,
    t.landing.libraryChip6,
    t.landing.libraryChip7,
    t.landing.libraryChip8,
    t.landing.libraryChip9,
    t.landing.libraryChip10,
    t.landing.libraryChip11,
    t.landing.libraryChip12,
  ];
  const caps = [t.landing.libraryCap1, t.landing.libraryCap2, t.landing.libraryCap3, t.landing.libraryCap4, t.landing.libraryCap5, t.landing.libraryCap6, t.landing.libraryCap7];

  return (
    <section id="libraries" ref={ref} className={`landing-section relative ${pin ? "lg:h-[230vh]" : ""}`}>
      <div className="px-5 py-20 lg:sticky lg:top-0 lg:flex lg:min-h-screen lg:flex-col lg:justify-center lg:overflow-hidden lg:py-16">
        <div className="mx-auto mb-8 w-full max-w-6xl">
          <p className="text-xs font-medium tracking-[0.18em] text-accent uppercase">{t.landing.featureOrganize}</p>
          <h2 className="display mt-4 text-4xl text-navy md:text-6xl">{t.landing.librariesStoryTitle}</h2>
          <p className="mt-4 max-w-xl text-lg text-muted">{t.landing.librariesStoryBody}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {chips.map((chip) => (
              <span key={chip} className="rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
                {chip}
              </span>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {caps.map((item) => (
              <span key={item} className="rounded-full bg-accent-soft px-3 py-1 text-xs text-accent">
                {item}
              </span>
            ))}
          </div>
        </div>
        <motion.div
          key={pin ? "pin" : "flat"}
          style={pin ? { x, y: emerge } : undefined}
          className="flex gap-5 overflow-x-auto px-5 pb-4 lg:overflow-visible lg:px-[max(1.25rem,calc((100vw-72rem)/2))]"
        >
          {collections.map((collection) => (
            <motion.article
              key={collection.title}
              className="group relative h-80 w-[78vw] shrink-0 overflow-hidden rounded-[28px] shadow-[var(--shadow)] sm:w-[22rem]"
              initial={false}
              animate={{ opacity: 1, y: 0 }}
              whileHover={reduce ? undefined : { y: -8, rotateX: 4 }}
              style={{ transformPerspective: 900 }}
            >
              <LandingImage src={collection.image} alt={collection.alt} sizes="352px" className="transition duration-700 group-hover:scale-110" />
              <div className="absolute inset-0 bg-gradient-to-t from-[color-mix(in_srgb,var(--navy)_78%,transparent)] via-[color-mix(in_srgb,var(--navy)_18%,transparent)] to-transparent" />
              <h3 className="absolute bottom-5 left-5 text-xl text-white">{collection.title}</h3>
            </motion.article>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
