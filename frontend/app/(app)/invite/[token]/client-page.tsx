"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { LoadError } from "@/components/sharing/shared-ui";
import { useShared } from "@/components/sharing/use-shared";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageSkeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/format";
import { isUnavailable, sharingFetch, type LibraryRole, type MemberRole, type SharedLibrary } from "@/lib/sharing";
import { fill } from "@/lib/voice";

interface InvitePreview {
  library_id: string;
  library_name: string;
  owner_name: string | null;
  role: MemberRole;
  expires_at: string;
  current_role: LibraryRole | null;
}

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const { t, locale } = useApp();
  const s = t.sharing;
  const router = useRouter();
  const path = `/api/invites/${encodeURIComponent(token)}`;
  const { data, state, retry } = useShared<InvitePreview>(path);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (state === "loading") return <PageSkeleton label={t.app.loading} />;
  if (state === "unavailable") {
    return (
      <EmptyState
        title={s.inviteInvalid}
        body={s.inviteInvalidBody}
        action={
          <Link href="/libraries" className="rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-accent-ink">
            {s.backToLibraries}
          </Link>
        }
      />
    );
  }
  if (state === "error" || !data) return <LoadError onRetry={retry} />;

  const current = data.current_role;
  const already = current === "owner" || current === "editor" || (current === "viewer" && data.role === "viewer");

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      const library = await sharingFetch<SharedLibrary>(`${path}/accept`, "POST");
      router.replace(`/libraries/${library.id}`);
    } catch (err) {
      if (isUnavailable(err)) retry();
      else setError(s.actionFailed);
      setBusy(false);
    }
  }

  return (
    <div className="panel mx-auto grid w-full max-w-lg gap-4 p-5 sm:p-7">
      <h1 className="display text-3xl">{s.inviteHeading}</h1>
      <p className="leading-7 break-words">
        {fill(s.inviteBody, { owner: data.owner_name ?? "", name: data.library_name, role: s[data.role] })}
      </p>
      <p className="text-sm text-muted">
        {data.role === "editor" ? s.editorHint : s.viewerHint} {fill(s.expiresOn, { date: formatDate(data.expires_at, locale) })}
      </p>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {already ? (
        <>
          <p className="text-sm">{s.alreadyMember}</p>
          <Link href={`/libraries/${data.library_id}`} className="rounded-full bg-accent px-4 py-2.5 text-center text-sm font-medium text-accent-ink">
            {s.openLibrary}
          </Link>
        </>
      ) : (
        <Button disabled={busy} onClick={() => void accept()}>
          {s.acceptInvite}
        </Button>
      )}
    </div>
  );
}
