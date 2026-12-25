import type { ReactNode } from "react";

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="panel grid place-items-center gap-3 px-6 py-16 text-center">
      <div className="h-12 w-12 rounded-2xl bg-accent-soft" />
      <h2 className="display text-2xl">{title}</h2>
      <p className="max-w-md text-sm leading-6 text-muted">{body}</p>
      {action}
    </div>
  );
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div className="grid min-h-[40vh] place-items-center text-sm text-muted">
      <div className="grid gap-3 text-center">
        <div className="mx-auto h-10 w-10 animate-pulse rounded-2xl bg-accent-soft" />
        <p>{label}</p>
      </div>
    </div>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-accent-soft px-4 py-3 text-sm leading-6 text-ink">
      {children}
    </div>
  );
}
