"use client";

import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { PreferenceControls } from "@/components/layout/preference-controls";
import { useApp } from "@/components/providers/app-provider";
import { Notice } from "@/components/ui/empty-state";

export default function ForgotPasswordPage() {
  const { t } = useApp();

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8 flex items-center justify-between">
        <Logo />
        <PreferenceControls />
      </div>
      <div className="panel grid gap-4 p-7">
        <h1 className="display text-4xl text-navy">{t.auth.forgotTitle}</h1>
        <Notice>{t.auth.notAvailableYet}</Notice>
        <Link href="/login" className="text-sm text-muted">
          {t.auth.login}
        </Link>
      </div>
    </div>
  );
}