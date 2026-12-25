"use client";

import Link from "next/link";
import { useApp } from "@/components/providers/app-provider";
import { EmptyState } from "@/components/ui/empty-state";
import { formatRelative } from "@/lib/format";

export default function RecentPage() {
  const { t, locale, dashboard } = useApp();

  return (
    <div className="grid gap-6">
      <h1 className="display text-4xl text-navy">{t.nav.recent}</h1>
      {dashboard.recent_views.length === 0 ? (
        <EmptyState title={t.app.emptyRecent} body={t.app.emptyRecentBody} />
      ) : (
        <div className="grid gap-3">
          {dashboard.recent_views.map((item) => (
            <Link key={`${item.href}-${item.at}`} href={item.href} className="panel flex items-center justify-between p-4">
              <div>
                <p className="font-medium">{item.title}</p>
                <p className="text-sm text-muted">{item.kind}</p>
              </div>
              <span className="text-xs text-muted">{formatRelative(item.at, locale)}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
