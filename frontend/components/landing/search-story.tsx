"use client";

import { Search } from "lucide-react";
import { Rise, Section, SectionIntro, TiltCard } from "@/components/landing/section";
import { useApp } from "@/components/providers/app-provider";

export function SearchStory() {
  const { t } = useApp();
  const results = [
    [t.landing.searchResult1, t.nav.knowledge],
    [t.landing.searchResult2, t.nav.books],
    [t.landing.searchResult3, t.landing.skillWriting],
  ];

  return (
    <Section id="search">
      <SectionIntro title={t.landing.searchStoryTitle} body={t.landing.searchStoryBody} />
      <Rise delay={0.1} className="min-w-0">
        <div className="grid gap-3 rounded-[28px] border border-line bg-surface p-4 shadow-[var(--shadow)] sm:p-6">
          <div className="flex items-center gap-2 rounded-full border border-line bg-bg px-4 py-3 text-sm text-ink">
            <Search size={16} className="shrink-0 text-accent" aria-hidden="true" />
            <span className="truncate">{t.landing.searchQuery}</span>
          </div>
          {results.map(([result, kind]) => (
            <TiltCard key={result} className="rounded-2xl border border-line bg-bg px-4 py-3">
              <p className="text-sm font-medium text-ink">{result}</p>
              <p className="mt-1 text-xs text-muted">{kind}</p>
            </TiltCard>
          ))}
        </div>
      </Rise>
    </Section>
  );
}
