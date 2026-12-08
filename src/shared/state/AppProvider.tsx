import { ReaderProvider } from "@/features/reader/ReaderProvider";
import { WorkbooksProvider } from "@/features/workbooks/WorkbooksProvider";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  AppCopy,
  Language,
  translations,
} from "@/shared/i18n/translations";
import { MoodCheckIn, upsertMoodCheckIn } from "@/shared/utils/wellbeing";

const STORAGE_KEY = "plekai.app-state.v1";

export type JournalCategory =
  | "free-thoughts"
  | "future-self"
  | "past-self"
  | "heavenly-conversation"
  | "letter-to-god";

export type JournalEntry = {
  id: string;
  text: string;
  createdAt: string;
  updatedAt?: string;
  category?: JournalCategory;
  recipientName?: string;
  prompt?: string;
};

export type NewJournalEntry = {
  text: string;
  category: JournalCategory;
  recipientName?: string;
  prompt?: string;
};

export type DailyReminder = {
  enabled: boolean;
  hour: number;
  minute: number;
  notificationId?: string;
};

type UserProfile = {
  name: string;
  email: string;
};

type PersistedState = {
  language: Language;
  user: UserProfile | null;
  mood: number | null;
  moodHistory: MoodCheckIn[];
  journalEntries: JournalEntry[];
  breathingSessions: number;
  favoriteArticleIds: string[];
  reminder: DailyReminder;
  supportRegion: SupportRegion;
};

export type SupportRegion = "ukraine" | "usa" | "canada" | "europe" | "other";

type AppContextValue = PersistedState & {
  isReady: boolean;
  copy: AppCopy;
  setLanguage: (language: Language) => void;
  login: (email: string, name?: string) => void;
  logout: () => void;
  setMood: (mood: number) => void;
  addJournalEntry: (text: string) => void;
  addStructuredJournalEntry: (entry: NewJournalEntry) => string;
  updateJournalEntry: (id: string, text: string) => void;
  updateStructuredJournalEntry: (
    id: string,
    entry: Partial<NewJournalEntry>,
  ) => void;
  deleteJournalEntry: (id: string) => void;
  toggleFavoriteArticle: (id: string) => void;
  setReminder: (reminder: DailyReminder) => void;
  setSupportRegion: (region: SupportRegion) => void;
  clearWellbeingData: () => void;
  completeBreathingSession: () => void;
};

const initialState: PersistedState = {
  language: "en",
  user: null,
  mood: null,
  moodHistory: [],
  journalEntries: [],
  breathingSessions: 0,
  favoriteArticleIds: [],
  reminder: { enabled: false, hour: 20, minute: 0 },
  supportRegion: "ukraine",
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PersistedState>(initialState);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let isMounted = true;

    AsyncStorage.getItem(STORAGE_KEY)
      .then((storedValue) => {
        if (!storedValue || !isMounted) return;

        const stored = JSON.parse(storedValue) as Partial<PersistedState>;
        setState((current) => ({
          ...current,
          ...stored,
          journalEntries: stored.journalEntries ?? current.journalEntries,
          moodHistory: stored.moodHistory ?? current.moodHistory,
          favoriteArticleIds:
            stored.favoriteArticleIds ?? current.favoriteArticleIds,
          reminder: { ...current.reminder, ...stored.reminder },
        }));
      })
      .catch(() => {
        // The app remains fully usable with in-memory state if storage fails.
      })
      .finally(() => {
        if (isMounted) setIsReady(true);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isReady) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {
      // Avoid interrupting an emotional-support flow for a storage error.
    });
  }, [isReady, state]);

  const value = useMemo<AppContextValue>(
    () => ({
      ...state,
      isReady,
      copy: translations[state.language],
      setLanguage: (language) =>
        setState((current) => ({ ...current, language })),
      login: (email, name) =>
        setState((current) => ({
          ...current,
          user: {
            email: email.trim().toLowerCase(),
            name: name?.trim() || email.split("@")[0] || "Friend",
          },
        })),
      logout: () =>
        setState((current) => ({ ...current, user: null })),
      setMood: (mood) =>
        setState((current) => ({
          ...current,
          mood,
          moodHistory: upsertMoodCheckIn(current.moodHistory, mood),
        })),
      addJournalEntry: (text) =>
        setState((current) => ({
          ...current,
          journalEntries: [
            {
              id: `${Date.now()}`,
              text: text.trim(),
              createdAt: new Date().toISOString(),
            },
            ...current.journalEntries,
          ],
        })),
      addStructuredJournalEntry: (entry) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        setState((current) => ({
          ...current,
          journalEntries: [
            {
              id,
              text: entry.text.trim(),
              category: entry.category,
              recipientName: entry.recipientName?.trim() || undefined,
              prompt: entry.prompt,
              createdAt: new Date().toISOString(),
            },
            ...current.journalEntries,
          ],
        }));
        return id;
      },
      updateJournalEntry: (id, text) =>
        setState((current) => ({
          ...current,
          journalEntries: current.journalEntries.map((item) =>
            item.id === id
              ? { ...item, text: text.trim(), updatedAt: new Date().toISOString() }
              : item,
          ),
        })),
      updateStructuredJournalEntry: (id, entry) =>
        setState((current) => ({
          ...current,
          journalEntries: current.journalEntries.map((item) =>
            item.id === id
              ? {
                  ...item,
                  ...(entry.text !== undefined
                    ? { text: entry.text.trim() }
                    : null),
                  ...(entry.category !== undefined
                    ? { category: entry.category }
                    : null),
                  ...(entry.recipientName !== undefined
                    ? {
                        recipientName:
                          entry.recipientName.trim() || undefined,
                      }
                    : null),
                  ...(entry.prompt !== undefined
                    ? { prompt: entry.prompt }
                    : null),
                  updatedAt: new Date().toISOString(),
                }
              : item,
          ),
        })),
      deleteJournalEntry: (id) =>
        setState((current) => ({
          ...current,
          journalEntries: current.journalEntries.filter((item) => item.id !== id),
        })),
      toggleFavoriteArticle: (id) =>
        setState((current) => ({
          ...current,
          favoriteArticleIds: current.favoriteArticleIds.includes(id)
            ? current.favoriteArticleIds.filter((item) => item !== id)
            : [...current.favoriteArticleIds, id],
        })),
      setReminder: (reminder) =>
        setState((current) => ({ ...current, reminder })),
      setSupportRegion: (supportRegion) =>
        setState((current) => ({ ...current, supportRegion })),
      clearWellbeingData: () =>
        setState((current) => ({
          ...current,
          mood: null,
          moodHistory: [],
          journalEntries: [],
          breathingSessions: 0,
          favoriteArticleIds: [],
        })),
      completeBreathingSession: () =>
        setState((current) => ({
          ...current,
          breathingSessions: current.breathingSessions + 1,
        })),
    }),
    [isReady, state],
  );

  return <AppContext.Provider value={value}><WorkbooksProvider key={state.user?.email ?? "guest"} email={state.user?.email ?? null}><ReaderProvider key={state.user?.email ?? "guest"} email={state.user?.email ?? null}>{children}</ReaderProvider></WorkbooksProvider></AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);

  if (!context) {
    throw new Error("useApp must be used inside AppProvider");
  }

  return context;
}
