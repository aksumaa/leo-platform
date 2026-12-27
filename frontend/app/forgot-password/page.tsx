"use client";

import Link from "next/link";
import { PublicHeader } from "@/components/layout/public-header";
import { useApp } from "@/components/providers/app-provider";
import { Notice } from "@/components/ui/empty-state";

export default function ForgotPasswordPage() {
  const { t } = useApp();

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10 max-md:justify-start max-md:px-4 max-md:py-4">
      <PublicHeader />
      <div className="panel grid gap-4 p-7 max-md:p-5">
        <h1 className="display text-4xl text-navy">{t.auth.forgotTitle}</h1>
        <Notice>{t.auth.notAvailableYet}</Notice>
        <Link href="/login" className="text-sm text-muted">
          {t.auth.login}
        </Link>
      </div>
    </div>
  );
}