"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BookOpen, Library, Lightbulb, Moon, Search, Sparkles, Sprout, Sun } from "lucide-react";
import { AiStory } from "@/components/landing/ai-story";
import { BookStory } from "@/components/landing/book-story";
import { CinematicHero } from "@/components/landing/cinematic-hero";
import { FinalCta } from "@/components/landing/final-cta";
import { KeepShowcase } from "@/components/landing/keep-showcase";
import { KnowledgeGraph } from "@/components/landing/knowledge-graph";
import { LanguageSwitcher } from "@/components/landing/language-switcher";
import { LearningStory } from "@/components/landing/learning-story";
import { LibrariesStory } from "@/components/landing/libraries-story";
import { PrivacyStory } from "@/components/landing/privacy-story";
import { ScrollProgress } from "@/components/landing/scroll-progress";
import { SearchStory } from "@/components/landing/search-story";
import { SecondBrain } from "@/components/landing/second-brain";
import { Rise, Section, SectionIntro, TiltCard } from "@/components/landing/section";
import { ThoughtsStory } from "@/components/landing/thoughts-story";
import { MobileMenu } from "@/components/layout/mobile-drawer";
import { LegalLinks } from "@/components/legal/legal-links";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";

function Brand({ preload = false }: { preload?: boolean }) {
  return (
    <Link href="/" className="inline-flex min-w-0 items-center gap-1.5 sm:gap-2" aria-label="LEO — Learn. Organize. Grow.">
      <Image
        src="/leo-logo/logo-mark.png"
        alt=""
        width={44}
        height={44}
        unoptimized
        preload={preload}
        className="leo-mark -m-0.5 size-10 shrink-0 sm:size-11"
      />
      <span className="flex min-w-0 flex-col gap-1">
        <span className="wordmark text-lg leading-none sm:text-xl">LEO</span>
        <span className="text-[10px] leading-none font-medium whitespace-nowrap text-muted sm:text-[11px]">Learn. Organize. Grow.</span>
      </span>
    </Link>
  );
}

