import { pageCurlScript } from '../src/features/reader/pageCurl.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import ts from 'typescript';
import { buildWorkbookBooks } from '../src/features/reader/workbookBooks.ts';
import { readerEngine } from '../src/features/reader/readerEngine.ts';
import { anchorText, bookBlocks, decodeReaderState, defaultReaderState, filterReaderRecords, newReaderRecord, pointAnchor, readerStorageKey, validateAnchor } from '../src/features/reader/readerModel.ts';
import { createWriteQueue } from '../src/features/workbooks/workbookState.ts';
const original=JSON.parse(readFileSync(new URL('../src/features/workbooks/workbooks.json',import.meta.url)));
const books=buildWorkbookBooks(original);
const book=books[0],block=bookBlocks(book)[0];
const anchor={start:{blockId:block.id,offset:2},end:{blockId:block.id,offset:20}};
test('every source page is retained verbatim and in order in all four ebooks',()=>{
 for(let i=0;i<4;i++){
  const b=original[i],pages=[...b.intro,...b.groups.flatMap(g=>[...g.intro,...g.steps.flatMap(s=>s.pages)]),...b.closing];
  assert.deepEqual(bookBlocks(books[i]).map(b=>b.text),pages.map(p=>p.text));
  assert.equal(new Set(bookBlocks(books[i]).map(b=>b.id)).size,pages.length);
  assert.equal(books[i].sections.filter(s=>s.exerciseId).length,40);
 }
});
test('arbitrary selected ranges quote original text and use stable block offsets',()=>{
 const record=newReaderRecord(book,'highlight',anchor,'green');assert.equal(record.quote,block.text.slice(2,20));
 const next=bookBlocks(book)[1];const multi={start:{blockId:block.id,offset:block.text.length-4},end:{blockId:next.id,offset:3}};
 assert.equal(anchorText(book,multi),block.text.slice(-4)+'\n\n'+next.text.slice(0,3));
 assert.equal(validateAnchor(book,{start:anchor.end,end:anchor.start}),false);
 assert.equal(validateAnchor(book,{...anchor,end:{...anchor.end,offset:block.text.length+1}}),false);
});
test('highlights, notes, bookmarks, themes and reading positions survive reopening and font changes',()=>{
 const state=defaultReaderState();state.records=[newReaderRecord(book,'highlight',anchor,'pink'),newReaderRecord(book,'bookmark',pointAnchor(anchor.start)),newReaderRecord(book,'note',pointAnchor(anchor.start))];state.records[0].note='Моя приватна думка 💛';
 state.positions[book.id]={point:anchor.start,page:12,pages:100,percent:12};state.preferences={fontSize:27,theme:'dark',controlsHidden:true};
 const restored=decodeReaderState(JSON.stringify(state));assert.deepEqual(restored,state);restored.preferences.fontSize=14;assert.deepEqual(restored.records[0].anchor,anchor);assert.ok(restored.records[1].quote.length>0);
});
test('local profiles are isolated and corrupt/future data is rejected without erasing it',()=>{
 assert.equal(readerStorageKey(' ME@Example.com '),readerStorageKey('me@example.com'));assert.notEqual(readerStorageKey('a@b.c'),readerStorageKey('z@b.c'));
 assert.throws(()=>decodeReaderState('broken'));assert.throws(()=>decodeReaderState(JSON.stringify({...defaultReaderState(),version:2})));
 const state=defaultReaderState();state.records=[{...newReaderRecord(book,'highlight',anchor,'yellow'),color:'toString'}];assert.throws(()=>decodeReaderState(JSON.stringify(state)));
});
test('saved-space search combines book, type, color and date filters, including notes attached to highlights',()=>{
 const a=newReaderRecord(book,'highlight',anchor,'blue');a.note='Особиста думка';a.createdAt='2026-01-01';const b={...newReaderRecord(books[1],'bookmark',pointAnchor(bookBlocks(books[1])[0] ? {blockId:bookBlocks(books[1])[0].id,offset:0}:anchor.start)),createdAt:'2026-02-01'};
 assert.deepEqual(filterReaderRecords([a,b],books,{query:'думка',kind:'note',color:'blue',bookId:book.id}),[a]);assert.deepEqual(filterReaderRecords([a,b],books,{}),[b,a]);assert.deepEqual(filterReaderRecords([a,b],books,{ascending:true}),[a,b]);
});
test('autosave queue keeps rapid note edits and clear ordered, with an explicit retry after failure',async()=>{
 let value='',fail=true;const q=createWriteQueue(async s=>{if(fail){fail=false;throw Error('disk');}value=s;});const s=defaultReaderState();s.records=[newReaderRecord(book,'note',anchor)];await assert.rejects(q.save(s));await q.retry();assert.equal(JSON.parse(value).records.length,1);s.records[0].note='останній текст';await q.save(s);assert.equal(JSON.parse(value).records[0].note,'останній текст');await q.save(defaultReaderState());await q.flush();assert.deepEqual(JSON.parse(value),defaultReaderState());
});
test('the isolated engine is standalone executable JS and embedded source cannot terminate its script',()=>{
 assert.doesNotThrow(()=>new Script('('+readerEngine+')'));
 const source=readFileSync(new URL('../src/features/reader/readerDocument.ts',import.meta.url),'utf8');const exports={};new Function('require','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(()=>({readerEngine,pageCurlScript,loraFont:"",hyphenationScript:""}),exports);
 const malicious={...book,title:'</script><script>bad()</script>',sections:[{id:'x',title:'</script>',blocks:[{id:'x',text:'</script><img onerror=bad()>\u2028'}]}]};const html=exports.readerDocument({book:malicious,records:[],preferences:defaultReaderState().preferences});assert.equal((html.match(/<script>/g)??[]).length,1);assert.equal((html.match(/<\/script>/g)??[]).length,1);assert.doesNotThrow(()=>new Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]));assert.ok(html.includes('default-src'));assert.ok(html.includes('connect')===false); // default-src none also blocks all connections.
});

