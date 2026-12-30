"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/monitoring";

export function ErrorReporter() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      // Cross-origin scripts report no error object.
      if (event.error) reportError(event.error);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      if (event.reason instanceof Error) reportError(event.reason);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}

export function useReportError(error: Error): void {
  useEffect(() => reportError(error), [error]);
}
