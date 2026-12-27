"use client";

import { useApp } from "@/components/providers/app-provider";
import { LoadError, SharedLibraryCard, SharedNoteCard } from "@/components/sharing/shared-ui";
import { useShared } from "@/components/sharing/use-shared";
import { Skeleton } from "@/components/ui/skeleton";
import type { SharedLibrary, SharedNote } from "@/lib/sharing";

export function SharedLibrarySections() {
  const { t } = useApp();
  const s = t.sharing;
  const shared = useShared<SharedLibrary[]>("/api/shared/libraries");
  const saved = useShared<{ libraries: SharedLibrary[]; thoughts: SharedNote[] }>("/api/saved");

  return (
    <>
      <section className="grid gap-3" aria-labelledby="shared-with-me">
        <h2 id="shared-with-me" className="text-lg font-medium">
          {s.sharedWithMe}
        </h2>
        {shared.state === "loading" ? <Skeleton className="h-20" /> : null}
        {shared.state === "error" || shared.state === "unavailable" ? <LoadError onRetry={shared.retry} /> : null}
        {shared.state === "ready" && shared.data ? (
          shared.data.length === 0 ? (
            <p className="text-sm text-muted">{s.sharedEmpty}</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {shared.data.map((library) => (
                <SharedLibraryCard key={library.id} library={library} onChange={saved.reload} />
              ))}
            </div>
          )
        ) : null}
      </section>
      <section className="grid gap-3" aria-labelledby="saved-items">
        <h2 id="saved-items" className="text-lg font-medium">
          {s.savedTitle}
        </h2>
        {saved.state === "loading" ? <Skeleton className="h-20" /> : null}
        {saved.state === "error" || saved.state === "unavailable" ? <LoadError onRetry={saved.retry} /> : null}
        {saved.state === "ready" && saved.data ? (
          saved.data.libraries.length === 0 && saved.data.thoughts.length === 0 ? (
            <p className="text-sm text-muted">{s.savedEmpty}</p>
          ) : (
            <>
              {saved.data.libraries.length > 0 ? (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {saved.data.libraries.map((library) => (
                    <SharedLibraryCard
                      key={library.id}
                      library={library}
                      onChange={(next) => {
                        if (!next.saved) saved.reload();
                      }}
                    />
                  ))}
                </div>
              ) : null}
              {saved.data.thoughts.length > 0 ? (
                <>
                  <h3 className="text-sm font-medium text-muted">{s.savedNotes}</h3>
                  <div className="grid gap-3 md:grid-cols-2">
                    {saved.data.thoughts.map((note) => (
                      <SharedNoteCard
                        key={note.id}
                        note={note}
                        onChange={(next) => {
                          if (!next.saved) saved.reload();
                        }}
                      />
                    ))}
                  </div>
                </>
              ) : null}
            </>
          )
        ) : null}
      </section>
    </>
  );
}
