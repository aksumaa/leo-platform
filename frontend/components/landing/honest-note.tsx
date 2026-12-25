export function HonestNote({ children }: { children: string }) {
  return (
    <p className="mt-5 max-w-xl rounded-2xl border border-line bg-surface/80 px-4 py-3 text-sm leading-6 text-muted">
      {children}
    </p>
  );
}
