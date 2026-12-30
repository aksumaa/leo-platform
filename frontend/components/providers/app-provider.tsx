"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { MotionConfig } from "framer-motion";
import { TimeoutNoticeHost } from "@/components/ui/timeout-notice";
import { toast } from "@/components/ui/toast";
import {
  ApiError,
  apiBlob,
  apiFetch,
  clearTokens,
  currentRetryAction,
  getAccessToken,
  getRefreshToken,
  isRequestTimeout,
  setApiLocale,
  setTokens,
  type ApiRequestInit,
} from "@/lib/client";
import { DASHBOARD_WIDGETS, type DashboardPrefs, type DashboardWidget } from "@/lib/dashboard";
import {
  getTelegramInitData,
  getTelegramWebApp,
  initTelegramWebApp,
  miniAppErrorState,
  telegramErrorMessage,
  webAppRequest,
  type MiniAppState,
  type WebAppStatus,
} from "@/lib/telegram";
import type {
  Book,
  Chapter,
  Collection,
  DocumentItem,
  LearningGoal,
  Library,
  Locale,
  Note,
  NoteType,
  Purpose,
  SessionUser,
  Theme,
  VocabItem,
  Workspace,
} from "@/lib/types";
import { captureReferral } from "@/lib/referral";
import { getDictionary } from "@/locales";

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  user: ApiUser;
}

interface ApiUser {
  id: string;
  email: string | null;
  full_name: string;
  avatar: string | null;
  preferred_language: string;
  theme: string;
  onboarding_complete: boolean;
  onboarding_step?: number;
  onboarding_preferences?: Record<string, unknown>;
  purpose?: Purpose;
}

interface ApiLibrary {
  id: string;
  user_id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  kind: Library["kind"];
  is_favorite: boolean;
  visibility?: string;
  created_at: string;
  updated_at: string;
  last_opened_at: string;
}

interface ApiThought {
  id: string;
  user_id: string;
  library_id: string | null;
  collection_id: string | null;
  document_id: string | null;
  title: string;
  content: string;
  content_type: string;
  is_favorite: boolean;
  url: string | null;
  tags: string[];
  detected_language?: string | null;
  source_filename?: string | null;
  created_at: string;
  updated_at: string;
}

export interface VoiceNoteInput {
  title: string;
  content: string;
  libraryId?: string;
  newLibraryName?: string;
  detectedLanguage?: string | null;
  sourceFilename: string;
  audio?: File;
}

interface ApiVocab {
  id: string;
  user_id: string;
  word: string;
  translation: string;
  example: string;
  topic: string;
  difficulty: VocabItem["difficulty"];
  next_review_at: string;
  created_at: string;
}

interface ApiLearning {
  id: string;
  user_id: string;
  title: string;
  category: string;
  progress: number;
  created_at: string;
}

interface ApiDocument {
  id: string;
  library_id: string | null;
  collection_id: string | null;
  title: string;
  original_filename: string;
  file_type: string;
  file_size: number;
  file_url: string;
  extracted_text: string | null;
  created_at: string;
}

interface ApiBook {
  id: string;
  title: string;
  description: string;
  cover_url: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  chapters: Array<{
    id: string;
    book_id: string;
    title: string;
    content: string;
    position: number;
    updated_at: string;
  }>;
  materials: Array<{
    id: string;
    book_id: string;
    thought_id: string | null;
    document_id: string | null;
  }>;
}

interface AppContextValue {
  ready: boolean;
  workspace: Workspace;
  user: SessionUser | null;
  locale: Locale;
  theme: Theme;
  t: ReturnType<typeof getDictionary>;
  libraries: Library[];
  notes: Note[];
  vocab: VocabItem[];
  goals: LearningGoal[];
  books: Book[];
  documents: DocumentItem[];
  collections: Collection[];
  dashboard: DashboardPrefs;
  error: string | null;
  workspaceLoading: boolean;
  sessionError: string | null;
  retrySession: () => void;
  fileUploadsEnabled: boolean;
  googleOAuthConfigured: boolean | null;
  setTheme: (theme: Theme) => void;
  setLocale: (locale: Locale) => void;
  miniApp: MiniAppState | null;
  checkMiniApp: () => Promise<void>;
  continueWithTelegram: () => Promise<ApiUser>;
  addCredentials: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string, retrying?: boolean, linkTelegram?: boolean) => Promise<ApiUser | "exists" | "passwordShort" | "invalid" | AuthFailure>;
  login: (email: string, password: string, remember?: boolean, linkTelegram?: boolean) => Promise<ApiUser | "invalid" | "blocked" | "limited" | AuthFailure>;
  acceptAuthTokens: (tokens: TokenResponse) => ApiUser;
  reloadWorkspace: () => Promise<void>;
  hasMoreNotes: boolean;
  loadMoreNotes: () => Promise<void>;
  loadNote: (id: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (patch: { name?: string; avatar?: string | null; purpose?: Purpose }) => Promise<void>;
  saveOnboarding: (patch: {
    step?: number;
    preferences?: Record<string, unknown>;
    language?: Locale;
    theme?: Theme;
    purpose?: Purpose;
  }) => Promise<void>;
  completeOnboarding: (input: {
    libraries: string[];
    preferences: Record<string, unknown>;
    language: Locale;
    theme: Theme;
    purpose?: Purpose;
  }) => Promise<void>;
  updateDashboard: (patch: { visibleWidgets?: DashboardWidget[]; density?: "comfortable" | "compact" }) => Promise<void>;
  rememberView: (item: { href: string; title: string; kind: string }) => Promise<void>;
  createLibrary: (input: { title: string; description: string; color: string; icon?: string; visibility?: string; kind?: Library["kind"] }) => Promise<Library>;
  updateLibrary: (id: string, patch: Partial<Library>) => Promise<void>;
  deleteLibrary: (id: string) => Promise<void>;
  openLibrary: (id: string) => Promise<void>;
  createNote: (input: Partial<Note> & { libraryId?: string; content: string; type?: NoteType; file?: File }) => Promise<Note>;
  createVoiceNote: (input: VoiceNoteInput, onUploadProgress?: (progress: number) => void) => Promise<Note>;
  updateNote: (id: string, patch: Partial<Note> & { file?: File }) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  addVocab: (input: { word: string; translation: string; example: string; topic: string }) => Promise<void>;
  reviewVocab: (id: string) => Promise<void>;
  toggleGoal: (id: string) => Promise<void>;
  createGoal: (title: string) => Promise<void>;
  createBook: (input: { title: string; description: string }) => Promise<Book>;
  updateBook: (id: string, patch: { title?: string; description?: string }) => Promise<void>;
  deleteBook: (id: string) => Promise<void>;
  createChapter: (bookId: string, title: string) => Promise<Chapter>;
  saveChapter: (bookId: string, chapterId: string, patch: { title?: string; content?: string }) => Promise<void>;
  deleteChapter: (bookId: string, chapterId: string) => Promise<void>;
  reorderChapters: (bookId: string, chapterIds: string[]) => Promise<void>;
  attachThought: (bookId: string, thoughtId: string) => Promise<void>;
  attachDocument: (bookId: string, documentId: string) => Promise<void>;
  createCollection: (libraryId: string, name: string) => Promise<void>;
  moveNote: (noteId: string, libraryId: string, collectionId?: string) => Promise<void>;
  uploadDocument: (file: File, libraryId?: string) => Promise<DocumentItem>;
  loadCollections: (libraryId: string) => Promise<void>;
  fileUrl: (documentId: string) => Promise<string>;
}

