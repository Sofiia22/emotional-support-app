import sourceLayout from './sourceLayout.json';
import { workbooks } from '@/features/workbooks/workbookContent';
import { libraryArticles } from '@/features/library/libraryContent';
import type { Language } from '@/shared/i18n/translations';
import { buildWorkbookBooks } from './workbookBooks';
import type { EBook } from './readerModel';
export const workbookBooks = buildWorkbookBooks(workbooks, sourceLayout);
export function articleBook(id: string, language: Language): EBook | undefined {
  const article = libraryArticles.find(a => a.id === id);
  if (!article) return;
  const content = article.content[language];
  return { id: `article:${id}:${language}`, title: content.title, subtitle: content.summary, author: 'Plekai', color: ['#83917C','#AC8190','#8D89A2','#B59A73'][libraryArticles.indexOf(article)%4], symbol: (['leaf','flower','star','sun'] as const)[libraryArticles.indexOf(article)%4], sections: [{ id: `article:${id}:${language}:text`, title: content.title, blocks: content.body.map((text, i) => ({ id: `article:${id}:${language}:paragraph:${i}`, text })) }] };
}
export const readingCatalog: EBook[] = [...workbookBooks, ...(['uk', 'en', 'ru'] as Language[]).flatMap(lang => libraryArticles.map(a => articleBook(a.id, lang)!))];
export const findReadingBook = (id: string) => readingCatalog.find(b => b.id === id);
