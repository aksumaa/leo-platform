"use client";

import { useReportError } from "@/components/providers/error-reporter";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useReportError(error);
  return (
    <div className="grid min-h-screen place-items-center px-5">
      <div className="max-w-md text-center">
        <h1 className="display text-3xl text-navy">Something went wrong</h1>
        <p className="mt-3 text-sm leading-6 text-muted">{error.message || "LEO could not load this screen."}</p>
        <div className="mt-6">
          <Button onClick={reset}>Try again</Button>
        </div>
      </div>
    </div>
  );
}
