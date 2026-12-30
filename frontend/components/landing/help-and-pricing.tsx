"use client";

import Link from "next/link";
import { Check, Library, Mic, Search, Sparkles } from "lucide-react";
import { Rise, Section, SectionIntro, TiltCard } from "@/components/landing/section";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { landingExtra } from "@/locales/landing-extra";

const icons = [Mic, Library, Search, Sparkles];

export function HelpSection() {
  const { locale } = useApp();
  const x = landingExtra[locale];
  return (
    <Section id="help" split={false}>
      <SectionIntro title={x.helpTitle} body={x.helpBody} />
      <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {x.help.map((item, index) => {
          const Icon = icons[index];
          return (
            <li key={index} className="min-w-0">
              <Rise delay={index * 0.05} className="h-full">
                <TiltCard className="panel h-full p-5">
                  <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 font-semibold text-ink">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted">{item.body}</p>
                </TiltCard>
              </Rise>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

export function PricingSection() {
  const { t, locale } = useApp();
  const x = landingExtra[locale];
  const plans = [
    { id: "free", name: t.landing.free, items: x.free },
    { id: "pro", name: t.landing.pro, items: x.pro },
  ];
  return (
    <Section id="pricing" split={false}>
      <SectionIntro title={x.pricingTitle} body={x.pricingBody} />
      <div className="grid gap-4 md:grid-cols-2">
        {plans.map((plan, index) => (
          <Rise key={plan.id} delay={index * 0.08}>
            <TiltCard className="panel flex h-full flex-col p-6 sm:p-8">
              <div data-plan={plan.id} className="flex flex-1 flex-col">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="display text-4xl text-ink">{plan.name}</h3>
                  <span className="rounded-full bg-accent-soft px-3 py-1 text-sm font-semibold text-accent">{x.soon}</span>
                </div>
                <ul className="mt-5 grid gap-2.5 text-muted">
                  {plan.items.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check size={16} className="mt-1 shrink-0 text-accent" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-6">
                  {plan.id === "free" ? (
                    <Link href="/signup" className="inline-block">
                      <Button>{t.landing.primaryCta}</Button>
                    </Link>
                  ) : (
                    <p className="text-sm text-muted">{x.proNote}</p>
                  )}
                </div>
              </div>
            </TiltCard>
          </Rise>
        ))}
      </div>
    </Section>
  );
}