test('old reader preferences and annotations remain valid when editorial spacing is introduced',()=>{
 const legacy=defaultReaderState();delete legacy.preferences.lineHeight;legacy.records=[newReaderRecord(book,'highlight',anchor,'lavender')];const restored=decodeReaderState(JSON.stringify(legacy));assert.deepEqual(restored.records[0].anchor,anchor);assert.equal(restored.preferences.lineHeight,undefined);assert.throws(()=>decodeReaderState(JSON.stringify({...legacy,preferences:{...legacy.preferences,lineHeight:3}})));
});
test('column reading order restores instructions without changing any source range or old highlight',()=>{
 const layout=JSON.parse(readFileSync(new URL('../src/features/reader/sourceLayout.json',import.meta.url)));const page=original[0].groups[0].steps[0].pages[0];const region=layout['b1:source:'+page.id].columns.at(-1);
 const order=[...region.spans].sort((a,b)=>a.column-b.column||a.start-b.start);
 const ebook=books[0],id='b1:source:'+page.id;const selection={start:{blockId:id,offset:order[0].start},end:{blockId:id,offset:order.at(-1).end},segments:order.map(s=>({start:{blockId:id,offset:s.start},end:{blockId:id,offset:s.end}}))};
 const restored=anchorText(ebook,selection);assert.ok(restored.indexOf('Другу – на живіт.')<restored.indexOf('На кілька секунд'));assert.ok(validateAnchor(ebook,selection));
 const actual=[...order].sort((a,b)=>a.start-b.start).map(s=>page.text.slice(s.start,s.end)).join('');assert.equal(actual,page.text.slice(region.start,region.end));assert.deepEqual(decodeReaderState(JSON.stringify({...defaultReaderState(),records:[newReaderRecord(ebook,'highlight',selection,'yellow')]})).records[0].anchor,selection);
});
test('offline Ukrainian hyphenation preserves spelling, apostrophes and minimum word margins',async()=>{
 const {hyphenationScript}=await import('../src/features/reader/hyphenation.ts');const context={window:{}};new Script(hyphenationScript).runInNewContext(context);const hyphenator=context.window.plekaiHyphenator;
 for(const word of ['український','психологічний','відновлення','об’єднання','надія']){const parts=hyphenator.hyphenate(word);assert.equal(parts.join(''),word);if(parts.length>1){assert.ok(parts[0].length>=2);assert.ok(parts.at(-1).length>=2);}}
 assert.ok(hyphenator.hyphenate('психологічний').length>1);
});
