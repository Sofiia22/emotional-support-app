import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createWriteQueue, decodeWorkbooks, emptyWorkbooks, withEntry, workbookStorageKey } from '../src/features/workbooks/workbookState.ts';
const books = JSON.parse(readFileSync(new URL('../src/features/workbooks/workbooks.json', import.meta.url)));

test('all four books have eight states and five ordered, uniquely addressed steps', () => {
  assert.equal(books.length, 4);
  const ids = [];
  for (const book of books) {
    assert.equal(book.groups.length, 8);
    for (const group of book.groups) {
      assert.deepEqual(group.steps.map(s => s.number), [1, 2, 3, 4, 5]);
      for (const step of group.steps) {
        ids.push(step.id);
        assert.ok(step.pages.length);
        assert.ok(step.questions.length >= 3);
        assert.ok(step.questions.every(q => !/\n\d\./.test(q)));
        assert.ok(step.pages.every(p => p.pdfPage >= 1 && p.pdfPage <= book.source.pdfPages));
      }
    }
  }
  assert.equal(ids.length, 160);
  assert.equal(new Set(ids).size, 160);
});
test('third workbook reads both halves of spreads and retains known source questions', () => {
  const step = books[2].groups[0].steps[0];
  assert.ok(step.pages.some(p => p.id.endsWith('-left')));
  assert.ok(step.pages.some(p => p.id.endsWith('-right')));
  assert.equal(step.questions[0], 'Що в моєму образі Бога мене здивувало?');
  assert.equal(step.questions[2], 'Що в цьому образі мені хотілося б змінити?');
  assert.equal(books[0].groups[2].steps[0].questions.length, 4);
});
test('responses, choices, drawing and completion survive serialization and reopening', () => {
  const state = withEntry(emptyWorkbooks(), 'b1-s1-k1', { answers: { before: '3', after: '2', 'question-0': 'Я тут' }, drawing: [[{ x: 0.5, y: 0.5 }]], choices: [2], completed: true });
  assert.deepEqual(decodeWorkbooks(JSON.stringify(state)), state);
  assert.equal(state.lastStepId, 'b1-s1-k1');
  assert.equal(withEntry(state, 'b1-s1-k1', { completed: false }).entries['b1-s1-k1'].answers['question-0'], 'Я тут');
});
test('storage keys isolate local profiles and normalize email', () => {
  assert.equal(workbookStorageKey(' A@Example.com '), workbookStorageKey('a@example.com'));
  assert.notEqual(workbookStorageKey('a@example.com'), workbookStorageKey('b@example.com'));
});
test('corrupt and future storage are rejected without replacing them with empty answers', () => {
  assert.deepEqual(decodeWorkbooks(null), emptyWorkbooks());
  for (const raw of ['bad json', '{}', '{"version":2,"entries":{},"lastStepId":null}', '{"version":1,"entries":{"x":null},"lastStepId":null}']) assert.throws(() => decodeWorkbooks(raw));
});
test('pending writes finish in order, and clearing cannot be undone by an older save', async () => {
  const values = []; let release;
  const gate = new Promise(resolve => { release = resolve; });
  const queue = createWriteQueue(async value => { if (!values.length) await gate; values.push(value); });
  const draft = withEntry(emptyWorkbooks(), 'b1-s1-k1', { answers: { note: 'Мій запис' } });
  const first = queue.save(draft);
  const second = queue.save(withEntry(draft, 'b1-s1-k1', { completed: true }));
  const cleared = queue.save(emptyWorkbooks());
  await Promise.resolve(); assert.equal(values.length, 0);
  release(); await Promise.all([first, second, cleared]);
  assert.equal(values.length, 3);
  assert.deepEqual(decodeWorkbooks(values[2]), emptyWorkbooks());
});
test('failed saves reject and retry persists the latest draft', async () => {
  let fail = true; let saved;
  const queue = createWriteQueue(async value => { if (fail) throw new Error('disk full'); saved = value; });
  const draft = withEntry(emptyWorkbooks(), 'b2-s2-k2', { answers: { note: 'Не загуби мене' } });
  await assert.rejects(queue.save(draft));
  await assert.rejects(queue.flush());
  fail = false; await queue.save(draft); await queue.flush();
  assert.deepEqual(decodeWorkbooks(saved), draft);
});

