"use client";

import { useCallback, useEffect, useState } from "react";
import { isUnavailable, sharingFetch } from "@/lib/sharing";

export type LoadState = "loading" | "ready" | "error" | "unavailable";

export function useShared<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    sharingFetch<T>(path)
      .then((value) => {
        if (!active) return;
        setData(value);
        setState("ready");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setData(null);
        setState(isUnavailable(error) ? "unavailable" : "error");
      });
    return () => {
      active = false;
    };
  }, [path, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  const retry = useCallback(() => {
    setState("loading");
    setAttempt((value) => value + 1);
  }, []);

  return { data, setData, state, reload, retry };
}
