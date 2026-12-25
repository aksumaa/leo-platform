"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Logo } from "@/components/brand/logo";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/empty-state";
import { apiFetch } from "@/lib/client";

function ResetForm() {
  const { t } = useApp();
  const params = useSearchParams();
  const [token, setToken] = useState(params.get("token") ?? "");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await apiFetch("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });
      setMessage(t.app.resetDone);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.app.saveFailed);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10">
      <Logo />
      <form className="panel mt-8 grid gap-4 p-7" onSubmit={(event) => void onSubmit(event)}>
        <h1 className="display text-4xl text-navy">{t.app.resetTitle}</h1>
        <Field label={t.auth.password}>
          <Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required />
        </Field>
        <Field label="Token">
          <Input value={token} onChange={(event) => setToken(event.target.value)} required />
        </Field>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        {message ? <Notice>{message}</Notice> : null}
        <Button type="submit">{t.app.resetSubmit}</Button>
        <Link href="/login" className="text-sm text-muted">
          {t.auth.login}
        </Link>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetForm />
    </Suspense>
  );
}
