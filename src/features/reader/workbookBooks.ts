import type { Workbook } from '../workbooks/workbookContent';
import type { EBook, EBookBlock, EBookSection } from './readerModel';
const colors = ['#84917C', '#AE8191', '#8C88A5', '#BEA06D'];
const symbols = ['leaf', 'flower', 'star', 'sun'] as const;
// Text is copied verbatim from the existing materials. IDs never depend on layout,
// font size, viewport size, or the number of rendered ebook pages.
export function buildWorkbookBooks(workbooks: Workbook[], sourceLayout: Record<string,{paragraphStarts:number[];sourcePage:number}> = {}): EBook[] { return workbooks.map((book, i) => {
  const blocks = (pages: typeof book.intro): EBookBlock[] => pages.map(page => ({ id: `${book.id}:source:${page.id}`, text: page.text, sourcePage: page.pdfPage, layout: (sourceLayout as Record<string, {paragraphStarts:number[];sourcePage:number}>)[`${book.id}:source:${page.id}`] }));
  const sections: EBookSection[] = [{ id: `${book.id}:intro`, title: 'Вступ і слово авторки', blocks: blocks(book.intro) }];
  for (const group of book.groups) {
    sections.push({ id: group.id, title: group.title, blocks: blocks(group.intro) });
    for (const step of group.steps) sections.push({ id: step.id, title: `Крок ${step.number}. ${step.title}`, level: 1, exerciseId: step.id, blocks: blocks(step.pages) });
  }
  if (book.closing.length) sections.push({ id: `${book.id}:closing`, title: 'Завершення та джерела', blocks: blocks(book.closing) });
  return { id: book.id, title: book.title, subtitle: 'Проходячи долиною болю', author: book.author, number: book.number, color: colors[i], symbol: symbols[i], sections, workbookId: book.id };
}); }
