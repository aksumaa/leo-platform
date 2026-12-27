"use client";

import type { SyntheticEvent } from "react";

/** MediaRecorder WebM files omit their duration; seeking to the end lets the browser compute it. */
function resolveDuration(event: SyntheticEvent<HTMLAudioElement>) {
  const audio = event.currentTarget;
  if (audio.duration !== Infinity) return;
  const restore = () => {
    audio.removeEventListener("durationchange", restore);
    audio.currentTime = 0;
  };
  audio.addEventListener("durationchange", restore);
  audio.currentTime = 1e7;
}

export function AudioPlayer({ src, label }: { src: string; label: string }) {
  return (
    <audio
      controls
      preload="metadata"
      src={src}
      aria-label={label}
      className="w-full"
      onLoadedMetadata={resolveDuration}
    />
  );
}
