"use client";

import { useReportError } from "@/components/providers/error-reporter";
import { Button } from "@/components/ui/button";

export default function WorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useReportError(error);
  return (
    <div className="grid min-h-[40vh] place-items-center">
      <div className="max-w-md text-center">
        <h1 className="display text-3xl text-navy">This page could not load</h1>
        <p className="mt-3 text-sm leading-6 text-muted">{error.message || "Try again, or return to Home."}</p>
        <div className="mt-6">
          <Button onClick={reset}>Try again</Button>
        </div>
      </div>
    </div>
  );
}
