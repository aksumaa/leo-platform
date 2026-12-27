"use client";

import { LandingImage } from "@/components/landing/landing-image";
import { Rise, Section, SectionIntro, TiltCard } from "@/components/landing/section";
import { useApp } from "@/components/providers/app-provider";

export function LibrariesStory() {
  const { t } = useApp();
  const collections = [
    { title: t.landing.libraryThoughts, image: "/landing/planner-write.jpg" },
    { title: t.landing.libraryReading, image: "/landing/reader-window.jpg" },
    { title: t.landing.libraryStudy, image: "/landing/library-study.jpg" },
    { title: t.landing.libraryWriting, image: "/landing/journal-hands.jpg" },
  ];

  return (
    <Section id="libraries" split={false}>
      <SectionIntro title={t.landing.librariesStoryTitle} body={t.landing.librariesStoryBody} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {collections.map((collection, index) => (
          <Rise key={collection.image} delay={index * 0.06}>
            <TiltCard className="relative h-44 overflow-hidden rounded-[22px] shadow-[var(--shadow)] sm:h-64">
              <LandingImage src={collection.image} alt="" sizes="(max-width: 1024px) 50vw, 280px" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1e1b4b]/85 via-[#1e1b4b]/20 to-transparent" />
              <h3 className="absolute inset-x-3 bottom-3 text-sm font-medium text-white sm:inset-x-5 sm:bottom-5 sm:text-lg">{collection.title}</h3>
            </TiltCard>
          </Rise>
        ))}
      </div>
    </Section>
  );
}
