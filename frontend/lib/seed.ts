import { createId, nowIso } from "@/lib/ids";
import type { Library, Note, VocabItem, LearningGoal, ActivityItem } from "@/lib/types";

export function createInbox(ownerId: string): Library {
  const stamp = nowIso();
  return {
    id: createId("lib"),
    ownerId,
    title: "Inbox",
    description: "Quick thoughts waiting to be organized.",
    icon: "inbox",
    color: "#1e4d8c",
    kind: "inbox",
    favorite: false,
    visibility: "private",
    createdAt: stamp,
    updatedAt: stamp,
    lastOpenedAt: stamp,
  };
}

export function seedWorkspace(ownerId: string, firstLibraryTitle: string) {
  const stamp = nowIso();
  const inbox = createInbox(ownerId);
  const libraries: Library[] = [
    inbox,
    lib(ownerId, firstLibraryTitle || "Personal Thoughts", "Private reflections and daily notes.", "notebook", "#1e4d8c", true),
    lib(ownerId, "Books", "Reading notes, quotes, and chapter ideas.", "book", "#3f5c4a"),
    lib(ownerId, "Islamic Knowledge", "Lessons, reminders, and study notes.", "moon", "#6b4f2a"),
    lib(ownerId, "Life Lessons", "Principles worth keeping.", "compass", "#7a3e3e"),
    lib(ownerId, "Startup Ideas", "Product thoughts and experiments.", "lightbulb", "#8a5a12"),
    lib(ownerId, "Learning Materials", "IELTS, vocabulary, and course notes.", "graduation", "#1e4d8c", false, "learning"),
    lib(ownerId, "Friends", "People, conversations, and memories.", "users", "#4d5d73"),
  ];

  const byTitle = Object.fromEntries(libraries.map((item) => [item.title, item.id]));
  const notes: Note[] = [
    note(ownerId, byTitle[firstLibraryTitle] || byTitle["Personal Thoughts"], "A book from scattered notes", "I keep returning to the idea of writing from my own notes instead of starting from a blank page.", "idea", ["writing", "book"]),
    note(ownerId, byTitle["Life Lessons"], "Keep the original", "When I rewrite an old thought, I still want the first version nearby. Context disappears faster than the sentence.", "thought", ["memory"]),
    note(ownerId, byTitle["Books"], "Readwise-style capture", "Highlight the sentence, then write why it mattered today. The second part is the one I reread.", "note", ["reading"]),
    note(ownerId, byTitle["Startup Ideas"], "Quiet capture tool", "The product should make saving a thought easier than opening a document.", "idea", ["product"]),
    note(ownerId, byTitle["Learning Materials"], "IELTS speaking cue", "Describe a useful skill you learned. Answer with one personal example, then one improvement.", "note", ["ielts", "speaking"]),
    note(ownerId, byTitle["Islamic Knowledge"], "Evening reflection", "Write one thing I understood more clearly this week, and one thing I still need to study.", "memory", ["reflection"]),
    note(ownerId, byTitle["Friends"], "Conversation with Madina", "She asked how I keep language notes. I said I want one place for words, examples, and my own sentences.", "memory", ["friends"]),
    {
      ...note(ownerId, inbox.id, "FastAPI notes later", "https://fastapi.tiangolo.com", "link", ["backend"]),
      url: "https://fastapi.tiangolo.com",
      content: "Keep this as a reference for the future LEO API.",
    },
  ];

  const vocab: VocabItem[] = [
    vocabItem(ownerId, "precise", "aniq / точный", "Give a precise example.", "writing"),
    vocabItem(ownerId, "retain", "eslab qolmoq / удерживать", "I want to retain the original wording.", "reading"),
    vocabItem(ownerId, "coherent", "izchil / связный", "The paragraph should stay coherent.", "ielts"),
  ];

  const goals: LearningGoal[] = [
    goal(ownerId, "Review 10 vocabulary cards", 1),
    goal(ownerId, "Write one IELTS Task 2 outline", 2),
    goal(ownerId, "Save three speaking answers", 4),
  ];

  const activity: ActivityItem[] = [
    { id: createId("act"), ownerId, label: "Sample workspace created", createdAt: stamp },
    { id: createId("act"), ownerId, label: "Saved a note in Life Lessons", createdAt: stamp },
  ];

  return { libraries, notes, vocab, goals, activity };
}

function lib(
  ownerId: string,
  title: string,
  description: string,
  icon: string,
  color: string,
  favorite = false,
  kind: Library["kind"] = "personal",
): Library {
  const stamp = nowIso();
  return {
    id: createId("lib"),
    ownerId,
    title,
    description,
    icon,
    color,
    kind,
    favorite,
    visibility: "private",
    createdAt: stamp,
    updatedAt: stamp,
    lastOpenedAt: stamp,
  };
}

function note(
  ownerId: string,
  libraryId: string,
  title: string,
  content: string,
  type: Note["type"],
  tags: string[],
): Note {
  const stamp = nowIso();
  return {
    id: createId("note"),
    ownerId,
    libraryId,
    title,
    content,
    type,
    tags,
    favorite: false,
    createdAt: stamp,
    updatedAt: stamp,
  };
}

function vocabItem(ownerId: string, word: string, translation: string, example: string, topic: string): VocabItem {
  return {
    id: createId("vocab"),
    ownerId,
    word,
    translation,
    example,
    topic,
    difficulty: "learning",
    nextReviewAt: nowIso(),
    createdAt: nowIso(),
  };
}

function goal(ownerId: string, title: string, days: number): LearningGoal {
  const due = new Date();
  due.setDate(due.getDate() + days);
  return { id: createId("goal"), ownerId, title, done: false, dueAt: due.toISOString() };
}
