export const highlightColors = {
  yellow: { label: 'Жовтий', fill: '#F3DF89' },
  green: { label: 'Зелений', fill: '#B8D8B0' },
  pink: { label: 'Рожевий', fill: '#EFC1CD' },
  blue: { label: 'Блакитний', fill: '#B8D9EF' },
  lavender: { label: 'Лавандовий', fill: '#D5C5EB' },
} as const;
export type HighlightColor = keyof typeof highlightColors;
export type ReadingTheme = 'light' | 'sepia' | 'dark';
export type TextPoint = { blockId: string; offset: number };
export type TextAnchor = { start: TextPoint; end: TextPoint; segments?: { start: TextPoint; end: TextPoint }[] };
export type EBookBlock = { id: string; text: string; image?: { uri: string; alt: string }; sourcePage?: number; layout?: { paragraphStarts: number[]; sourcePage?: number; columns?: {start:number;end:number;spans:{start:number;end:number;column:number}[]}[] } };
export type EBookSection = { id: string; title: string; blocks: EBookBlock[]; level?: number; exerciseId?: string };
export type EBook = { id: string; title: string; subtitle?: string; author: string; number?: number; color: string; symbol: 'leaf' | 'flower' | 'star' | 'sun'; sections: EBookSection[]; workbookId?: string };
export type ReaderRecord = { id: string; bookId: string; kind: 'highlight' | 'note' | 'bookmark'; anchor: TextAnchor; quote: string; note: string; color?: HighlightColor; createdAt: string; updatedAt: string };
export type ReadingPosition = { point: TextPoint; percent: number; page: number; pages: number };
export type ReaderPreferences = { fontSize: number; theme: ReadingTheme; controlsHidden: boolean; lineHeight?: number };
export type ReaderState = { version: 1; records: ReaderRecord[]; positions: Record<string, ReadingPosition>; preferences: ReaderPreferences };
export const defaultReaderState = (): ReaderState => ({ version: 1, records: [], positions: {}, preferences: { fontSize: 19, theme: 'light', controlsHidden: false, lineHeight: 1.6 } });
export const readerStorageKey = (email: string) => `plekai.reader.v1.${encodeURIComponent(email.trim().toLowerCase())}`;
export const bookBlocks = (book: EBook) => book.sections.flatMap(s => s.blocks);

