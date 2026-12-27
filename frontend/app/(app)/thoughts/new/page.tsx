import { NoteEditor } from "@/components/notes/note-editor";
import type { NoteType } from "@/lib/types";

export const instant = false;

const TYPES: NoteType[] = ["note", "idea", "thought", "memory", "link", "document", "voice", "image"];

export default async function Page({ searchParams }: { searchParams: Promise<{ type?: string; library?: string }> }) {
  const params = await searchParams;
  const initialType = TYPES.includes(params.type as NoteType) ? (params.type as NoteType) : undefined;
  return <NoteEditor key={`${initialType ?? "note"}-${params.library ?? ""}`} initialType={initialType} initialLibraryId={params.library} />;
}
