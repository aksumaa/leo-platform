"use client";

import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { MobileMenu } from "@/components/layout/mobile-drawer";
import { PreferenceControls } from "@/components/layout/preference-controls";
import { useApp } from "@/components/providers/app-provider";

export function PublicHeader({ mode }: { mode?: "login" | "signup" }) {
  const { t } = useApp();

  return (
    <div className="mb-8 flex items-center justify-between max-md:mb-4">
      <Logo />
      <div className="contents max-lg:hidden">
        <PreferenceControls />
      </div>
      <MobileMenu brand={<Logo compact />}>
        <nav aria-label={t.landing.mainNav} className="grid gap-1">
          <Link href="/" className="flex min-h-11 items-center rounded-xl px-3 hover:bg-accent-soft">
            {t.auth.backHome}
          </Link>
          {mode !== "login" ? (
            <Link href="/login" className="flex min-h-11 items-center rounded-xl px-3 hover:bg-accent-soft">
              {t.nav.login}
            </Link>
          ) : null}
          {mode !== "signup" ? (
            <Link href="/signup" className="flex min-h-11 items-center rounded-xl px-3 hover:bg-accent-soft">
              {t.nav.signup}
            </Link>
          ) : null}
        </nav>
        <div className="border-t border-line pt-4">
          <PreferenceControls />
        </div>
      </MobileMenu>
    </div>
  );
}