export type AuthFailure = "timeout" | "unreachable";

const LOCAL: ApiRequestInit = { timeoutHandling: "local" };
const SILENT: ApiRequestInit = { timeoutHandling: "silent" };

function authFailure(error: unknown): AuthFailure | null {
  if (isRequestTimeout(error)) return "timeout";
  if (!(error instanceof ApiError) || error.status >= 500) return "unreachable";
  return null;
}

const AppContext = createContext<AppContextValue | null>(null);
const PREF_KEY = "leo.preferences";
const REFOCUS_GAP_MS = 2000;
const NOTE_PAGE_SIZE = 100;

type NotePage = { items: ApiThought[]; total: number };

function fetchNotePage(page: number, init: ApiRequestInit) {
  return apiFetch<NotePage>(`/api/thoughts?page_size=${NOTE_PAGE_SIZE}&page=${page}`, init);
}

/** Load every page the user has opened so far. */
async function fetchNotes(pages: number, init: ApiRequestInit): Promise<NotePage> {
  const first = await fetchNotePage(1, init);
  const count = Math.min(pages, Math.ceil(first.total / NOTE_PAGE_SIZE));
  const rest = await Promise.all(Array.from({ length: Math.max(0, count - 1) }, (_, index) => fetchNotePage(index + 2, init)));
  const rows = new Map<string, ApiThought>();
  for (const item of [first, ...rest].flatMap((page) => page.items)) rows.set(item.id, item);
  return { items: [...rows.values()], total: first.total };
}

function appendNotes(current: Note[], next: Note[]): Note[] {
  const known = new Set(current.map((note) => note.id));
  return [...current, ...next.filter((note) => !known.has(note.id))];
}

/** Keep unchanged rows identical so open pages do not rerun effects keyed on them. */
function mergeRows<T extends { id: string }>(current: T[], next: T[]): T[] {
  const known = new Map(current.map((row) => [row.id, row]));
  const merged = next.map((row) => {
    const old = known.get(row.id);
    return old && JSON.stringify(old) === JSON.stringify(row) ? old : row;
  });
  return merged.length === current.length && merged.every((row, index) => row === current[index]) ? current : merged;
}

function mapLibrary(item: ApiLibrary): Library {
  return {
    id: item.id,
    ownerId: item.user_id,
    title: item.name,
    description: item.description,
    icon: item.icon,
    color: item.color,
    kind: item.kind,
    favorite: item.is_favorite,
    visibility: item.visibility ?? "private",
    createdAt: item.created_at,
    updatedAt: item.updated_at,
    lastOpenedAt: item.last_opened_at,
  };
}

function mapNote(item: ApiThought): Note {
  return {
    id: item.id,
    ownerId: item.user_id,
    libraryId: item.library_id ?? "",
    collectionId: item.collection_id ?? undefined,
    documentId: item.document_id ?? undefined,
    title: item.title,
    content: item.content,
    type: (item.content_type as NoteType) || "note",
    tags: item.tags,
    url: item.url ?? undefined,
    detectedLanguage: item.detected_language ?? undefined,
    sourceFilename: item.source_filename ?? undefined,
    favorite: item.is_favorite,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
  };
}

function mapBook(item: ApiBook): Book {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    coverUrl: item.cover_url,
    status: item.status,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
    chapters: item.chapters.map((chapter) => ({
      id: chapter.id,
      bookId: chapter.book_id,
      title: chapter.title,
      content: chapter.content,
      position: chapter.position,
      updatedAt: chapter.updated_at,
    })),
    materials: item.materials.map((material) => ({
      id: material.id,
      bookId: material.book_id,
      thoughtId: material.thought_id,
      documentId: material.document_id,
    })),
  };
}

