"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

interface ConfirmRequest {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  resolve: (value: boolean) => void;
}

let pending: ConfirmRequest | null = null;
const listeners = new Set<(value: ConfirmRequest | null) => void>();

function emit() {
  listeners.forEach((listener) => listener(pending));
}

export function confirmAction(input: {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
}): Promise<boolean> {
  return new Promise((resolve) => {
    pending = { ...input, resolve };
    emit();
  });
}

export function ConfirmHost() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);

  useEffect(() => {
    listeners.add(setRequest);
    return () => {
      listeners.delete(setRequest);
    };
  }, []);

  if (!request) return null;

  function close(value: boolean) {
    request?.resolve(value);
    pending = null;
    emit();
  }

  return (
    <div className="mobile-sheet-overlay fixed inset-0 z-50 grid place-items-center bg-[color-mix(in_srgb,var(--navy)_28%,transparent)] px-4" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="mobile-sheet w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-[var(--shadow)]"
      >
        <h2 id="confirm-title" className="display text-2xl text-navy">
          {request.title}
        </h2>
        <p className="mt-3 text-sm leading-6 text-muted">{request.body}</p>
        <div className="mobile-sheet-actions mt-6 flex justify-end gap-2">
          <span className="contents" data-close-host="">
            <Button variant="ghost" onClick={() => close(false)}>
              {request.cancelLabel}
            </Button>
          </span>
          <Button variant="danger" onClick={() => close(true)}>
            {request.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
