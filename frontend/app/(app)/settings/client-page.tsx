"use client";

import { useState, type FormEvent } from "react";
import { PreferenceControls } from "@/components/layout/preference-controls";
import { LegalLinks } from "@/components/legal/legal-links";
import { useApp } from "@/components/providers/app-provider";
import { AddCredentials } from "@/components/settings/add-credentials";
import { PurposeSetting } from "@/components/settings/purpose-setting";
import { TelegramConnection } from "@/components/settings/telegram-connection";
import { inlineError } from "@/lib/client";
import { AccountSecuritySettings } from "@/components/settings/account-security";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/empty-state";
import { Field, Input } from "@/components/ui/field";

export default function SettingsPage() {
  const { t, user, updateProfile } = useApp();
  const [name, setName] = useState(user?.name ?? "");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setStatus(null);
    try {
      await updateProfile({ name: name.trim() });
      setStatus(t.app.saved);
    } catch (err) {
      setError(inlineError(err, t.app.saveFailed));
    }
  }

  return (
    <div className="mx-auto grid max-w-2xl gap-5">
      <h1 className="display text-4xl">{t.nav.settings}</h1>
      <form className="panel grid gap-3 p-5" onSubmit={(event) => void onSubmit(event)}>
        <p className="text-sm text-muted">{t.app.profile}</p>
        <Field label={t.auth.fullName}>
          <Input value={name} onChange={(event) => setName(event.target.value)} required />
        </Field>
        <p className="text-sm text-muted">{user?.email || t.miniApp.noEmail}</p>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        {status ? <Notice>{status}</Notice> : null}
        <Button type="submit" className="mobile-save-button">{t.app.saveProfile}</Button>
      </form>
      <div className="panel grid gap-3 p-5">
        <p className="text-sm text-muted">
          {t.app.theme} / {t.app.language}
        </p>
        <PreferenceControls />
      </div>
      <PurposeSetting />
      <AddCredentials />
      <TelegramConnection />
      <Notice>{t.app.remotePending}</Notice>
      <div className="panel grid gap-2 p-5 text-sm text-muted">
        <p>{t.app.localMode}</p>
        <p>{t.app.settingsHelp}</p>
      </div>
      <AccountSecuritySettings />
      <LegalLinks />
    </div>
  );
}
