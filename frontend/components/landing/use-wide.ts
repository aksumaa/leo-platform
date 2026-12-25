"use client";

import { useLayoutEffect, useState } from "react";

export function useWide(query = "(min-width: 1024px)") {
  const [wide, setWide] = useState(false);

  useLayoutEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setWide(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);

  return wide;
}