export function validPoint(value: unknown): value is TextPoint {
  const p = value as TextPoint | null;
  return !!p && typeof p.blockId === 'string' && p.blockId.length > 0 && Number.isInteger(p.offset) && p.offset >= 0;
}
export function validAnchor(value: unknown): value is TextAnchor {
  const a = value as TextAnchor | null;
  return !!a && validPoint(a.start) && validPoint(a.end) && (a.segments === undefined || (Array.isArray(a.segments) && a.segments.length > 0 && a.segments.length <= 4096 && a.segments.every(s=>validPoint(s.start)&&validPoint(s.end))));
}
export function validateAnchor(book: EBook, anchor: TextAnchor): boolean {
  if (!validAnchor(anchor)) return false;
  if(anchor.segments)return anchor.segments.every(s=>validateAnchor(book,{start:s.start,end:s.end}))&&anchor.start.blockId===anchor.segments[0].start.blockId&&anchor.start.offset===anchor.segments[0].start.offset&&anchor.end.blockId===anchor.segments[anchor.segments.length-1].end.blockId&&anchor.end.offset===anchor.segments[anchor.segments.length-1].end.offset;
  const blocks = bookBlocks(book), start = blocks.findIndex(b => b.id === anchor.start.blockId), end = blocks.findIndex(b => b.id === anchor.end.blockId);
  return start >= 0 && end >= start && anchor.start.offset <= blocks[start].text.length && anchor.end.offset <= blocks[end].text.length && (start !== end || anchor.end.offset >= anchor.start.offset);
}
export function anchorText(book: EBook, anchor: TextAnchor): string {
  if (!validateAnchor(book, anchor)) return '';
  if(anchor.segments)return anchor.segments.map((s,i,all)=>(i&&all[i-1].end.blockId!==s.start.blockId?'\n\n':'')+anchorText(book,{start:s.start,end:s.end})).join('');
  const blocks = bookBlocks(book), start = blocks.findIndex(b => b.id === anchor.start.blockId), end = blocks.findIndex(b => b.id === anchor.end.blockId);
  return blocks.slice(start, end + 1).map((b, i, all) => b.text.slice(i === 0 ? anchor.start.offset : 0, i === all.length - 1 ? anchor.end.offset : b.text.length)).join('\n\n');
}
export function pointAnchor(point: TextPoint): TextAnchor { return { start: { ...point }, end: { ...point } }; }
export function firstPoint(book: EBook): TextPoint { return { blockId: bookBlocks(book)[0]?.id ?? '', offset: 0 }; }
export function newReaderRecord(book: EBook, kind: ReaderRecord['kind'], anchor: TextAnchor, color?: HighlightColor): ReaderRecord {
  if (!validateAnchor(book, anchor)) throw new Error('Фрагмент відсутній у книзі');
  const now = new Date().toISOString();
  return { id: `reading-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`, bookId: book.id, kind, anchor, quote: kind === 'bookmark' ? (bookBlocks(book).find(b=>b.id===anchor.start.blockId)?.text.slice(anchor.start.offset, anchor.start.offset+180) ?? '') : anchorText(book, anchor), note: '', ...(color ? { color } : {}), createdAt: now, updatedAt: now };
}
export function decodeReaderState(raw: string | null): ReaderState {
  if (raw === null) return defaultReaderState();
  const s = JSON.parse(raw) as ReaderState;
  if (!s || s.version !== 1 || !Array.isArray(s.records) || !s.positions || typeof s.positions !== 'object' || Array.isArray(s.positions) || !s.preferences || !['light', 'sepia', 'dark'].includes(s.preferences.theme) || !Number.isFinite(s.preferences.fontSize) || s.preferences.fontSize < 14 || s.preferences.fontSize > 32 || typeof s.preferences.controlsHidden !== 'boolean') throw new Error('Несумісні дані читання');
  if (s.preferences.lineHeight !== undefined && ![1.5, 1.6, 1.65].includes(s.preferences.lineHeight)) throw new Error('Пошкоджений інтервал читання');
  const ids = new Set<string>();
  for (const r of s.records) {
    if (!r || typeof r.id !== 'string' || ids.has(r.id) || typeof r.bookId !== 'string' || !['highlight', 'note', 'bookmark'].includes(r.kind) || !validAnchor(r.anchor) || typeof r.quote !== 'string' || typeof r.note !== 'string' || typeof r.createdAt !== 'string' || typeof r.updatedAt !== 'string' || !Number.isFinite(Date.parse(r.createdAt)) || !Number.isFinite(Date.parse(r.updatedAt)) || (r.color !== undefined && !Object.hasOwn(highlightColors,r.color))) throw new Error('Пошкоджений запис читання');
    ids.add(r.id);
  }
  for (const p of Object.values(s.positions)) if (!p || !validPoint(p.point) || !Number.isFinite(p.percent) || p.percent < 0 || p.percent > 100 || !Number.isInteger(p.page) || !Number.isInteger(p.pages) || p.page < 1 || p.pages < p.page) throw new Error('Пошкоджена позиція читання');
  return s;
}
export type RecordFilter = { query?: string; bookId?: string; color?: string; kind?: string; ascending?: boolean };
export function filterReaderRecords(records: ReaderRecord[], books: EBook[], filter: RecordFilter): ReaderRecord[] {
  const query = (filter.query ?? '').trim().toLocaleLowerCase();
  const titles = new Map(books.map(b => [b.id, b.title]));
  return records.filter(r => (!filter.bookId || r.bookId === filter.bookId) && (!filter.color || r.color === filter.color) && (!filter.kind || (filter.kind === 'note' ? r.kind === 'note' || !!r.note.trim() : r.kind === filter.kind)) && (!query || `${titles.get(r.bookId) ?? ''}\n${r.quote}\n${r.note}`.toLocaleLowerCase().includes(query))).sort((a, b) => (filter.ascending ? 1 : -1) * a.createdAt.localeCompare(b.createdAt));
}
