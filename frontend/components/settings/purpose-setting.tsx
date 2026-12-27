"use client";

import { useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { PurposeChoice } from "@/components/purpose/purpose-choice";
import { Notice } from "@/components/ui/empty-state";
import type { Purpose } from "@/lib/types";

export function PurposeSetting() {
  const { t, user, updateProfile } = useApp();
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function change(next: Purpose) {
    setSaving(true);
    setStatus(null);
    setError(null);
    try {
      await updateProfile({ purpose: next });
      setStatus(t.app.saved);
    } catch {
      setError(t.app.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel grid gap-3 p-4 sm:p-5" data-testid="purpose-setting">
      <h2 id="purpose-setting-title" className="font-medium">
        {t.purpose.settingsTitle}
      </h2>
      <p className="text-sm leading-6 text-muted">{t.purpose.settingsBody}</p>
      <PurposeChoice value={user?.purpose ?? "both"} onChange={(next) => void change(next)} disabled={saving} labelledBy="purpose-setting-title" />
      {status ? <Notice>{status}</Notice> : null}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </section>
  );
}
