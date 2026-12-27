export type Locale = "en" | "ru" | "uz";
export type Theme = "light" | "dark";
export type Purpose = "memories" | "study" | "both";

export type NoteType =
  | "note"
  | "idea"
  | "thought"
  | "memory"
  | "link"
  | "document"
  | "voice"
  | "image";

export type LibraryKind = "personal" | "learning" | "inbox";

export interface User {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: string;
  onboardingComplete: boolean;
}

export interface Library {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  icon: string;
  color: string;
  kind: LibraryKind;
  favorite: boolean;
  visibility: string;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string;
}

export interface Note {
  id: string;
  ownerId: string;
  libraryId: string;
  collectionId?: string;
  documentId?: string;
  title: string;
  content: string;
  type: NoteType;
  tags: string[];
  url?: string;
  fileName?: string;
  fileDataUrl?: string;
  mimeType?: string;
  detectedLanguage?: string;
  sourceFilename?: string;
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Collection {
  id: string;
  libraryId: string;
  name: string;
  description: string;
  createdAt: string;
}

export interface DocumentItem {
  id: string;
  libraryId: string | null;
  collectionId: string | null;
  title: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  extractedText: string | null;
  createdAt: string;
}

export interface Chapter {
  id: string;
  bookId: string;
  title: string;
  content: string;
  position: number;
  updatedAt: string;
}

export interface BookMaterial {
  id: string;
  bookId: string;
  thoughtId: string | null;
  documentId: string | null;
}

export interface Book {
  id: string;
  title: string;
  description: string;
  coverUrl: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  chapters: Chapter[];
  materials: BookMaterial[];
}

export interface VocabItem {
  id: string;
  ownerId: string;
  word: string;
  translation: string;
  example: string;
  topic: string;
  difficulty: "new" | "learning" | "review" | "known";
  nextReviewAt: string;
  createdAt: string;
}

export interface LearningGoal {
  id: string;
  ownerId: string;
  title: string;
  done: boolean;
  dueAt: string;
}

export interface ActivityItem {
  id: string;
  ownerId: string;
  label: string;
  createdAt: string;
}

export interface Preferences {
  theme: Theme;
  locale: Locale;
}

export interface Workspace {
  version: 1;
  users: User[];
  sessionUserId: string | null;
  preferences: Preferences;
  libraries: Library[];
  notes: Note[];
  vocab: VocabItem[];
  goals: LearningGoal[];
  activity: ActivityItem[];
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  avatar: string | null;
  onboardingComplete: boolean;
  onboardingStep: number;
  onboardingPreferences: Record<string, unknown>;
  purpose: Purpose;
}
