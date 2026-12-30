"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useApp } from "@/components/providers/app-provider";
import { inlineError } from "@/lib/client";
import { SharedLibrarySections } from "@/components/sharing/library-sections";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Textarea } from "@/components/ui/field";
import { countLabel } from "@/lib/format";
import { visibilityOf } from "@/lib/sharing";

export default function LibrariesPage() {
  const { t, locale, libraries, notes, createLibrary } = useApp();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState("library");
  const [visibility, setVisibility] = useState("private");

  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    try {
      await createLibrary({ title: title.trim(), description: description.trim(), color: "#6d28d9", icon, visibility });
      setTitle("");
      setDescription("");
      setIcon("library");
      setOpen(false);
      setError(null);
    } catch (err) {
      setError(inlineError(err, t.app.saveFailed));
    }
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="display text-4xl">{t.nav.libraries}</h1>
        <Button onClick={() => setOpen((value) => !value)}>{t.app.newLibrary}</Button>
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {open ? (
        <form className="panel grid gap-4 p-5" onSubmit={(event) => void onSubmit(event)}>
          <Field label={t.app.libraryName}>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} required />
          </Field>
          <Field label={t.app.libraryDescription}>
            <Textarea value={description} onChange={(event) => setDescription(event.target.value)} />
          </Field>
          <Field label={t.app.libraryIcon}>
            <Input value={icon} onChange={(event) => setIcon(event.target.value)} />
          </Field>
          <Field label={t.sharing.visibility}>
            <select
              value={visibility}
              onChange={(event) => setVisibility(event.target.value)}
              className="w-full rounded-2xl border border-line bg-surface px-4 py-3"
            >
              <option value="private">{t.app.privateLibrary}</option>
              <option value="selected">{t.sharing.selected}</option>
              <option value="unlisted">{t.app.unlistedLibrary}</option>
            </select>
          </Field>
          <div className="mobile-save-bar flex gap-2">
            <Button type="submit">{t.app.create}</Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t.app.cancel}
            </Button>
          </div>
        </form>
      ) : null}
      {libraries.length === 0 ? (
        <EmptyState
          title={t.app.emptyLibraries}
          body={t.app.emptyLibrariesBody}
          action={<Button onClick={() => setOpen(true)}>{t.app.newLibrary}</Button>}
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
          {libraries.map((library) => {
            const count = notes.filter((note) => note.libraryId === library.id).length;
            return (
              <Link key={library.id} href={`/libraries/${library.id}`} className="panel mobile-shelf min-w-0 p-5 max-md:p-3" style={{ "--shelf": library.color } as CSSProperties}>
                <div className="flex items-center justify-between max-md:flex-col-reverse max-md:items-start max-md:gap-2">
                  <h2 className="font-medium max-md:min-w-0">{library.title}</h2>
                  <span className="h-3 w-3 rounded-full max-md:shrink-0" style={{ background: library.color }} />
                </div>
                <p className="mt-2 text-sm leading-6 text-muted max-md:line-clamp-2 max-md:empty:hidden">{library.description}</p>
                <p className="mt-4 text-xs text-muted max-md:mt-2">
                  {count} {countLabel(count, locale, "thoughts")} · {t.sharing[visibilityOf(library.visibility)]}
                </p>
              </Link>
            );
          })}
        </div>
      )}
      <SharedLibrarySections />
    </div>
  );
}
