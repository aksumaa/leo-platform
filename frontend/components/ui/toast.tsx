"use client";

import { useEffect, useState } from "react";

type ToastTone = "default" | "danger";

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
}

let nextId = 1;
const listeners = new Set<(items: ToastItem[]) => void>();
let current: ToastItem[] = [];

function emit() {
  listeners.forEach((listener) => listener(current));
}

export function toast(
  message: string,
  options?: { tone?: ToastTone; actionLabel?: string; onAction?: () => void; duration?: number },
) {
  const item: ToastItem = {
    id: nextId++,
    message,
    tone: options?.tone ?? "default",
    actionLabel: options?.actionLabel,
    onAction: options?.onAction,
  };
  current = [...current, item].slice(-4);
  emit();
  window.setTimeout(() => {
    current = current.filter((entry) => entry.id !== item.id);
    emit();
  }, options?.duration ?? 4200);
}

export function ToastViewport() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    listeners.add(setItems);
    return () => {
      listeners.delete(setItems);
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="pointer-events-none mobile-toast fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4" aria-live="polite">
      {items.map((item) => (
        <div
          key={item.id}
          className={`pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3 text-sm shadow-[var(--shadow)] ${
            item.tone === "danger" ? "bg-surface text-danger" : "bg-surface text-ink"
          }`}
        >
          <p>{item.message}</p>
          {item.actionLabel && item.onAction ? (
            <button
              type="button"
              className="shrink-0 font-medium text-accent"
              onClick={() => {
                item.onAction?.();
                current = current.filter((entry) => entry.id !== item.id);
                emit();
              }}
            >
              {item.actionLabel}
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
