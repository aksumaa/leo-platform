"use client";

import { useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { LoadError } from "@/components/sharing/shared-ui";
import { Button } from "@/components/ui/button";

export function LoadMoreNotes() {
  const { t, hasMoreNotes, loadMoreNotes } = useApp();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!hasMoreNotes) return null;

  async function load() {
    setBusy(true);
    setFailed(false);
    try {
      await loadMoreNotes();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (failed) return <LoadError onRetry={() => void load()} />;
  return (
    <div className="flex justify-center">
      <Button variant="secondary" disabled={busy} onClick={() => void load()}>
        {busy ? t.app.loading : t.sharing.loadMore}
      </Button>
    </div>
  );
}
