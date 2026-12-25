import Link from "next/link";

export function Logo({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-3" aria-label="LEO">
      <span className="wordmark text-[1.35rem] leading-none">LEO</span>
      {compact ? null : (
        <span className="hidden text-[10px] font-medium tracking-[0.18em] text-muted uppercase sm:inline">
          Learn. Organize. Grow.
        </span>
      )}
    </Link>
  );
}
