"use client";

import { useState, type FormEvent } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { ApiError, isRequestTimeout } from "@/lib/client";

/** Lets a Telegram-only account add an email and password for the website. */
export function AddCredentials() {
  const { t, user, addCredentials } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user || user.email) return null;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return setError(t.auth.emailInvalid);
    if (password.length < 8) return setError(t.auth.passwordShort);
    if (password !== confirm) return setError(t.auth.passwordMismatch);
    setBusy(true);
    try {
      await addCredentials(address, password);
      toast(t.miniApp.credentialsSaved);
    } catch (err) {
      if (isRequestTimeout(err)) setError(t.app.requestTimeout);
      else if (!(err instanceof ApiError)) setError(t.app.requestFailed);
      else if (err.status === 409) setError(t.auth.exists);
      else if (err.status === 422) setError(t.auth.emailInvalid);
      else setError(t.app.saveFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel grid gap-3 p-5" data-testid="add-credentials" noValidate onSubmit={(event) => void onSubmit(event)}>
      <p className="text-sm text-muted">{t.miniApp.credentialsTitle}</p>
      <p className="text-sm text-muted">{t.miniApp.credentialsBody}</p>
      <Field label={t.auth.email}>
        <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
      </Field>
      <Field label={t.auth.password}>
        <Input type="password" value={password} maxLength={128} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" required />
      </Field>
      <Field label={t.auth.confirmPassword}>
        <Input type="password" value={confirm} maxLength={128} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" required />
      </Field>
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={busy}>
        {busy ? t.app.saving : t.miniApp.credentialsSubmit}
      </Button>
    </form>
  );
}