test('every source checkbox becomes a separate control, including inline options', async () => {
  const { getReadingBlocks } = await import('../src/features/workbooks/workbookPresentation.ts');
  let inlineRows = 0;
  for (const book of books) for (const group of book.groups) for (const step of group.steps) {
    const controls = step.pages.flatMap((_, i) => getReadingBlocks(step.pages, i).filter(b => b.kind === 'choice'));
    const sourceCount = step.pages.reduce((sum, p) => sum + (p.text.match(/☐/g)?.length ?? 0), 0);
    assert.equal(controls.length, sourceCount, step.id);
    assert.equal(step.choices.length, sourceCount, step.id);
    assert.deepEqual(controls.map(c => c.index), Array.from({ length: sourceCount }, (_, i) => i));
    assert.ok(controls.every(c => c.text && !c.text.includes('☐')));
    inlineRows += step.pages.filter(p => /☐[^\n]*☐/.test(p.text)).length;
  }
  assert.ok(inlineRows > 0);
  const pages = [{ id: 'a', text: 'Завдання: ☐ так ☐ ні\nПоясни свою відповідь.' }, { id: 'b', text: '☐ наступний пункт' }];
  assert.deepEqual(getReadingBlocks(pages, 0).filter(b => b.kind === 'choice').map(b => b.text), ['так', 'ні']);
  assert.equal(getReadingBlocks(pages, 1).find(b => b.kind === 'choice').index, 2);
});

test('all 40 old/new path comparisons preserve the separate column texts', () => {
  const pages = books[3].groups.flatMap(g => g.steps.flatMap(s => s.pages));
  const comparisons = pages.filter(p => p.text.includes('Старий шлях'));
  assert.equal(comparisons.length, 40);
  for (const page of comparisons) {
    assert.match(page.text, /Старий шлях\n☐[^\n☐]+\n\nНовий шлях\n☐[^\n☐]+\n/);
    assert.doesNotMatch(page.text, /Старий шлях Новий шлях/);
  }
  const first = comparisons.find(p => p.pdfPage === 13);
  assert.ok(first.text.includes('☐ Я можу й далі не дивитися на те, що болить у моєму житті.'));
  assert.ok(first.text.includes('☐ Я обираю чесно побачити свою точку А і зробити від неї один крок.'));
});

test('resume restores a saved page and remains compatible with older entries', async () => {
  const { getResumePageIndex } = await import('../src/features/workbooks/workbookPresentation.ts');
  const step = books[2].groups[0].steps[0];
  const state = withEntry(emptyWorkbooks(), step.id, { pageId: step.pages[2].id });
  const restored = decodeWorkbooks(JSON.stringify(state));
  assert.equal(getResumePageIndex(step.pages, restored.entries[step.id].pageId), 2);
  assert.equal(getResumePageIndex(step.pages), 0);
  assert.equal(getResumePageIndex(step.pages, 'missing-page'), 0);
});

test('rapid updates to different answers do not replace earlier answers or choices', () => {
  let state = withEntry(emptyWorkbooks(), 'b1-s1-k1', { choices: [2] });
  state = withEntry(state, 'b1-s1-k1', entry => ({ answers: { ...entry.answers, first: 'Перша відповідь' } }));
  state = withEntry(state, 'b1-s1-k1', entry => ({ answers: { ...entry.answers, second: 'Друга відповідь' } }));
  assert.deepEqual(state.entries['b1-s1-k1'].answers, { first: 'Перша відповідь', second: 'Друга відповідь' });
  assert.deepEqual(state.entries['b1-s1-k1'].choices, [2]);
});

test('flush also waits for edits queued while the previous save is in flight', async () => {
  let releaseFirst, releaseSecond;
  const firstGate = new Promise(resolve => { releaseFirst = resolve; });
  const secondGate = new Promise(resolve => { releaseSecond = resolve; });
  let count = 0, flushed = false;
  const queue = createWriteQueue(async () => { count += 1; await (count === 1 ? firstGate : secondGate); });
  const first = queue.save(emptyWorkbooks());
  const flush = queue.flush().then(() => { flushed = true; });
  await Promise.resolve();
  const second = queue.save(withEntry(emptyWorkbooks(), 'b1-s1-k1', { answers: { last: 'Остання правка' } }));
  releaseFirst(); await first;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(flushed, false);
  releaseSecond(); await Promise.all([second, flush]);
  assert.equal(flushed, true);
});
