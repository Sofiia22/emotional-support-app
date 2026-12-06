export type Point = { x: number; y: number };
export type StepEntry = {
  answers: Record<string, string>;
  choices: number[];
  drawing: Point[][];
  completed: boolean;
  pageId?: string;
  updatedAt: string;
};
export type WorkbookState = {
  version: 1;
  entries: Record<string, StepEntry>;
  lastStepId: string | null;
};
export const emptyWorkbooks = (): WorkbookState => ({ version: 1, entries: {}, lastStepId: null });
export const emptyEntry = (): StepEntry => ({ answers: {}, choices: [], drawing: [], completed: false, updatedAt: new Date().toISOString() });
export const workbookStorageKey = (email: string) => `plekai.workbooks.v1.${encodeURIComponent(email.trim().toLowerCase())}`;

// Reject incompatible or damaged data instead of silently overwriting private work.
export function decodeWorkbooks(raw: string | null): WorkbookState {
  if (!raw) return emptyWorkbooks();
  const data = JSON.parse(raw);
  if (data.version !== 1 || !data.entries || typeof data.entries !== 'object' || Array.isArray(data.entries) || (data.lastStepId !== null && typeof data.lastStepId !== 'string')) throw new Error('Invalid workbook data');
  for (const entry of Object.values(data.entries) as StepEntry[]) {
    if (!entry || !entry.answers || typeof entry.answers !== 'object' || Array.isArray(entry.answers) || Object.values(entry.answers).some(v => typeof v !== 'string') || typeof entry.completed !== 'boolean' || typeof entry.updatedAt !== 'string' || (entry.pageId !== undefined && typeof entry.pageId !== 'string') || !Array.isArray(entry.choices) || entry.choices.some(v => !Number.isInteger(v) || v < 0) || !Array.isArray(entry.drawing) || entry.drawing.some(stroke => !Array.isArray(stroke) || stroke.some(p => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1))) throw new Error('Invalid workbook entry');
  }
  return data;
}

export type EntryUpdate = Partial<StepEntry> | ((entry: StepEntry) => Partial<StepEntry>);
export function withEntry(state: WorkbookState, id: string, update: EntryUpdate): WorkbookState {
  const previous = state.entries[id] ?? emptyEntry();
  const patch = typeof update === 'function' ? update(previous) : update;
  return { ...state, lastStepId: id, entries: { ...state.entries, [id]: { ...(state.entries[id] ?? emptyEntry()), ...patch, updatedAt: new Date().toISOString() } } };
}

// All writes, including clear, are ordered; older saves can never overwrite newer work.
export function createWriteQueue<T = WorkbookState>(write: (value: string) => Promise<void>) {
  let tail: Promise<void> = Promise.resolve();
  let lastSerialized: string | undefined;
  return {
    save(data: T) {
      const serialized = JSON.stringify(data);
      lastSerialized = serialized;
      tail = tail.catch(() => {}).then(() => write(serialized));
      return tail;
    },
    retry() {
      if (lastSerialized === undefined) return tail;
      const serialized = lastSerialized;
      tail = tail.catch(() => {}).then(() => write(serialized));
      return tail;
    },
    async flush() {
      let current: Promise<void>;
      do { current = tail; await current; } while (current !== tail);
    },
  };
}
