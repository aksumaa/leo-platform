"use client";

import { useCallback, useSyncExternalStore } from "react";

export function useWide(query = "(min-width: 1024px)") {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    [query],
  );

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export function useStill() {
  return useWide("(prefers-reduced-motion: reduce)");
}

export function useDesktopMotion() {
  return useWide("(min-width: 1024px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
}
