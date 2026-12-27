"use client";

import { GraduationCap, Heart, Layers } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import type { Purpose } from "@/lib/types";

const OPTIONS = [
  { value: "memories", Icon: Heart },
  { value: "study", Icon: GraduationCap },
  { value: "both", Icon: Layers },
] as const;

export function PurposeChoice({
  value,
  onChange,
  disabled = false,
  labelledBy,
}: {
  value: Purpose;
  onChange: (next: Purpose) => void;
  disabled?: boolean;
  labelledBy: string;
}) {
  const { t } = useApp();
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid gap-2">
      {OPTIONS.map(({ value: option, Icon }) => {
        const active = value === option;
        return (
          <label
            key={option}
            className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${
              active ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-accent"
            } ${disabled ? "cursor-wait opacity-70" : ""}`}
          >
            <input
              type="radio"
              name={labelledBy}
              value={option}
              checked={active}
              disabled={disabled}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${active ? "bg-accent text-accent-ink" : "bg-accent-soft text-accent"}`}>
              <Icon size={18} aria-hidden="true" />
            </span>
            <span className="grid min-w-0 gap-1">
              <span className="font-medium">{t.purpose[option]}</span>
              <span className="text-sm leading-6 text-muted">{t.purpose[`${option}Body`]}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