function mapDocument(item: ApiDocument): DocumentItem {
  return {
    id: item.id,
    libraryId: item.library_id,
    collectionId: item.collection_id,
    title: item.title,
    fileName: item.original_filename,
    fileType: item.file_type,
    fileSize: item.file_size,
    fileUrl: item.file_url,
    extractedText: item.extracted_text,
    createdAt: item.created_at,
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [locale, setLocaleState] = useState<Locale>("en");
  const [theme, setThemeState] = useState<Theme>("light");
  const [libraries, setLibraries] = useState<Library[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [vocab, setVocab] = useState<VocabItem[]>([]);
  const [goals, setGoals] = useState<LearningGoal[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [dashboard, setDashboard] = useState<DashboardPrefs>({
    layout_preferences: { density: "comfortable" },
    visible_widgets: [...DASHBOARD_WIDGETS],
    recent_views: [],
  });
  const [error, setError] = useState<string | null>(null);
  const [fileUploadsEnabled, setFileUploadsEnabled] = useState(true);
  const [googleOAuthConfigured, setGoogleOAuthConfigured] = useState<boolean | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [bootAttempt, setBootAttempt] = useState(0);
  const [miniApp, setMiniApp] = useState<MiniAppState | null>(null);
  const localeRef = useRef<Locale>("en");
  const loadGeneration = useRef(0);
  const notePages = useRef(1);
  const [hasMoreNotes, setHasMoreNotes] = useState(false);

  const applyLocale = useCallback((next: Locale) => {
    localeRef.current = next;
    setApiLocale(next);
    setLocaleState(next);
  }, []);

  const applyUser = useCallback((next: ApiUser) => {
    setUser({
      id: next.id,
      email: next.email ?? "",
      name: next.full_name,
      avatar: next.avatar,
      onboardingComplete: next.onboarding_complete,
      onboardingStep: next.onboarding_step ?? 1,
      onboardingPreferences: next.onboarding_preferences ?? {},
      purpose: next.purpose ?? "both",
    });
    if (next.preferred_language === "en" || next.preferred_language === "ru" || next.preferred_language === "uz") {
      applyLocale(next.preferred_language);
    }
    if (next.theme === "light" || next.theme === "dark") setThemeState(next.theme);
  }, [applyLocale]);

  const workspaceLoadMessage = useCallback((err: unknown) => {
    const dictionary = getDictionary(localeRef.current);
    if (isRequestTimeout(err)) return dictionary.app.workspaceTimeout;
    return err instanceof Error ? err.message : dictionary.app.workspaceLoadFailed;
  }, []);

  const loadData = useCallback(async () => {
    const generation = ++loadGeneration.current;
    const [libraryRows, thoughtPage, vocabRows, learningRows, bookRows, documentRows, prefs] = await Promise.all([
      apiFetch<ApiLibrary[]>("/api/libraries", LOCAL),
      fetchNotes(notePages.current, LOCAL),
      apiFetch<ApiVocab[]>("/api/vocabulary", LOCAL),
      apiFetch<ApiLearning[]>("/api/learning-items", LOCAL),
      apiFetch<ApiBook[]>("/api/books", LOCAL),
      apiFetch<ApiDocument[]>("/api/documents", LOCAL),
      // Dashboard preferences are optional until the first save.
      apiFetch<DashboardPrefs>("/api/dashboard", LOCAL).catch((err: unknown) => {
        if (isRequestTimeout(err)) throw err;
        return null;
      }),
    ]);
    if (generation !== loadGeneration.current) return;
    setLibraries(libraryRows.map(mapLibrary));
    setNotes(thoughtPage.items.map(mapNote));
    setHasMoreNotes(notePages.current * NOTE_PAGE_SIZE < thoughtPage.total);
    setVocab(
      vocabRows.map((item) => ({
        id: item.id,
        ownerId: item.user_id,
        word: item.word,
        translation: item.translation,
        example: item.example,
        topic: item.topic,
        difficulty: item.difficulty,
        nextReviewAt: item.next_review_at,
        createdAt: item.created_at,
      })),
    );
    setGoals(
      learningRows
        .filter((item) => item.category === "goal")
        .map((item) => ({
          id: item.id,
          ownerId: item.user_id,
          title: item.title,
          done: item.progress >= 100,
          dueAt: item.created_at,
        })),
    );
    setBooks(bookRows.map(mapBook));
    setDocuments(documentRows.map(mapDocument));
    if (prefs) {
      setDashboard({
        layout_preferences: prefs.layout_preferences ?? { density: "comfortable" },
        visible_widgets: (prefs.visible_widgets?.length ? prefs.visible_widgets : [...DASHBOARD_WIDGETS]) as DashboardWidget[],
        recent_views: prefs.recent_views ?? [],
      });
    }
  }, []);

  const loadWorkspace = useCallback(async () => {
    const pending = loadData();
    const generation = loadGeneration.current;
    setWorkspaceLoading(true);
    try {
      await pending;
      if (generation === loadGeneration.current) setError(null);
    } catch (err) {
      if (generation === loadGeneration.current) setError(workspaceLoadMessage(err));
    } finally {
      if (generation === loadGeneration.current) setWorkspaceLoading(false);
    }
  }, [loadData, workspaceLoadMessage]);

  const reloadWorkspace = useCallback(async () => {
    if (!getAccessToken() && !getRefreshToken()) return;
    setError(null);
    await loadWorkspace();
  }, [loadWorkspace]);

  const retrySession = useCallback(() => {
    setSessionError(null);
    setReady(false);
    setBootAttempt((value) => value + 1);
  }, []);

  const acceptAuthTokens = useCallback(
    (result: TokenResponse) => {
      setError(null);
      setSessionError(null);
      setTokens(result.access_token, result.refresh_token, true);
      applyUser(result.user);
      void loadWorkspace();
      return result.user;
    },
    [applyUser, loadWorkspace],
  );

  useEffect(() => {
    captureReferral(Boolean(getAccessToken()));
    void apiFetch<{ file_uploads_enabled?: boolean; google_oauth_configured?: boolean }>("/api/health", SILENT)
      .then((health) => {
        if (typeof health.file_uploads_enabled === "boolean") {
          setFileUploadsEnabled(health.file_uploads_enabled);
        }
        if (typeof health.google_oauth_configured === "boolean") {
          setGoogleOAuthConfigured(health.google_oauth_configured);
        }
      })
      .catch(() => {
        // Default to enabled when health is unreachable (local API).
      });
  }, []);

  useEffect(() => {
    const raw = window.localStorage.getItem(PREF_KEY);
    let cachedTheme: Theme | null = null;
    let cachedLocale: Locale | null = null;
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { theme?: Theme; locale?: Locale };
        cachedTheme = parsed.theme ?? null;
        cachedLocale = parsed.locale ?? null;
      } catch {
        // Ignore broken preference cache.
      }
    }
    let cancelled = false;
    async function boot() {
      if (cachedTheme) setThemeState(cachedTheme);
      if (cachedLocale) applyLocale(cachedLocale);
      initTelegramWebApp();
      const initData = getTelegramInitData();

      async function loginWithMiniApp(): Promise<boolean> {
        if (!initData) return false;
        try {
          const auth = await apiFetch<TokenResponse>("/api/auth/telegram", {
            method: "POST",
            body: JSON.stringify({ init_data: initData }),
            timeoutHandling: "silent",
          });
          if (cancelled) return true;
          setTokens(auth.access_token, auth.refresh_token, true);
          applyUser(auth.user);
          if (auth.user.onboarding_complete) await loadWorkspace();
          else void loadWorkspace();
          return true;
        } catch (err) {
          if (err instanceof ApiError && err.status === 403) {
            setMiniApp("blocked");
            return false;
          }
          // 404 means this Telegram user has not linked a LEO account yet.
          if (err instanceof ApiError && (err.status === 404 || err.status === 401 || err.status === 503)) {
            try {
              const status = await webAppRequest<WebAppStatus>("status", {}, true);
              if (cancelled) return false;
              setMiniApp(status.linked ? "linked" : "unlinked");
              if (!cachedLocale && (status.language === "en" || status.language === "ru" || status.language === "uz")) {
                applyLocale(status.language);
              }
            } catch (statusErr) {
              if (!cancelled) setMiniApp(err.status === 503 ? "unavailable" : miniAppErrorState(statusErr));
            }
            return false;
          }
          throw err;
        }
      }

      try {
        if (!getAccessToken() && !getRefreshToken()) {
          await loginWithMiniApp();
          return;
        }
        const me = await apiFetch<ApiUser>("/api/auth/me", LOCAL);
        if (cancelled) return;
        applyUser(me);
        if (me.onboarding_complete) await loadWorkspace();
        else void loadWorkspace();
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          clearTokens();
          setUser(null);
          try {
            if (await loginWithMiniApp()) return;
          } catch {
            // Fall through to unauthenticated state if Mini App login also fails.
          }
        } else {
          const dictionary = getDictionary(localeRef.current);
          setSessionError(isRequestTimeout(err) ? dictionary.app.requestTimeout : dictionary.app.requestFailed);
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [applyLocale, applyUser, loadWorkspace, bootAttempt]);

  const checkMiniApp = useCallback(async () => {
    if (!getTelegramInitData()) return;
    try {
      const status = await webAppRequest<WebAppStatus>("status", {}, true);
      setMiniApp(status.linked ? "linked" : "unlinked");
    } catch (err) {
      setMiniApp(miniAppErrorState(err));
    }
  }, []);

  const latestRows = useRef({ libraries, notes, documents });
  useEffect(() => {
    latestRows.current = { libraries, notes, documents };
  }, [libraries, notes, documents]);

  const signedInId = user?.onboardingComplete ? user.id : null;
  useEffect(() => {
    const webApp = getTelegramWebApp();
    if (!signedInId || !webApp || !getTelegramInitData()) return;
    let active = true;
    let last = 0;
    // Notes sent to the bot while the Mini App was in the background.
    const refresh = () => {
      if (document.visibilityState === "hidden" || Date.now() - last < REFOCUS_GAP_MS) return;
      last = Date.now();
      const generation = loadGeneration.current;
      const before = latestRows.current;
      Promise.all([
        apiFetch<ApiLibrary[]>("/api/libraries", SILENT),
        fetchNotes(notePages.current, SILENT),
        apiFetch<ApiDocument[]>("/api/documents", SILENT),
      ])
        .then(([libraryRows, thoughtPage, documentRows]) => {
          if (!active || generation !== loadGeneration.current) return;
          // A local edit made during the request wins over this snapshot.
          setLibraries((current) => (current === before.libraries ? mergeRows(current, libraryRows.map(mapLibrary)) : current));
          setNotes((current) => (current === before.notes ? mergeRows(current, thoughtPage.items.map(mapNote)) : current));
          if (latestRows.current.notes === before.notes) setHasMoreNotes(notePages.current * NOTE_PAGE_SIZE < thoughtPage.total);
          setDocuments((current) => (current === before.documents ? mergeRows(current, documentRows.map(mapDocument)) : current));
        })
        .catch(() => undefined);
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    webApp.onEvent?.("activated", refresh);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      webApp.offEvent?.("activated", refresh);
    };
  }, [signedInId]);

  useEffect(() => {
    if (!ready) return;
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = locale;
    window.localStorage.setItem(PREF_KEY, JSON.stringify({ theme, locale }));
  }, [theme, locale, ready]);

  const t = getDictionary(locale);

  const persistPrefs = async (nextTheme: Theme, nextLocale: Locale) => {
    setThemeState(nextTheme);
    applyLocale(nextLocale);
    if (user) {
      try {
        await apiFetch("/api/auth/me", {
          ...SILENT,
          method: "PATCH",
          body: JSON.stringify({ theme: nextTheme, preferred_language: nextLocale }),
        });
      } catch {
        // Preferences still apply locally if the profile update fails.
      }
    }
  };

  const linkAfterSignIn = async () => {
    try {
      await webAppRequest("link");
      setMiniApp("linked");
    } catch (err) {
      toast(`${t.miniApp.linkFailed} ${telegramErrorMessage(err, t, t.telegram.failed)}`, { tone: "danger", duration: 8000 });
    }
  };

  const value: AppContextValue = {
    ready,
    workspace: {
      version: 1,
      users: [],
      sessionUserId: user?.id ?? null,
      preferences: { theme, locale },
      libraries,
      notes,
      vocab,
      goals,
      activity: notes.slice(0, 5).map((note) => ({
        id: note.id,
        ownerId: note.ownerId,
        label: note.title,
        createdAt: note.updatedAt,
      })),
    },
    user,
    locale,
    theme,
    t,
    libraries,
    notes,
    vocab,
    goals,
    books,
    documents,
    collections,
    dashboard,
    error,
    workspaceLoading,
    sessionError,
    retrySession,
    fileUploadsEnabled,
    googleOAuthConfigured,
    reloadWorkspace,
    hasMoreNotes,
    loadMoreNotes: async () => {
      const generation = loadGeneration.current;
      const next = notePages.current + 1;
      // Deleted notes shift later ones onto an earlier page.
      const start = Math.min(next, Math.floor(notes.length / NOTE_PAGE_SIZE) + 1);
      const pages = await Promise.all(Array.from({ length: next - start + 1 }, (_, index) => fetchNotePage(start + index, LOCAL)));
      if (generation !== loadGeneration.current) return;
      notePages.current = next;
      setNotes((current) => appendNotes(current, pages.flatMap((page) => page.items).map(mapNote)));
      setHasMoreNotes(next * NOTE_PAGE_SIZE < pages[pages.length - 1].total);
    },
    loadNote: async (id) => {
      const generation = loadGeneration.current;
      const row = mapNote(await apiFetch<ApiThought>(`/api/thoughts/${id}`, SILENT));
      if (generation === loadGeneration.current && row.ownerId === user?.id) setNotes((current) => appendNotes(current, [row]));
    },
    setTheme: (next) => void persistPrefs(next, locale),
    setLocale: (next) => void persistPrefs(theme, next),
    miniApp,
    checkMiniApp,
    continueWithTelegram: async () => {
      try {
        const result = await webAppRequest<TokenResponse>("register", { language: locale });
        setMiniApp("linked");
        return acceptAuthTokens(result);
      } catch (err) {
        const state = miniAppErrorState(err);
        if (state !== "failed") setMiniApp(state);
        throw err;
      }
    },
    addCredentials: async (email, password) => {
      applyUser(await apiFetch<ApiUser>("/api/auth/credentials", { ...LOCAL, method: "POST", body: JSON.stringify({ email, password }) }));
    },
    signup: async (name, email, password, retrying = false, linkTelegram = false) => {
      setError(null);
      setSessionError(null);
      if (password.length < 8) return "passwordShort";
      try {
        let result: TokenResponse;
        try {
          result = await apiFetch<TokenResponse>("/api/auth/register", {
            ...LOCAL,
            method: "POST",
            body: JSON.stringify({ email, password, full_name: name.trim() || email.split("@")[0] }),
          });
        } catch (err) {
          // A timed-out signup may still have created the account.
          if (!(retrying && err instanceof ApiError && err.status === 409)) throw err;
          try {
            result = await apiFetch<TokenResponse>("/api/auth/login", {
              ...LOCAL,
              method: "POST",
              body: JSON.stringify({ email, password, remember: true }),
            });
          } catch (loginErr) {
            if (loginErr instanceof ApiError && loginErr.status === 401) return "exists";
            throw loginErr;
          }
        }
        setTokens(result.access_token, result.refresh_token, true);
        if (linkTelegram) await linkAfterSignIn();
        applyUser(result.user);
        void loadWorkspace();
        return result.user;
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) return "exists";
        if (err instanceof ApiError && err.status === 401) return "invalid";
        const failure = authFailure(err);
        if (failure) return failure;
        setError(err instanceof Error ? err.message : "Could not create the account");
        return "invalid";
      }
    },
    login: async (email, password, remember = true, linkTelegram = false) => {
      setError(null);
      setSessionError(null);
      try {
        const result = await apiFetch<TokenResponse>("/api/auth/login", {
          ...LOCAL,
          method: "POST",
          body: JSON.stringify({ email, password, remember }),
        });
        setTokens(result.access_token, result.refresh_token, remember);
        if (linkTelegram) await linkAfterSignIn();
        applyUser(result.user);
        void loadWorkspace();
        return result.user;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return "invalid";
        if (err instanceof ApiError && err.status === 403) return "blocked";
        if (err instanceof ApiError && err.status === 429) return "limited";
        const failure = authFailure(err);
        if (failure) return failure;
        setError(err instanceof Error ? err.message : "Could not sign in");
        return "invalid";
      }
    },
    acceptAuthTokens,
    logout: async () => {
      const refresh = getRefreshToken();
      try {
        if (refresh) {
          await apiFetch("/api/auth/logout", {
            ...SILENT,
            timeoutMs: 5_000,
            method: "POST",
            body: JSON.stringify({ refresh_token: refresh }),
          });
        }
      } catch {
        // Clear the local session even if the revoke call fails.
      }
      clearTokens();
      setMiniApp(null);
      loadGeneration.current += 1;
      setWorkspaceLoading(false);
      setError(null);
      setSessionError(null);
      setUser(null);
      setLibraries([]);
      setNotes([]);
      notePages.current = 1;
      setHasMoreNotes(false);
      setVocab([]);
      setGoals([]);
      setBooks([]);
      setDocuments([]);
      setDashboard({
        layout_preferences: { density: "comfortable" },
        visible_widgets: [...DASHBOARD_WIDGETS],
        recent_views: [],
      });
    },
    updateProfile: async ({ name, avatar, purpose }) => {
      const me = await apiFetch<ApiUser>("/api/auth/me", {
        method: "PATCH",
        body: JSON.stringify({
          ...(name ? { full_name: name } : {}),
          ...(avatar !== undefined ? { avatar } : {}),
          ...(purpose ? { purpose } : {}),
        }),
      });
      applyUser(me);
    },
    saveOnboarding: async ({ step, preferences, language, theme: nextTheme, purpose }) => {
      const me = await apiFetch<ApiUser>("/api/auth/me", {
        ...LOCAL,
        method: "PATCH",
        body: JSON.stringify({
          ...(step ? { onboarding_step: step } : {}),
          ...(preferences ? { onboarding_preferences: preferences } : {}),
          ...(language ? { preferred_language: language } : {}),
          ...(nextTheme ? { theme: nextTheme } : {}),
          ...(purpose ? { purpose } : {}),
        }),
      });
      applyUser(me);
    },
    completeOnboarding: async ({ libraries: libraryNames, preferences, language, theme: nextTheme, purpose }) => {
      const me = await apiFetch<ApiUser>("/api/auth/onboarding/complete", {
        ...LOCAL,
        method: "POST",
        body: JSON.stringify({
          preferred_language: language,
          theme: nextTheme,
          onboarding_preferences: preferences,
          libraries: libraryNames,
          ...(purpose ? { purpose } : {}),
        }),
      });
      const density = preferences?.density;
      if (density === "compact" || density === "comfortable") {
        const prefs = await apiFetch<DashboardPrefs>("/api/dashboard", {
          ...LOCAL,
          method: "PATCH",
          body: JSON.stringify({ layout_preferences: { density } }),
        });
        setDashboard({
          layout_preferences: prefs.layout_preferences ?? {},
          visible_widgets: (prefs.visible_widgets ?? [...DASHBOARD_WIDGETS]) as DashboardWidget[],
          recent_views: prefs.recent_views ?? [],
        });
      }
      applyUser(me);
      void loadWorkspace();
    },
    updateDashboard: async ({ visibleWidgets, density }) => {
      const prefs = await apiFetch<DashboardPrefs>("/api/dashboard", {
        method: "PATCH",
        body: JSON.stringify({
          ...(visibleWidgets ? { visible_widgets: visibleWidgets } : {}),
          ...(density ? { layout_preferences: { ...dashboard.layout_preferences, density } } : {}),
        }),
      });
      setDashboard({
        layout_preferences: prefs.layout_preferences ?? {},
        visible_widgets: (prefs.visible_widgets ?? [...DASHBOARD_WIDGETS]) as DashboardWidget[],
        recent_views: prefs.recent_views ?? [],
      });
    },
    rememberView: async ({ href, title, kind }) => {
      try {
        const prefs = await apiFetch<DashboardPrefs>("/api/dashboard/recent", {
          ...SILENT,
          method: "POST",
          body: JSON.stringify({ href, title, kind }),
        });
        setDashboard((current) => ({ ...current, recent_views: prefs.recent_views ?? current.recent_views }));
      } catch {
        // Viewing still works if recent history cannot be saved.
      }
    },
    createLibrary: async ({ title, description, color, icon, visibility, kind }) => {
      const created = await apiFetch<ApiLibrary>("/api/libraries", {
        method: "POST",
        body: JSON.stringify({ name: title, description, color, icon: icon || "library", visibility: visibility || "private", ...(kind ? { kind } : {}) }),
      });
      const library = mapLibrary(created);
      setLibraries((current) => [library, ...current]);
      return library;
    },
    updateLibrary: async (id, patch) => {
      const updated = await apiFetch<ApiLibrary>(`/api/libraries/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: patch.title,
          description: patch.description,
          color: patch.color,
          icon: patch.icon,
          visibility: patch.visibility,
          is_favorite: patch.favorite,
        }),
      });
      setLibraries((current) => current.map((item) => (item.id === id ? mapLibrary(updated) : item)));
    },
    deleteLibrary: async (id) => {
      await apiFetch(`/api/libraries/${id}`, { method: "DELETE" });
      setLibraries((current) => current.filter((item) => item.id !== id));
      setNotes((current) => current.map((note) => (note.libraryId === id ? { ...note, libraryId: "" } : note)));
    },
    openLibrary: async (id) => {
      const updated = await apiFetch<ApiLibrary>(`/api/libraries/${id}`);
      setLibraries((current) => current.map((item) => (item.id === id ? mapLibrary(updated) : item)));
    },
    createNote: async (input) => {
      const onRetry = currentRetryAction();
      let documentId = input.documentId;
      if (input.file) {
        const form = new FormData();
        form.append("file", input.file);
        form.append("title", input.title || input.file.name);
        if (input.libraryId) form.append("library_id", input.libraryId);
        const uploaded = await apiFetch<ApiDocument>("/api/documents", { method: "POST", body: form });
        documentId = uploaded.id;
        setDocuments((current) => [mapDocument(uploaded), ...current]);
      }
      const created = await apiFetch<ApiThought>("/api/thoughts", {
        onRetry,
        method: "POST",
        body: JSON.stringify({
          title: input.title,
          content: input.content,
          content_type: input.type ?? "note",
          library_id: input.libraryId || libraries.find((item) => item.kind === "inbox" && item.ownerId === user?.id)?.id,
          collection_id: input.collectionId,
          document_id: documentId,
          url: input.url,
          tags: input.tags ?? [],
        }),
      });
      const note = mapNote(created);
      setNotes((current) => [note, ...current]);
      return note;
    },
    createVoiceNote: async (input, onUploadProgress) => {
      const form = new FormData();
      form.append("title", input.title);
      form.append("content", input.content);
      form.append("source_filename", input.sourceFilename);
      if (input.newLibraryName) form.append("new_library_name", input.newLibraryName);
      else if (input.libraryId) form.append("library_id", input.libraryId);
      if (input.detectedLanguage) form.append("detected_language", input.detectedLanguage);
      if (input.audio) form.append("file", input.audio);
      const created = await apiFetch<ApiThought>("/api/thoughts/voice", {
        ...LOCAL,
        method: "POST",
        body: form,
        onUploadProgress,
      });
      const note = mapNote(created);
      // The note is saved; related rows load on the next refresh if these requests fail.
      const [library, document] = await Promise.all([
        input.newLibraryName && created.library_id
          ? apiFetch<ApiLibrary[]>("/api/libraries", SILENT).catch(() => null)
          : null,
        created.document_id ? apiFetch<ApiDocument>(`/api/documents/${created.document_id}`, SILENT).catch(() => null) : null,
      ]);
      const newLibrary = library?.find((item) => item.id === created.library_id);
      if (newLibrary) setLibraries((current) => [mapLibrary(newLibrary), ...current.filter((item) => item.id !== newLibrary.id)]);
      if (document) setDocuments((current) => [mapDocument(document), ...current]);
      setNotes((current) => [note, ...current]);
      return note;
    },
    updateNote: async (id, patch) => {
      const onRetry = currentRetryAction();
      let documentId = patch.documentId;
      if (patch.file) {
        const form = new FormData();
        form.append("file", patch.file);
        form.append("title", patch.title || patch.file.name);
        if (patch.libraryId) form.append("library_id", patch.libraryId);
        const uploaded = await apiFetch<ApiDocument>("/api/documents", { method: "POST", body: form });
        documentId = uploaded.id;
        setDocuments((current) => [mapDocument(uploaded), ...current]);
      }
      const updated = await apiFetch<ApiThought>(`/api/thoughts/${id}`, {
        onRetry,
        method: "PUT",
        body: JSON.stringify({
          title: patch.title,
          content: patch.content,
          content_type: patch.type,
          library_id: patch.libraryId,
          collection_id: patch.collectionId,
          document_id: documentId,
          is_favorite: patch.favorite,
          url: patch.url,
          tags: patch.tags,
        }),
      });
      setNotes((current) => current.map((item) => (item.id === id ? mapNote(updated) : item)));
    },
    deleteNote: async (id) => {
      await apiFetch(`/api/thoughts/${id}`, { method: "DELETE" });
      const removed = notes.find((item) => item.id === id);
      setNotes((current) => current.filter((item) => item.id !== id));
      if (removed?.sourceFilename && removed.documentId) {
        void apiFetch<ApiDocument[]>("/api/documents", SILENT)
          .then((rows) => setDocuments(rows.map(mapDocument)))
          .catch(() => undefined);
      }
    },
    addVocab: async ({ word, translation, example, topic }) => {
      const created = await apiFetch<ApiVocab>("/api/vocabulary", {
        method: "POST",
        body: JSON.stringify({ word, translation, example, topic }),
      });
      setVocab((current) => [
        {
          id: created.id,
          ownerId: created.user_id,
          word: created.word,
          translation: created.translation,
          example: created.example,
          topic: created.topic,
          difficulty: created.difficulty,
          nextReviewAt: created.next_review_at,
          createdAt: created.created_at,
        },
        ...current,
      ]);
    },
    reviewVocab: async (id) => {
      const updated = await apiFetch<ApiVocab>(`/api/vocabulary/${id}`, {
        method: "PUT",
        body: JSON.stringify({ difficulty: "review" }),
      });
      setVocab((current) =>
        current.map((item) =>
          item.id === id ? { ...item, difficulty: updated.difficulty, nextReviewAt: updated.next_review_at } : item,
        ),
      );
    },
    toggleGoal: async (id) => {
      const goal = goals.find((item) => item.id === id);
      if (!goal) return;
      await apiFetch(`/api/learning-items/${id}`, {
        method: "PUT",
        body: JSON.stringify({ progress: goal.done ? 0 : 100 }),
      });
      setGoals((current) => current.map((item) => (item.id === id ? { ...item, done: !item.done } : item)));
    },
    createGoal: async (title) => {
      const created = await apiFetch<ApiLearning>("/api/learning-items", {
        method: "POST",
        body: JSON.stringify({ title, category: "goal", progress: 0 }),
      });
      setGoals((current) => [
        {
          id: created.id,
          ownerId: created.user_id,
          title: created.title,
          done: created.progress >= 100,
          dueAt: created.created_at,
        },
        ...current,
      ]);
    },
    createBook: async ({ title, description }) => {
      const created = await apiFetch<ApiBook>("/api/books", {
        method: "POST",
        body: JSON.stringify({ title, description }),
      });
      const book = mapBook(created);
      setBooks((current) => [book, ...current]);
      return book;
    },
    updateBook: async (id, patch) => {
      const updated = await apiFetch<ApiBook>(`/api/books/${id}`, {
        method: "PUT",
        body: JSON.stringify(patch),
      });
      setBooks((current) => current.map((item) => (item.id === id ? mapBook(updated) : item)));
    },
    deleteBook: async (id) => {
      await apiFetch(`/api/books/${id}`, { method: "DELETE" });
      setBooks((current) => current.filter((item) => item.id !== id));
    },
    createChapter: async (bookId, title) => {
      const created = await apiFetch<ApiBook["chapters"][number]>(`/api/books/${bookId}/chapters`, {
        method: "POST",
        body: JSON.stringify({ title, content: "" }),
      });
      const chapter = {
        id: created.id,
        bookId: created.book_id,
        title: created.title,
        content: created.content,
        position: created.position,
        updatedAt: created.updated_at,
      };
      setBooks((current) =>
        current.map((book) => (book.id === bookId ? { ...book, chapters: [...book.chapters, chapter] } : book)),
      );
      return chapter;
    },
    saveChapter: async (bookId, chapterId, patch) => {
      const updated = await apiFetch<ApiBook["chapters"][number]>(
        `/api/books/${bookId}/chapters/${chapterId}/autosave`,
        { method: "PUT", body: JSON.stringify(patch), onRetry: () => void value.saveChapter(bookId, chapterId, patch).catch(() => undefined) },
      );
      setBooks((current) =>
        current.map((book) =>
          book.id === bookId
            ? {
                ...book,
                chapters: book.chapters.map((chapter) =>
                  chapter.id === chapterId
                    ? { ...chapter, title: updated.title, content: updated.content, updatedAt: updated.updated_at }
                    : chapter,
                ),
              }
            : book,
        ),
      );
    },
    deleteChapter: async (bookId, chapterId) => {
      await apiFetch(`/api/books/${bookId}/chapters/${chapterId}`, { method: "DELETE" });
      setBooks((current) =>
        current.map((book) =>
          book.id === bookId ? { ...book, chapters: book.chapters.filter((chapter) => chapter.id !== chapterId) } : book,
        ),
      );
    },
    reorderChapters: async (bookId, chapterIds) => {
      const updated = await apiFetch<ApiBook["chapters"]>(`/api/books/${bookId}/chapters/reorder`, {
        method: "POST",
        body: JSON.stringify({ chapter_ids: chapterIds }),
      });
      setBooks((current) =>
        current.map((book) =>
          book.id === bookId
            ? {
                ...book,
                chapters: updated.map((chapter) => ({
                  id: chapter.id,
                  bookId: chapter.book_id,
                  title: chapter.title,
                  content: chapter.content,
                  position: chapter.position,
                  updatedAt: chapter.updated_at,
                })),
              }
            : book,
        ),
      );
    },
    attachThought: async (bookId, thoughtId) => {
      const material = await apiFetch<ApiBook["materials"][number]>(`/api/books/${bookId}/materials`, {
        method: "POST",
        body: JSON.stringify({ thought_id: thoughtId }),
      });
      setBooks((current) =>
        current.map((book) =>
          book.id === bookId
            ? {
                ...book,
                materials: [
                  ...book.materials,
                  {
                    id: material.id,
                    bookId: material.book_id,
                    thoughtId: material.thought_id,
                    documentId: material.document_id,
                  },
                ],
              }
            : book,
        ),
      );
    },
    attachDocument: async (bookId, documentId) => {
      const material = await apiFetch<ApiBook["materials"][number]>(`/api/books/${bookId}/materials`, {
        method: "POST",
        body: JSON.stringify({ document_id: documentId }),
      });
      setBooks((current) =>
        current.map((book) =>
          book.id === bookId
            ? {
                ...book,
                materials: [
                  ...book.materials,
                  {
                    id: material.id,
                    bookId: material.book_id,
                    thoughtId: material.thought_id,
                    documentId: material.document_id,
                  },
                ],
              }
            : book,
        ),
      );
    },
    createCollection: async (libraryId, name) => {
      const created = await apiFetch<{ id: string; library_id: string; name: string; description: string; created_at: string }>(
        `/api/libraries/${libraryId}/collections`,
        { method: "POST", body: JSON.stringify({ name }) },
      );
      setCollections((current) => [
        ...current,
        {
          id: created.id,
          libraryId: created.library_id,
          name: created.name,
          description: created.description,
          createdAt: created.created_at,
        },
      ]);
    },
    moveNote: async (noteId, libraryId, collectionId) => {
      await apiFetch("/api/materials/move", {
        method: "POST",
        body: JSON.stringify({
          thought_ids: [noteId],
          target_library_id: libraryId,
          target_collection_id: collectionId ?? null,
        }),
      });
      setNotes((current) =>
        current.map((note) => (note.id === noteId ? { ...note, libraryId, collectionId } : note)),
      );
    },
    uploadDocument: async (file, libraryId) => {
      const form = new FormData();
      form.append("file", file);
      form.append("title", file.name);
      if (libraryId) form.append("library_id", libraryId);
      const uploaded = await apiFetch<ApiDocument>("/api/documents", { method: "POST", body: form });
      const document = mapDocument(uploaded);
      setDocuments((current) => [document, ...current]);
      return document;
    },
    loadCollections: async (libraryId) => {
      const rows = await apiFetch<Array<{ id: string; library_id: string; name: string; description: string; created_at: string }>>(
        `/api/libraries/${libraryId}/collections`,
      );
      setCollections(
        rows.map((item) => ({
          id: item.id,
          libraryId: item.library_id,
          name: item.name,
          description: item.description,
          createdAt: item.created_at,
        })),
      );
    },
    fileUrl: async (documentId) => {
      const blob = await apiBlob(`/api/documents/${documentId}/file`);
      return URL.createObjectURL(blob);
    },
  };

  return (
    <AppContext.Provider value={value}>
      <MotionConfig reducedMotion="user">
        <TimeoutNoticeHost message={t.app.requestTimeout} retryLabel={t.app.retry} dismissLabel={t.app.dismiss}>
          {children}
        </TimeoutNoticeHost>
      </MotionConfig>
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used within AppProvider");
  return context;
}
