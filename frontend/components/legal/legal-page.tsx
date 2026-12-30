"use client";

import { PublicHeader } from "@/components/layout/public-header";
import { LegalLinks } from "@/components/legal/legal-links";
import { useApp } from "@/components/providers/app-provider";
import { Notice } from "@/components/ui/empty-state";
import { legalText } from "@/locales/legal";

export function LegalPage({ kind }: { kind: "privacy" | "terms" }) {
  const { locale } = useApp();
  const l = legalText[locale];
  const doc = l[kind];
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-5 py-10 max-md:px-4 max-md:py-4">
      <PublicHeader />
      <main className="grid gap-6 pb-10">
        <div role="note" data-testid="legal-draft">
          <Notice>
            <strong className="mr-2 font-semibold uppercase">{l.draftLabel}</strong>
            {l.draft}
          </Notice>
        </div>
        <header className="grid gap-2">
          <h1 className="display text-4xl break-words text-navy">{doc.title}</h1>
          <p className="text-sm text-muted">{l.updated}</p>
          <p className="leading-7 text-ink">{doc.intro}</p>
        </header>
        {doc.sections.map((section, index) => (
          <section key={index} className="grid gap-2">
            <h2 className="text-lg font-semibold text-ink">
              {index + 1}. {section.title}
            </h2>
            {section.body.map((paragraph, i) => (
              <p key={i} className="leading-7 break-words text-muted">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </main>
      <footer className="mt-auto border-t border-line pt-4">
        <LegalLinks />
      </footer>
    </div>
  );
}
