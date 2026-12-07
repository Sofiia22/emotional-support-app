// Real-browser regression checks against the exported app; uses only synthetic local profiles.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
const {chromium,webkit}=await import(process.env.PLEKAI_PLAYWRIGHT??'playwright');
const root=resolve('dist');
const server=createServer(async(req,res)=>{try{let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(!extname(path))path+=(path==='/'?'index':'')+'.html';const file=resolve(root,'.'+path);if(!file.startsWith(root+'/'))throw Error();const data=await readFile(file);res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'})[extname(file)]??'application/octet-stream');res.end(data);}catch{res.writeHead(404);res.end('Not found');}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url=`http://127.0.0.1:${server.address().port}`;
await mkdir('test-results',{recursive:true});
const errors=[];
try{
 for(const [name,type,viewport] of [['desktop',chromium,{width:1280,height:900}],['mobile-webkit',webkit,{width:390,height:844}]]){
  const browser=await type.launch();
  let page;
  try{
   const context=await browser.newContext({viewport,hasTouch:name!=='desktop'});page=await context.newPage();
   page.on('pageerror',e=>errors.push(name+': '+e.message));
   await context.addInitScript(()=>{if(window.top!==window)return;if(!localStorage.getItem('plekai.app-state.v1'))localStorage.setItem('plekai.app-state.v1',JSON.stringify({language:'uk',user:{email:'reader-test@example.invalid',name:'Тест читання'}}));});
   await page.goto(url+'/workbooks');
   await page.getByRole('button',{name:'Відкрити книгу',exact:true}).first().click();
   const frame=page.frameLocator('iframe[title="Читання книги"]');
   await frame.locator('[data-block]').first().waitFor();
   await frame.locator('#progress').filter({hasText:/1 \/ \d+/}).waitFor();
   const source=JSON.parse(await readFile('src/features/workbooks/workbooks.json','utf8'))[0];
   const sourcePages=[...source.intro,...source.groups.flatMap(g=>[...g.intro,...g.steps.flatMap(s=>s.pages)]),...source.closing];
   const rendered=await frame.locator('body').evaluate(()=>[...document.querySelectorAll('[data-block]')].map(el=>{const clone=el.cloneNode(true);clone.querySelectorAll('[data-decoration]').forEach(n=>n.remove());return clone.textContent;}));
   assert.deepEqual(rendered,sourcePages.map(p=>p.text),'Reader markup retains every original text character');
   const initial=await frame.locator('#progress').innerText();assert.ok(Number(initial.match(/\/ (\d+)/)[1])>1,'Book is paginated');
   await frame.getByRole('button',{name:'Наступна сторінка',exact:true}).click();
   await frame.locator('#progress').filter({hasText:/2 \/ /}).waitFor();
   await frame.locator('[data-action=bookmark]').click();
   await frame.locator('[data-action=larger]').click();
   await frame.locator('[data-action=theme]').click();
   await frame.locator('body.dark').waitFor();
   // Choose an arbitrary range from a source text node using the browser Selection API.
   const chosen=await frame.locator('body').evaluate(()=>{
    const viewport=document.getElementById('viewport').getBoundingClientRect();let node,offset=0,p;for(let y=viewport.top+35;y<viewport.bottom-35;y+=25){const caret=document.caretRangeFromPoint?.(Math.min(110,innerWidth/2),y);if(caret&&caret.startContainer.nodeType===3&&caret.startContainer.parentElement.closest('[data-block]')&&caret.startOffset+5<caret.startContainer.length){node=caret.startContainer;offset=caret.startOffset;p=node.parentElement.closest('[data-block]');break;}}if(!node)throw Error('No selectable text in the visible page');while(offset<node.length-1&&/\s/.test(node.textContent[offset]))offset++;const range=document.createRange();range.setStart(node,offset);range.setEnd(node,Math.min(offset+20,node.length));const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);document.dispatchEvent(new Event('selectionchange'));return {blockId:p.dataset.block,quote:range.toString()};
   });
   await frame.getByRole('button',{name:'Зелений',exact:true}).click();
   await frame.locator('mark').first().waitFor();
   assert.equal(await frame.locator('mark').first().textContent(),chosen.quote);
   const hit=await frame.locator('mark').first().evaluate(el=>{const viewport=document.getElementById('viewport').getBoundingClientRect();const r=[...el.getClientRects()].find(r=>r.width>1&&r.height>1&&r.right>0&&r.left<innerWidth&&r.bottom>viewport.top&&r.top<viewport.bottom);if(!r)throw Error('The highlight is not on the current page');return {x:(Math.max(0,r.left)+Math.min(innerWidth,r.right))/2,y:(Math.max(viewport.top,r.top)+Math.min(viewport.bottom,r.bottom))/2};});
   const iframeBox=await page.locator('iframe').boundingBox();
   if(name==='desktop')await page.mouse.click(iframeBox.x+hit.x,iframeBox.y+hit.y);else await page.touchscreen.tap(iframeBox.x+hit.x,iframeBox.y+hit.y);
   await frame.locator('[data-action=selection-note]').click();
   await page.getByRole('textbox',{name:'Текст нотатки'}).fill('Моя збережена думка 💛');
   await page.waitForFunction(()=>JSON.parse(localStorage.getItem('plekai.reader.v1.reader-test%40example.invalid'))?.records.some(r=>r.note==='Моя збережена думка 💛'));
   console.log(name+' note persisted');
   await page.getByRole('button',{name:'Готово',exact:true}).click();
   await frame.locator('.note-icon').first().waitFor();
   await page.screenshot({path:`test-results/reader-${name}.png`});
   const preview=(await page.screenshot({type:'jpeg',quality:35})).toString('base64');for(let i=0;i<preview.length;i+=8000)console.log(`READER_IMAGE:${name}:${i/8000}:${preview.slice(i,i+8000)}`);
   const savedBefore=await page.evaluate(()=>JSON.parse(localStorage.getItem('plekai.reader.v1.reader-test%40example.invalid')));
   assert.equal(savedBefore.records.find(r=>r.kind==='highlight').note,'Моя збережена думка 💛');assert.ok(savedBefore.records.some(r=>r.kind==='bookmark'));
   await frame.locator('[data-action=close]').click();
   if(name==='desktop'){await page.evaluate(async()=>{await navigator.serviceWorker.ready;while(!navigator.serviceWorker.controller)await new Promise(r=>setTimeout(r,50));});await context.setOffline(true);}
   await page.reload();
   await page.getByRole('button',{name:'Продовжити читання',exact:true}).first().click();
   await frame.locator('mark').first().waitFor();
   assert.equal(await frame.locator('mark').first().textContent(),chosen.quote);
   if(name==='desktop')await context.setOffline(false);
   await frame.locator('body.dark').waitFor();
   await frame.locator('#top [data-action=hide]').click();await frame.locator('#restore').waitFor();
   await frame.locator('#restore').click();
   await frame.locator('[data-action=notes]').click();
   await page.getByRole('textbox',{name:'Пошук у нотатках і цитатах'}).fill('збережена думка');
   await page.getByText('Моя збережена думка 💛',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Відкрити місце у книзі',exact:true}).click();
   await frame.locator('mark').first().waitFor();
   const visible=await frame.locator('mark').first().evaluate(el=>{return [...el.getClientRects()].some(r=>r.width>1&&r.height>1&&r.right>0&&r.left<innerWidth);});assert.ok(visible,'Saved quote opens at its source location');
   await frame.locator('[data-action=close]').click();
   await page.goto(url+'/workbooks');
   await page.getByRole('button',{name:'Інтерактивні вправи',exact:true}).first().click();
   await page.getByRole('button',{name:'← До книжкової полиці',exact:true}).waitFor();
   assert.equal(errors.length,0,errors.join('\n'));
   console.log(`PASS ${name}: pagination, selection, highlight, note, bookmark, reflow, themes, restart, source link, exercises`);
   await context.close();
  }catch(error){if(page){console.log('DIAGNOSTICS',JSON.stringify(await page.evaluate(()=>({records:localStorage.getItem('plekai.reader.v1.reader-test%40example.invalid'),iframes:document.querySelectorAll('iframe').length,inputs:[...document.querySelectorAll('textarea')].map(e=>({value:e.value,readOnly:e.readOnly,focused:document.activeElement===e})),text:document.body.innerText.slice(-2000)}))));for(const f of page.frames().slice(1)){console.log('FRAME',JSON.stringify(await f.evaluate(()=>({marks:document.querySelectorAll('mark').length,notes:document.querySelectorAll('.note-icon').length,progress:document.getElementById('progress')?.textContent,text:document.body.innerText.slice(-300)})).catch(e=>({error:e.message}))));}}if(page)await page.screenshot({path:`test-results/failed-${name}.png`});throw error;}finally{await browser.close();}
 }
}finally{await new Promise(r=>server.close(r));}
