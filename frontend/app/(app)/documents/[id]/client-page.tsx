"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { apiBlob, apiFetch, isRequestTimeout } from "@/lib/client";

interface DocumentDetail {
  id: string;
  title: string;
  original_filename: string;
  file_type: string;
  extracted_text: string | null;
}

export default function DocumentPage() {
  const params = useParams<{ id: string }>();
  const { t } = useApp();
  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void apiFetch<DocumentDetail>(`/api/documents/${params.id}`, { timeoutHandling: "local" })
        .then(setDocument)
        .catch((err: unknown) => {
          setTimedOut(isRequestTimeout(err));
          setError(err instanceof Error ? err.message : t.app.saveFailed);
        });
    }, 0);
    return () => window.clearTimeout(handle);
  }, [params.id, t.app.saveFailed, attempt]);

  if (error) {
    return (
      <EmptyState
        title={t.app.documentTitle}
        body={timedOut ? t.app.requestTimeout : error}
        action={
          timedOut ? (
            <Button
              onClick={() => {
                setError(null);
                setTimedOut(false);
                setAttempt((value) => value + 1);
              }}
            >
              {t.app.retry}
            </Button>
          ) : undefined
        }
      />
    );
  }
  if (!document) return <EmptyState title={t.app.documentTitle} body={t.app.loading} />;

  return (
    <div className="grid gap-4">
      <h1 className="display text-4xl">{document.title}</h1>
      <p className="text-sm text-muted">{document.original_filename}</p>
      <Button
        variant="secondary"
        onClick={() => {
          void apiBlob(`/api/documents/${document.id}/file`).then((blob) => {
            const url = URL.createObjectURL(blob);
            window.open(url, "_blank", "noopener,noreferrer");
          });
        }}
      >
        {t.app.openFile}
      </Button>
      <div className="panel whitespace-pre-wrap p-5 text-sm leading-7">{document.extracted_text || t.app.emptyDocuments}</div>
    </div>
  );
}
