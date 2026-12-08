import content from './workbooks.json';
export type WorkbookPage = { id: string; pdfPage: number; text: string };
export type WorkbookStep = { id: string; number: number; title: string; pages: WorkbookPage[]; questions: string[]; choices: string[] };
export type WorkbookGroup = { id: string; title: string; intro: WorkbookPage[]; steps: WorkbookStep[] };
export type Workbook = { id: string; number: number; title: string; author: string; language: string; intro: WorkbookPage[]; groups: WorkbookGroup[]; closing: WorkbookPage[]; source: { name: string; pdfPages: number } };
export const workbooks = content as Workbook[];
export const allWorkbookSteps = workbooks.flatMap(book => book.groups.flatMap(group => group.steps));
