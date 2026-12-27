"use client";

import Link from "next/link";
import { LandingImage } from "@/components/landing/landing-image";
import { Rise } from "@/components/landing/section";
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
  return (
    <section className="mx-auto w-full max-w-6xl px-5 pb-16">
      <Rise className="relative overflow-hidden rounded-[28px] sm:rounded-[36px]">
        <LandingImage src="/landing/reader-window.jpg" alt="" sizes="(max-width: 1152px) 100vw, 1152px" />
        <div className="absolute inset-0 bg-[#1e1b4b]/70" />
        <div className="relative px-6 py-14 text-white md:px-14 md:py-20">
          <h2 className="display max-w-3xl text-3xl leading-tight sm:text-4xl md:text-5xl">{title}</h2>
          <p className="mt-4 max-w-xl text-base text-white/85 sm:text-lg">{body}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/signup">
              <Button>{primary}</Button>
            </Link>
            <a href="#ecosystem" className="inline-flex items-center justify-center rounded-full bg-surface px-4 py-2.5 text-sm font-medium" style={{ color: "var(--ink)" }}>
              {secondary}
            </a>
          </div>
        </div>
      </Rise>
    </section>
  );
}