export function LandingPage() {
  const { t, theme, setTheme } = useApp();
  const [scrolled, setScrolled] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const links = [
    ["#ecosystem", t.nav.features],
    ["#books", t.nav.books],
    ["#learning", t.nav.learning],
    ["#pricing", t.nav.pricing],
    ["#faq", t.nav.faq],
  ] as const;

  const faqs = [
    [t.landing.faq1q, t.landing.faq1a],
    [t.landing.faq2q, t.landing.faq2a],
    [t.landing.faq3q, t.landing.faq3a],
    [t.landing.faq4q, t.landing.faq4a],
  ];

  const ecosystem = [
    { label: t.landing.ecosystemRemember, href: "#second-brain", icon: Lightbulb },
    { label: t.landing.ecosystemOrganize, href: "#libraries", icon: Library },
    { label: t.landing.ecosystemAsk, href: "#assistant", icon: Sparkles },
    { label: t.landing.ecosystemWrite, href: "#books", icon: BookOpen },
    { label: t.landing.ecosystemLearn, href: "#learning", icon: Sprout },
    { label: t.landing.ecosystemFind, href: "#search", icon: Search },
  ];

  return (
    <div className="landing-root min-h-screen">
      <ScrollProgress />
      <a href="#second-brain" className="skip-link">
        {t.landing.exploreCta}
      </a>
      <header className={`mobile-header sticky top-0 z-40 border-b ${scrolled ? "border-line bg-bg/90 backdrop-blur-lg" : "border-transparent bg-transparent"}`}>
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-2 px-3 sm:px-5">
          <Brand preload />
          <nav aria-label={t.landing.mainNav} className="hidden items-center gap-5 text-sm text-muted lg:flex">
            {links.map(([href, label]) => (
              <a key={href} href={href} className="whitespace-nowrap hover:text-ink">
                {label}
              </a>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <div className="contents max-lg:hidden">
              <LanguageSwitcher />
              <button
                type="button"
                aria-label={theme === "light" ? t.app.dark : t.app.light}
                onClick={() => setTheme(theme === "light" ? "dark" : "light")}
                className="grid size-8 place-items-center rounded-full border border-line bg-surface text-ink"
              >
                {theme === "light" ? <Moon size={14} aria-hidden="true" /> : <Sun size={14} aria-hidden="true" />}
              </button>
              <Link href="/login" className="hidden text-sm whitespace-nowrap lg:inline">
                {t.nav.login}
              </Link>
              <Link href="/signup" className="hidden whitespace-nowrap sm:inline-flex">
                <Button>{t.nav.signup}</Button>
              </Link>
            </div>
            <MobileMenu brand={<Brand />}>
              <nav aria-label={t.landing.mainNav} className="grid gap-1">
                {links.map(([href, label]) => (
                  <a key={href} href={href} className="flex min-h-11 items-center rounded-xl px-3 hover:bg-accent-soft">
                    {label}
                  </a>
                ))}
              </nav>
              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
                <LanguageSwitcher />
                <button
                  type="button"
                  aria-label={theme === "light" ? t.app.dark : t.app.light}
                  onClick={() => setTheme(theme === "light" ? "dark" : "light")}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-3 text-sm text-ink"
                >
                  {theme === "light" ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
                  {theme === "light" ? t.app.dark : t.app.light}
                </button>
              </div>
              <div className="mt-auto grid gap-2 border-t border-line pt-4">
                <Link href="/login" className="flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-sm font-medium">
                  {t.nav.login}
                </Link>
                <Link href="/signup" className="grid">
                  <Button className="w-full">{t.nav.signup}</Button>
                </Link>
              </div>
            </MobileMenu>
          </div>
        </div>
      </header>

      <main>
        <CinematicHero />
        <KeepShowcase />

        <Section id="ecosystem" split={false}>
          <SectionIntro title={t.landing.aboutTitle} body={t.landing.aboutBody} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ecosystem.map(({ label, href, icon: Icon }, index) => (
              <Rise key={href} delay={index * 0.04}>
                <TiltCard className="h-full">
                  <a href={href} className="flex h-full items-center gap-2.5 rounded-2xl border border-line bg-surface p-3 text-sm font-medium hover:border-accent sm:gap-3 sm:px-4 sm:py-4">
                    <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
                      <Icon size={16} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 text-ink">{label}</span>
                  </a>
                </TiltCard>
              </Rise>
            ))}
          </div>
        </Section>

        <SecondBrain />
        <ThoughtsStory />
        <AiStory />
        <LibrariesStory />
        <BookStory />
        <LearningStory />
        <SearchStory />
        <KnowledgeGraph />
        <PrivacyStory />

        <Section id="pricing" split={false}>
          <SectionIntro title={t.landing.pricingTitle} body={t.landing.pricingBody} />
          <div className="grid gap-4 md:grid-cols-2">
            <Rise>
              <TiltCard className="panel h-full p-6 sm:p-8">
                <p className="text-sm text-muted">{t.landing.free}</p>
                <p className="display mt-2 text-4xl text-ink">{t.landing.freePrice}</p>
                <p className="mt-3 text-muted">{t.landing.freeBody}</p>
                <Link href="/signup" className="mt-6 inline-block">
                  <Button>{t.landing.primaryCta}</Button>
                </Link>
              </TiltCard>
            </Rise>
            <Rise delay={0.08}>
              <TiltCard className="panel h-full p-6 sm:p-8">
                <p className="text-sm text-muted">{t.landing.pro}</p>
                <p className="display mt-2 text-4xl text-ink">{t.landing.proPrice}</p>
                <p className="mt-3 text-muted">{t.landing.proBody}</p>
              </TiltCard>
            </Rise>
          </div>
        </Section>

        <Section id="faq" className="lg:items-start">
          <SectionIntro title={t.landing.faqTitle} body={t.landing.faqBody} />
          <Rise delay={0.08} className="grid min-w-0 gap-3">
            {faqs.map(([question, answer], index) => (
              <div key={question} className="panel">
                <button
                  type="button"
                  aria-expanded={openFaq === index}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-ink"
                  onClick={() => setOpenFaq(openFaq === index ? null : index)}
                >
                  <span className="text-sm font-medium sm:text-base">{question}</span>
                  <span aria-hidden="true" className="text-muted">{openFaq === index ? "–" : "+"}</span>
                </button>
                {openFaq === index ? <p className="px-5 pb-4 text-sm leading-6 text-muted">{answer}</p> : null}
              </div>
            ))}
          </Rise>
        </Section>

        <FinalCta
          title={t.landing.finalTitle}
          body={t.landing.finalBody}
          primary={t.landing.primaryCta}
          secondary={t.landing.exploreLeo}
        />
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-5 py-8 text-sm text-muted md:flex-row md:items-center md:justify-between">
          <Brand />
          <p>{t.landing.footer}</p>
          <LegalLinks />
        </div>
      </footer>
    </div>
  );
}
