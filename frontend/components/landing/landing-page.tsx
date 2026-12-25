"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { AiStory } from "@/components/landing/ai-story";
import { BookStory } from "@/components/landing/book-story";
import { CinematicHero } from "@/components/landing/cinematic-hero";
import { FinalCta } from "@/components/landing/final-cta";
import { KnowledgeGraph } from "@/components/landing/knowledge-graph";
import { LearningStory } from "@/components/landing/learning-story";
import { LibrariesStory } from "@/components/landing/libraries-story";
import { PrivacyStory } from "@/components/landing/privacy-story";
import { ScrollProgress } from "@/components/landing/scroll-progress";
import { SearchStory } from "@/components/landing/search-story";
import { SecondBrain } from "@/components/landing/second-brain";
import { ThoughtsStory } from "@/components/landing/thoughts-story";
import { PreferenceControls } from "@/components/layout/preference-controls";
import { Reveal } from "@/components/motion/reveal";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";

export function LandingPage() {
  const { t } = useApp();
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const [productOpen, setProductOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const features = [
    { id: "second-brain", title: t.landing.featureCapture },
    { id: "assistant", title: t.landing.featureAi },
    { id: "books", title: t.nav.books },
    { id: "libraries", title: t.landing.featureOrganize },
    { id: "learning", title: t.landing.featureLearn },
    { id: "search", title: t.nav.search },
    { id: "connected", title: t.landing.connectedTitle },
    { id: "privacy", title: t.landing.privacyTitle },
  ];

  const faqs = [
    [t.landing.faq1q, t.landing.faq1a],
    [t.landing.faq2q, t.landing.faq2a],
    [t.landing.faq3q, t.landing.faq3a],
    [t.landing.faq4q, t.landing.faq4a],
    [t.landing.faq5q, t.landing.faq5a],
  ];

  const ecosystem = [
    [t.landing.ecosystemRemember, "#second-brain"],
    [t.landing.ecosystemOrganize, "#libraries"],
    [t.landing.ecosystemAsk, "#assistant"],
    [t.landing.ecosystemWrite, "#books"],
    [t.landing.ecosystemLearn, "#learning"],
    [t.landing.ecosystemFind, "#search"],
  ] as const;

  return (
    <div className="min-h-screen">
      <ScrollProgress />
      <a href="#second-brain" className="skip-link">
        {t.landing.exploreFeatures}
      </a>
      <header className={`sticky top-0 z-40 transition ${scrolled ? "glass" : "bg-transparent"}`}>
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-4">
          <Logo />
          <nav className="hidden items-center gap-6 text-sm text-muted lg:flex">
            <div className="relative">
              <button type="button" onClick={() => setProductOpen((value) => !value)} className="hover:text-ink">
                {t.nav.product}
              </button>
              {productOpen ? (
                <div className="glass absolute left-0 mt-3 w-64 rounded-2xl p-2">
                  {features.map((feature) => (
                    <a
                      key={feature.id}
                      href={`#${feature.id}`}
                      className="block rounded-xl px-3 py-2 hover:bg-accent-soft"
                      onClick={() => setProductOpen(false)}
                    >
                      {feature.title}
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
            <a href="#ecosystem" className="hover:text-ink">{t.nav.features}</a>
            <a href="#learning" className="hover:text-ink">{t.nav.learning}</a>
            <a href="#pricing" className="hover:text-ink">{t.nav.pricing}</a>
            <a href="#privacy" className="hover:text-ink">{t.nav.about}</a>
            <Link href="/colors" className="hover:text-ink">{t.landing.colors}</Link>
          </nav>
          <div className="flex items-center gap-3">
            <div className="hidden sm:block">
              <PreferenceControls />
            </div>
            <Link href="/login" className="hidden text-sm lg:inline">
              {t.nav.login}
            </Link>
            <Link href="/signup" className="hidden sm:inline-flex">
              <Button>{t.nav.signup}</Button>
            </Link>
            <button type="button" className="lg:hidden" onClick={() => setMenu((value) => !value)} aria-label={menu ? "Close menu" : "Open menu"}>
              {menu ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {menu ? (
          <div className="glass mx-4 mb-4 grid gap-2 rounded-3xl p-4 lg:hidden">
            <a href="#ecosystem" onClick={() => setMenu(false)}>{t.nav.features}</a>
            <a href="#learning" onClick={() => setMenu(false)}>{t.nav.learning}</a>
            <a href="#pricing" onClick={() => setMenu(false)}>{t.nav.pricing}</a>
            <a href="#privacy" onClick={() => setMenu(false)}>{t.nav.about}</a>
            <Link href="/colors" onClick={() => setMenu(false)}>{t.landing.colors}</Link>
            <PreferenceControls />
            <Link href="/login">{t.nav.login}</Link>
            <Link href="/signup">
              <Button className="w-full">{t.nav.signup}</Button>
            </Link>
          </div>
        ) : null}
      </header>

      <main>
        <CinematicHero />

        <section id="ecosystem" className="landing-section mx-auto w-full max-w-6xl px-5 py-10">
          <Reveal>
            <p className="text-xs font-medium tracking-[0.18em] text-accent uppercase">{t.tagline}</p>
            <h2 className="display mt-3 max-w-3xl text-3xl text-navy md:text-4xl">{t.landing.aboutTitle}</h2>
            <p className="mt-4 max-w-2xl text-muted">{t.landing.aboutBody}</p>
          </Reveal>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ecosystem.map(([label, href], index) => (
              <Reveal key={label} delay={index * 0.04}>
                <a href={href} className="block rounded-2xl border border-line bg-surface px-4 py-4 text-sm font-medium transition hover:-translate-y-0.5 hover:border-accent">
                  {label}
                </a>
              </Reveal>
            ))}
          </div>
        </section>

        <SecondBrain />
        <ThoughtsStory />
        <AiStory />
        <LibrariesStory />
        <BookStory />
        <LearningStory />
        <SearchStory />
        <KnowledgeGraph />
        <PrivacyStory />

        <section id="pricing" className="landing-section mx-auto grid w-full max-w-6xl gap-6 px-5 py-16">
          <Reveal>
            <h2 className="display text-4xl text-navy">{t.landing.pricingTitle}</h2>
            <p className="mt-3 text-muted">{t.landing.pricingBody}</p>
          </Reveal>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="panel p-8">
              <p className="text-sm text-muted">{t.landing.free}</p>
              <p className="display mt-2 text-4xl">{t.landing.freePrice}</p>
              <p className="mt-4 text-muted">{t.landing.freeBody}</p>
              <Link href="/signup" className="mt-6 inline-block">
                <Button>{t.landing.primaryCta}</Button>
              </Link>
            </div>
            <div className="panel p-8">
              <p className="text-sm text-muted">{t.landing.pro}</p>
              <p className="display mt-2 text-4xl">{t.landing.proPrice}</p>
              <p className="mt-4 text-muted">{t.landing.proBody}</p>
              <Link href="/signup" className="mt-6 inline-block">
                <Button variant="secondary">{t.nav.signup}</Button>
              </Link>
            </div>
          </div>
        </section>

        <FinalCta
          title={t.landing.finalTitle}
          body={t.landing.finalBody}
          primary={t.landing.primaryCta}
          secondary={t.landing.exploreLeo}
        />

        <section id="faq" className="landing-section mx-auto grid w-full max-w-6xl gap-4 px-5 pb-20">
          <h2 className="display text-4xl text-navy">{t.landing.faqTitle}</h2>
          {faqs.map(([question, answer], index) => (
            <button
              key={question}
              type="button"
              className="panel px-5 py-4 text-left"
              onClick={() => setOpenFaq(openFaq === index ? null : index)}
            >
              <div className="flex items-center justify-between gap-4">
                <span className="font-medium">{question}</span>
                <span className="text-muted">{openFaq === index ? "–" : "+"}</span>
              </div>
              {openFaq === index ? <p className="mt-3 text-sm leading-6 text-muted">{answer}</p> : null}
            </button>
          ))}
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-muted md:flex-row md:items-center md:justify-between">
          <Logo />
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/colors" className="hover:text-ink">{t.landing.colors}</Link>
            <p>{t.landing.footer}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
