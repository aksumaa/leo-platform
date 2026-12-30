"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MobileShelves } from "@/components/layout/mobile-shelves";
import { NoteCard } from "@/components/notes/note-card";
import { Reveal } from "@/components/motion/reveal";
import { useApp } from "@/components/providers/app-provider";
import { MemoriesBlock, StudyBlock } from "@/components/purpose/purpose-blocks";
import { inlineError } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/empty-state";
import { DASHBOARD_WIDGETS, type DashboardWidget } from "@/lib/dashboard";
import { countLabel, greetingForHour } from "@/lib/format";

export default function DashboardPage() {
  const router = useRouter();
  const {
    t,
    user,
    locale,
    notes,
    libraries,
    books,
    vocab,
    goals,
    createNote,
    dashboard,
    updateDashboard,
  } = useApp();
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [customize, setCustomize] = useState(false);
  const visible = new Set(dashboard.visible_widgets);
  const recentNotes = [...notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4);
  const recentLibraries = [...libraries]
    .filter((library) => library.kind !== "inbox")
    .sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt))
    .slice(0, 4);
  const unfinished = books
    .map((book) => ({
      book,
      chapter: [...book.chapters].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0],
    }))
    .filter((item) => item.book.status !== "complete")
    .slice(0, 3);
  const reviewed = vocab.filter((item) => item.difficulty === "review" || item.difficulty === "known").length;
  const compact = dashboard.layout_preferences.density === "compact";
  const purpose = user?.purpose ?? "both";
  const showMemories = purpose !== "study";
  const showStudy = purpose !== "memories";

  function toggleWidget(widget: DashboardWidget) {
    const next = visible.has(widget)
      ? dashboard.visible_widgets.filter((item) => item !== widget)
      : [...dashboard.visible_widgets, widget];
    void updateDashboard({ visibleWidgets: next.length ? next : ["welcome"] });
  }

  return (
    <div className={`grid ${compact ? "gap-4" : "gap-6"}`}>
      <div className="flex justify-end">
        <Button variant="secondary" onClick={() => setCustomize((value) => !value)}>
          {t.app.customize}
        </Button>
      </div>
      {customize ? (
        <div className="panel grid gap-3 p-4">
          <p className="text-sm text-muted">{t.app.customizeBody}</p>
          <div className="flex flex-wrap gap-2">
            {DASHBOARD_WIDGETS.map((widget) => (
              <button
                key={widget}
                type="button"
                onClick={() => toggleWidget(widget)}
                className={`rounded-full px-3 py-1 text-xs ${visible.has(widget) ? "bg-accent text-white" : "bg-accent-soft"}`}
              >
                {t.app[`widget_${widget}` as keyof typeof t.app]}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button
              variant={dashboard.layout_preferences.density !== "compact" ? "primary" : "secondary"}
              onClick={() => void updateDashboard({ density: "comfortable" })}
            >
              {t.onboarding.layoutComfortable}
            </Button>
            <Button
              variant={dashboard.layout_preferences.density === "compact" ? "primary" : "secondary"}
              onClick={() => void updateDashboard({ density: "compact" })}
            >
              {t.onboarding.layoutCompact}
            </Button>
          </div>
        </div>
      ) : null}

      {visible.has("welcome") ? (
        <Reveal className="panel overflow-hidden">
          <div className="grid md:grid-cols-[1.2fr_0.8fr]">
            <div className="p-6 md:p-8">
              <p className="text-sm text-muted">{greetingForHour(new Date().getHours(), locale)}</p>
              <h1 className="display mt-1 text-4xl text-navy md:text-5xl">{user?.name}</h1>
              <p className="mt-2 text-muted">{t.app.dashboardWelcome}</p>
            </div>
            <div className="relative min-h-40 md:min-h-full">
              <Image
                src="/landing/journal-hands.jpg"
                alt="Hands writing a personal note in an open journal"
                fill
                sizes="(max-width: 768px) 100vw, 32vw"
                className="object-cover"
              />
            </div>
          </div>
        </Reveal>
      ) : null}

      {visible.has("libraries") ? <MobileShelves /> : null}

      <div className={`grid min-w-0 items-start ${compact ? "gap-4" : "gap-6"} ${showMemories && showStudy ? "xl:grid-cols-2" : ""}`}>
        {showMemories ? <MemoriesBlock /> : null}
        {showStudy ? <StudyBlock /> : null}
      </div>

      {visible.has("capture") && !showMemories ? (
        <section className="panel grid gap-3 p-4 md:grid-cols-[1fr_auto]">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t.app.capturePlaceholder}
            className="rounded-2xl border border-line bg-bg px-4 py-3 outline-none"
          />
          <Button
            disabled={saving}
            onClick={() => {
              if (!draft.trim()) return;
              setSaving(true);
              setStatus(null);
              void createNote({ content: draft.trim(), type: "thought", title: draft.trim().slice(0, 48) })
                .then(() => {
                  setDraft("");
                  setStatus(t.app.saved);
                })
                .catch((err: unknown) => setStatus(inlineError(err, t.app.saveFailed)))
                .finally(() => setSaving(false));
            }}
          >
            {saving ? t.app.saving : t.app.capture}
          </Button>
        </section>
      ) : null}
      {status ? <Notice>{status}</Notice> : null}

      <section className="grid gap-4 xl:grid-cols-2">
        {visible.has("recent") ? (
          <div className="grid gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-medium">{t.app.recentNotes}</h2>
              <Link href="/thoughts" className="text-sm text-accent">{t.app.open}</Link>
            </div>
            {recentNotes.length === 0 ? (
              <EmptyState
                title={t.app.emptyNotes}
                body={t.app.emptyNotesBody}
                action={
                  <Link href="/thoughts/new">
                    <Button>{t.app.newNote}</Button>
                  </Link>
                }
              />
            ) : (
              recentNotes.map((note) => <NoteCard key={note.id} note={note} />)
            )}
          </div>
        ) : null}
        {visible.has("libraries") ? (
          <div className={`grid gap-3 ${recentLibraries.length ? "max-lg:hidden" : ""}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-medium">{t.app.recentLibraries}</h2>
              <Link href="/libraries" className="text-sm text-accent">{t.app.open}</Link>
            </div>
            {recentLibraries.length === 0 ? (
              <EmptyState
                title={t.app.emptyLibraries}
                body={t.app.emptyLibrariesBody}
                action={
                  <Link href="/libraries">
                    <Button>{t.app.newLibrary}</Button>
                  </Link>
                }
              />
            ) : (
              recentLibraries.map((library) => {
                const count = notes.filter((note) => note.libraryId === library.id).length;
                return (
                  <Link key={library.id} href={`/libraries/${library.id}`} className="panel flex items-center justify-between p-4 transition hover:-translate-y-0.5">
                    <div>
                      <p className="font-medium">{library.title}</p>
                      <p className="text-sm text-muted">
                        {count} {countLabel(count, locale, "thoughts")}
                      </p>
                    </div>
                    <span className="grid h-10 w-10 place-items-center rounded-2xl text-xs text-white" style={{ background: library.color }}>
                      {library.title.slice(0, 1)}
                    </span>
                  </Link>
                );
              })
            )}
          </div>
        ) : null}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        {visible.has("continue") ? (
          <div className="panel p-5">
            <h2 className="font-medium">{t.app.continueWriting}</h2>
            {unfinished.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title={t.app.emptyBooks}
                  body={t.app.emptyBooksBody}
                  action={
                    <Link href="/books">
                      <Button>{t.app.newBook}</Button>
                    </Link>
                  }
                />
              </div>
            ) : (
              <div className="mt-4 grid gap-3">
                {unfinished.map(({ book, chapter }) => (
                  <Link key={book.id} href={`/books/${book.id}`} className="rounded-2xl bg-accent-soft px-4 py-3">
                    <p className="font-medium">{book.title}</p>
                    <p className="mt-1 text-sm text-muted">{chapter?.title ?? t.app.emptyChapters}</p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        ) : null}
        {visible.has("learning") ? (
          <div className="panel p-5">
            <h2 className="font-medium">{t.app.learningProgress}</h2>
            {vocab.length === 0 && goals.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title={t.app.emptyLearning}
                  body={t.app.emptyLearningBody}
                  action={
                    <Link href="/learning">
                      <Button>{t.nav.learningSpace}</Button>
                    </Link>
                  }
                />
              </div>
            ) : (
              <>
                <p className="display mt-3 text-3xl">{reviewed}/{vocab.length || 0}</p>
                <p className="mt-1 text-sm text-muted">{t.app.vocabulary}</p>
                <div className="mt-4 grid gap-2">
                  {goals.filter((goal) => !goal.done).slice(0, 3).map((goal) => (
                    <p key={goal.id} className="text-sm">{goal.title}</p>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : null}
      </section>

      {visible.has("assistant") && !showStudy ? (
        <section className="panel p-5">
          <h2 className="font-medium">{t.app.assistantShortcut}</h2>
          <p className="mt-2 text-sm text-muted">{t.app.assistantUnavailable}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {[t.app.aiAskRecent, t.app.aiAskSummary, t.app.aiAskOrganize, t.app.aiAskLearn].map((question) => (
              <button
                key={question}
                type="button"
                className="rounded-full border border-line px-3 py-1.5 text-sm"
                onClick={() => router.push(`/assistant?q=${encodeURIComponent(question)}`)}
              >
                {question}
              </button>
            ))}
          </div>
          <Link href="/assistant" className="mt-4 inline-block">
            <Button>{t.app.open}</Button>
          </Link>
        </section>
      ) : null}
    </div>
  );
}
