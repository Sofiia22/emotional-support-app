export type ReadingPage = { id: string; text: string };
export type ReadingBlock = { kind: 'text'; text: string } | { kind: 'choice'; text: string; index: number };

// Each marker is a separate control, including inline yes/no rows and day selectors.
export function getReadingBlocks(pages: ReadingPage[], pageIndex: number): ReadingBlock[] {
  const page = pages[pageIndex];
  if (!page) return [];
  let index = pages.slice(0, pageIndex).reduce((n, p) => n + (p.text.match(/☐/g)?.length ?? 0), 0);
  return page.text.split(/(☐[^☐\n]*)/g).filter(Boolean).map(text => text.startsWith('☐')
    ? { kind: 'choice', text: text.slice(1).trim(), index: index++ }
    : { kind: 'text', text });
}

export function getResumePageIndex(pages: ReadingPage[], pageId?: string): number {
  return Math.max(0, pages.findIndex(page => page.id === pageId));
}
