"use client";

import Link from "next/link";
import { useApp } from "@/components/providers/app-provider";
import { legalText } from "@/locales/legal";

export function LegalLinks({ newTab = false }: { newTab?: boolean }) {
  const { locale } = useApp();
  const l = legalText[locale];
  return (
    <nav aria-label={l.nav} className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
      {(["privacy", "terms"] as const).map((kind) => (
        <Link
          key={kind}
          href={`/${kind}`}
          target={newTab ? "_blank" : undefined}
          rel={newTab ? "noopener" : undefined}
          className="inline-flex min-h-8 items-center underline-offset-4 hover:text-ink hover:underline"
        >
          {l[kind].title}
        </Link>
      ))}
    </nav>
  );
}
