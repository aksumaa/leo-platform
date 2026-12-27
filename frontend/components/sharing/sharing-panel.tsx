"use client";

import { Copy, Download, Send } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { LoadError } from "@/components/sharing/shared-ui";
import { useShared } from "@/components/sharing/use-shared";
import { Button } from "@/components/ui/button";
import { confirmAction } from "@/components/ui/confirm";
import { Notice } from "@/components/ui/empty-state";
import { Field, Input, Select } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { apiBlob } from "@/lib/client";
import { formatDate, formatRelative } from "@/lib/format";
import { sharingFetch, visibilityOf, type Invite, type LibraryContents, type MemberRole, type SharingState, type Visibility } from "@/lib/sharing";
import type { Library } from "@/lib/types";
import { fill } from "@/lib/voice";

const EXPIRY = [
  { hours: 24, key: "oneDay" },
  { hours: 168, key: "sevenDays" },
  { hours: 720, key: "thirtyDays" },
] as const;

export function SharingPanel({ library }: { library: Library }) {
  const { t, locale, openLibrary } = useApp();
  const s = t.sharing;
  const { data, state, reload, retry } = useShared<SharingState>(`/api/libraries/${library.id}/sharing`);
  const [role, setRole] = useState<MemberRole>("viewer");
  const [hours, setHours] = useState(168);
  const [link, setLink] = useState<{ id: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<LibraryContents | null>(null);
  const visibility = visibilityOf(library.visibility);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      reload();
    } catch {
      setError(s.actionFailed);
    } finally {
      setBusy(false);
    }
  }

  async function setVisibility(next: Visibility, confirmed = false) {
    await run(async () => {
      await sharingFetch(`/api/libraries/${library.id}`, "PUT", { visibility: next, confirm_public: confirmed });
      if (next === "private" || next === "unlisted") setLink(null);
      await openLibrary(library.id);
    });
  }

  async function chooseVisibility(next: Visibility) {
    if (next === visibility) return;
    if (next !== "public") {
      await setVisibility(next);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setPreview(await sharingFetch<LibraryContents>(`/api/libraries/${library.id}/contents`));
    } catch {
      setError(s.actionFailed);
    } finally {
      setBusy(false);
    }
  }

  async function createInvite() {
    await run(async () => {
      const invite = await sharingFetch<Invite & { path: string }>(`/api/libraries/${library.id}/invites`, "POST", {
        role,
        expires_in_hours: hours,
      });
      setLink({ id: invite.id, url: `${window.location.origin}${invite.path}` });
      setCopied(false);
      await openLibrary(library.id);
    });
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      setError(s.actionFailed);
    }
  }

  async function confirmed(body: string, label: string) {
    return confirmAction({ title: label, body, confirmLabel: label, cancelLabel: t.app.cancel });
  }

  async function exportLibrary() {
    try {
      const blob = await apiBlob(`/api/libraries/${library.id}/export`, { timeoutHandling: "local" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${library.title}.md`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError(s.actionFailed);
    }
  }

  const options: Visibility[] = visibility === "unlisted" ? ["private", "unlisted", "selected", "public"] : ["private", "selected", "public"];
  const telegram = link
    ? `https://t.me/share/url?url=${encodeURIComponent(link.url)}&text=${encodeURIComponent(fill(s.telegramText, { name: library.title }))}`
    : "";

  return (
    <section id="sharing" className="panel grid min-w-0 gap-5 p-4 sm:p-5" aria-labelledby="sharing-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="sharing-title" className="font-medium">
          {s.sharing}
        </h2>
        <Button variant="ghost" onClick={() => void exportLibrary()}>
          <Download size={16} aria-hidden="true" />
          {s.exportLibrary}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}

      <fieldset className="grid gap-2" disabled={busy}>
        <legend className="mb-2 text-sm text-muted">{s.visibility}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {options.map((option) => (
            <label
              key={option}
              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 text-sm ${visibility === option ? "border-accent bg-accent-soft" : "border-line"}`}
            >
              <input
                type="radio"
                name={`visibility-${library.id}`}
                className="mt-1"
                checked={visibility === option}
                onChange={() => void chooseVisibility(option)}
              />
              <span className="grid gap-1">
                <span className="font-medium">{s[option]}</span>
                <span className="text-xs leading-5 text-muted">{s[`${option}Hint`]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-3 border-t border-line pt-4">
        <h3 className="text-sm font-medium">{s.inviteTitle}</h3>
        <p className="text-sm leading-6 text-muted">
          {s.inviteHint}
          {visibility === "private" || visibility === "unlisted" ? ` ${s.inviteMakesSelected}` : ""}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={s.role}>
            <Select value={role} onChange={(event) => setRole(event.target.value as MemberRole)}>
              <option value="viewer">{s.viewer}</option>
              <option value="editor">{s.editor}</option>
            </Select>
          </Field>
          <Field label={s.expires}>
            <Select value={hours} onChange={(event) => setHours(Number(event.target.value))}>
              {EXPIRY.map((item) => (
                <option key={item.hours} value={item.hours}>
                  {s[item.key]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <p className="text-xs text-muted">{role === "editor" ? s.editorHint : s.viewerHint}</p>
        <Button className="w-full sm:w-fit" disabled={busy} onClick={() => void createInvite()}>
          {s.createInvite}
        </Button>
        {link ? (
          <div className="grid min-w-0 gap-3">
            <Notice>{s.inviteReady}</Notice>
            <Input readOnly value={link.url} aria-label={s.inviteTitle} onFocus={(event) => event.target.select()} />
            <div className="grid gap-2 sm:flex sm:flex-wrap">
              <Button variant="secondary" onClick={() => void copy()}>
                <Copy size={16} aria-hidden="true" />
                {copied ? s.copied : s.copyLink}
              </Button>
              <a
                href={telegram}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-accent-soft px-4 py-2.5 text-sm font-medium text-ink hover:brightness-95"
              >
                <Send size={16} aria-hidden="true" />
                {s.shareTelegram}
              </a>
            </div>
          </div>
        ) : null}
      </div>

      {state === "loading" ? <Skeleton className="h-24" /> : null}
      {state === "error" || state === "unavailable" ? <LoadError onRetry={retry} /> : null}
      {state === "ready" && data ? (
        <>
          <div className="grid gap-2">
            <h3 className="text-sm font-medium">{s.activeInvites}</h3>
            {data.invites.length === 0 ? <p className="text-sm text-muted">{s.noInvites}</p> : null}
            {data.invites.map((invite) => (
              <div key={invite.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line px-3 py-2 text-sm">
                <span className={link?.id === invite.id ? "font-medium text-accent" : ""}>
                  {s[invite.role]} ·{" "}
                  <span className="text-muted">
                    {formatRelative(invite.created_at, locale)} · {fill(s.expiresOn, { date: formatDate(invite.expires_at, locale) })}
                  </span>
                </span>
                <Button
                  variant="danger"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await sharingFetch(`/api/libraries/${library.id}/invites/${invite.id}`, "DELETE");
                      if (link?.id === invite.id) setLink(null);
                    })
                  }
                >
                  {s.revoke}
                </Button>
              </div>
            ))}
          </div>

          <div className="grid gap-2 border-t border-line pt-4">
            <h3 className="text-sm font-medium">{s.members}</h3>
            {data.members.length === 0 ? <p className="text-sm text-muted">{s.noMembers}</p> : null}
            {data.members.map((member) => (
              <div key={member.user_id} className="grid gap-2 rounded-2xl border border-line p-3 sm:flex sm:items-center sm:justify-between">
                <span className="min-w-0 text-sm font-medium break-words">{member.name}</span>
                <div className="flex flex-wrap items-center gap-1">
                  <select
                    aria-label={`${s.role}: ${member.name}`}
                    value={member.role}
                    disabled={busy}
                    onChange={(event) => {
                      const next = event.target.value;
                      void run(() => sharingFetch(`/api/libraries/${library.id}/members/${member.user_id}`, "PUT", { role: next }));
                    }}
                    className="rounded-full border border-line bg-bg-elevated px-3 py-2 text-sm text-ink"
                  >
                    <option value="viewer">{s.viewer}</option>
                    <option value="editor">{s.editor}</option>
                  </select>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() =>
                      void confirmed(fill(s.removeConfirm, { name: member.name }), s.remove).then((ok) => {
                        if (ok) void run(() => sharingFetch(`/api/libraries/${library.id}/members/${member.user_id}`, "DELETE"));
                      })
                    }
                  >
                    {s.remove}
                  </Button>
                  <Button
                    variant="danger"
                    disabled={busy}
                    onClick={() =>
                      void confirmed(fill(s.blockConfirm, { name: member.name }), s.block).then((ok) => {
                        if (ok) void run(() => sharingFetch(`/api/libraries/${library.id}/members/${member.user_id}/block`, "POST"));
                      })
                    }
                  >
                    {s.block}
                  </Button>
                </div>
              </div>
            ))}
            {data.blocked.length > 0 ? (
              <div className="mt-2 grid gap-2">
                <h3 className="text-sm font-medium">{s.blocked}</h3>
                {data.blocked.map((person) => (
                  <div key={person.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line px-3 py-2 text-sm">
                    <span className="min-w-0 break-words">{person.name}</span>
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => void run(() => sharingFetch(`/api/libraries/${library.id}/blocks/${person.user_id}`, "DELETE"))}
                    >
                      {s.unblock}
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </>
      ) : null}

      {preview ? (
        <div className="mobile-sheet-overlay fixed inset-0 z-50 grid place-items-center bg-[color-mix(in_srgb,var(--navy)_28%,transparent)] px-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="public-confirm-title"
            className="mobile-sheet max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow)] sm:p-6"
          >
            <h2 id="public-confirm-title" className="display text-2xl text-navy">
              {s.publicConfirmTitle}
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted">{s.publicConfirmBody}</p>
            <ul className="mt-3 grid list-disc gap-2 pl-5 text-sm leading-6">
              <li>{s.publicItemDetails}</li>
              <li>{fill(s.publicItemNotes, { count: preview.library.note_count })}</li>
              <li>{fill(s.publicItemFiles, { count: preview.documents.length })}</li>
              <li>{s.publicItemFuture}</li>
            </ul>
            <div className="mobile-sheet-actions mt-6 grid gap-2 sm:flex sm:justify-end" data-close-host="">
              <Button variant="ghost" onClick={() => setPreview(null)}>
                {t.app.cancel}
              </Button>
              <Button
                disabled={busy}
                onClick={() => {
                  setPreview(null);
                  void setVisibility("public", true);
                }}
              >
                {s.publicConfirm}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
