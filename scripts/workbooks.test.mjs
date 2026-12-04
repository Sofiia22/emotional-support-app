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
