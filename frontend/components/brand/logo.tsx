import Image from "next/image";
import Link from "next/link";

export function Logo({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2" aria-label="LEO">
      <Image src="/leo-logo/logo-mark-sm.png" alt="" width={36} height={36} unoptimized className="leo-mark size-9 shrink-0" />
      <span className={`wordmark text-[1.35rem] leading-none ${compact ? "lg:hidden" : ""}`}>LEO</span>
      {compact ? null : (
        <span className="ml-1 hidden text-[10px] font-medium tracking-[0.18em] text-muted uppercase sm:inline">
          Learn. Organize. Grow.
        </span>
      )}
    </Link>
  );
}
