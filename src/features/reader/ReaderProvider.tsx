import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createWriteQueue } from '@/features/workbooks/workbookState';
import { decodeReaderState, defaultReaderState, readerStorageKey, type ReaderPreferences, type ReaderRecord, type ReaderState, type ReadingPosition } from './readerModel';

type Status = 'loading' | 'saved' | 'saving' | 'error' | 'load-error';
type ReaderValue = {
  data: ReaderState; status: Status;
  add: (record: ReaderRecord) => void;
  update: (id: string, patch: Partial<Pick<ReaderRecord, 'note' | 'color' | 'kind'>>) => void;
  remove: (id: string) => void;
  position: (bookId: string, value: ReadingPosition) => void;
  preferences: (value: Partial<ReaderPreferences>) => void;
  retry: () => void; flush: () => Promise<void>; clear: () => Promise<void>; exportData: () => Promise<ReaderState>;
};
const Context = createContext<ReaderValue | null>(null);
const queues = new Map<string, ReturnType<typeof createWriteQueue<ReaderState>>>();
// ReaderState and WorkbookState are separate schemas; the writer only needs JSON.
function queueFor(key: string) {
  if (!queues.has(key)) queues.set(key, createWriteQueue<ReaderState>(value => AsyncStorage.setItem(key, value)));
  return queues.get(key)!;
}
export function ReaderProvider({ email, children }: { email: string | null; children: ReactNode }) {
  const [data, setData] = useState(defaultReaderState);
  const current = useRef(data), ready = useRef(false), revision = useRef(0);
  const [status, setStatus] = useState<Status>('loading');
  const [attempt, setAttempt] = useState(0);
  const key = email ? readerStorageKey(email) : null;
  const [queue] = useState(() => key ? queueFor(key) : null);
  useEffect(() => {
    let active = true;
    ready.current = false; setStatus('loading');
    (async () => { if (queue) { try { await queue.flush(); } catch (error) { if (attempt > 0) await queue.retry(); else throw error; } } return key ? AsyncStorage.getItem(key) : null; })()
      .then(raw => { const next = decodeReaderState(raw); if (active) { current.current = next; setData(next); ready.current = true; setStatus('saved'); } })
      .catch(() => { if (active) setStatus('load-error'); });
    return () => { active = false; };
  }, [key, queue, attempt]);
  const persist = (next: ReaderState): Promise<void> => {
    if (!ready.current || !queue) return Promise.reject(new Error('Записи читання ще не завантажено'));
    current.current = next; setData(next); setStatus('saving');
    const rev = ++revision.current;
    const result = queue.save(next);
    result.then(() => { if (rev === revision.current) setStatus('saved'); }, () => { if (rev === revision.current) setStatus('error'); });
    return result;
  };
  const mutate = (fn: (state: ReaderState) => ReaderState) => { void persist(fn(current.current)).catch(() => {}); };
  const flush = async () => { if (!ready.current || !queue) throw new Error('Записи читання недоступні'); await queue.flush(); };
  return <Context.Provider value={{ data, status,
    add: record => mutate(s => ({ ...s, records: [...s.records.filter(r => r.id !== record.id), record] })),
    update: (id, patch) => mutate(s => ({ ...s, records: s.records.map(r => r.id === id ? { ...r, ...patch, updatedAt: new Date().toISOString() } : r) })),
    remove: id => mutate(s => ({ ...s, records: s.records.filter(r => r.id !== id) })),
    position: (bookId, value) => mutate(s => ({ ...s, positions: { ...s.positions, [bookId]: value } })),
    preferences: patch => mutate(s => ({ ...s, preferences: { ...s.preferences, ...patch } })),
    retry: () => { if (ready.current) void persist(current.current).catch(() => {}); else setAttempt(n => n + 1); },
    flush, clear: () => persist(defaultReaderState()), exportData: async () => { await flush(); return current.current; },
  }}>{children}</Context.Provider>;
}
export function useReader() { const value = useContext(Context); if (!value) throw new Error('ReaderProvider missing'); return value; }
