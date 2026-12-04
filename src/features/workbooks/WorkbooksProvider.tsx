import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createWriteQueue, decodeWorkbooks, emptyWorkbooks, withEntry, workbookStorageKey, type StepEntry, type WorkbookState } from './workbookState';

type Status = 'loading' | 'saved' | 'saving' | 'error' | 'load-error';
type Value = {
  data: WorkbookState;
  status: Status;
  update: (id: string, patch: Partial<StepEntry>) => void;
  resume: (id: string) => void;
  retry: () => void;
  clear: () => Promise<void>;
  exportData: () => Promise<WorkbookState>;
};
const Context = createContext<Value | null>(null);
export function WorkbooksProvider({ email, children }: { email: string | null; children: ReactNode }) {
  const [data, setData] = useState(emptyWorkbooks);
  const ref = useRef(data);
  const ready = useRef(false);
  const [status, setStatus] = useState<Status>('loading');
  const revision = useRef(0);
  const [load, setLoad] = useState(0);
  const [queue] = useState(() => createWriteQueue(value => email ? AsyncStorage.setItem(workbookStorageKey(email), value) : Promise.reject(new Error('No profile'))));
  useEffect(() => {
    let active = true;
    ready.current = false;
    setStatus('loading');
    (email ? AsyncStorage.getItem(workbookStorageKey(email)) : Promise.resolve(null))
      .then(raw => {
        const next = decodeWorkbooks(raw);
        if (!active) return;
        ref.current = next; setData(next); ready.current = true; setStatus('saved');
      }).catch(() => { if (active) setStatus('load-error'); });
    return () => { active = false; };
  }, [email, load]);

  const persist = (next: WorkbookState) => {
    if (!ready.current || !email) return Promise.reject(new Error('Workbook storage not ready'));
    ref.current = next; setData(next); setStatus('saving');
    const current = ++revision.current;
    const result = queue.save(next);
    result.then(() => { if (current === revision.current) setStatus('saved'); }, () => { if (current === revision.current) setStatus('error'); });
    return result;
  };
  const update = (id: string, patch: Partial<StepEntry>) => { void persist(withEntry(ref.current, id, patch)).catch(() => {}); };
  return <Context.Provider value={{
    data, status, update,
    resume: id => { void persist({ ...ref.current, lastStepId: id }).catch(() => {}); },
    retry: () => { if (!ready.current) setLoad(v => v + 1); else void persist(ref.current).catch(() => {}); },
    clear: () => persist(emptyWorkbooks()),
    exportData: async () => { if (!ready.current) throw new Error('Workbook storage unavailable'); await queue.flush(); return ref.current; },
  }}>{children}</Context.Provider>;
}
export function useWorkbooks() {
  const value = useContext(Context);
  if (!value) throw new Error('WorkbooksProvider missing');
  return value;
}
