"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useApp } from "@/components/providers/app-provider";
import { inlineError } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Textarea } from "@/components/ui/field";
import { countLabel } from "@/lib/format";

export default function BooksPage() {
  const { t, locale, books, createBook } = useApp();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    try {
      await createBook({ title: title.trim(), description: description.trim() });
      setTitle("");
      setDescription("");
      setOpen(false);
      setError(null);
    } catch (err) {
      setError(inlineError(err, t.app.saveFailed));
    }
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="display text-4xl text-navy">{t.nav.books}</h1>
        <Button onClick={() => setOpen((value) => !value)}>{t.app.newBook}</Button>
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {open ? (
        <form className="panel grid gap-4 p-5" onSubmit={(event) => void onSubmit(event)}>
          <Field label={t.app.title}>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} required />
          </Field>
          <Field label={t.app.libraryDescription}>
            <Textarea value={description} onChange={(event) => setDescription(event.target.value)} />
          </Field>
          <div className="mobile-save-bar flex gap-2">
            <Button type="submit">{t.app.create}</Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t.app.cancel}
            </Button>
          </div>
        </form>
      ) : null}
      {books.length === 0 ? (
        <EmptyState
          title={t.app.emptyBooks}
          body={t.app.emptyBooksBody}
          action={<Button onClick={() => setOpen(true)}>{t.app.newBook}</Button>}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {books.map((book) => (
            <Link key={book.id} href={`/books/${book.id}`} className="panel p-5">
              <h2 className="font-medium">{book.title}</h2>
              <p className="mt-2 text-sm text-muted">{book.description}</p>
              <p className="mt-4 text-xs text-muted">
                {book.chapters.length} {countLabel(book.chapters.length, locale, "chapters")}
                {" · "}
                {book.chapters.filter((chapter) => chapter.content.trim()).length}/{book.chapters.length || 0} {t.app.bookProgress}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
