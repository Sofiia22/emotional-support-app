import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
const root=process.argv[2]??'dist';
async function walk(dir){return (await Promise.all((await readdir(dir,{withFileTypes:true})).map(async e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)]))).flat();}
const files=(await walk(root)).filter(p=>!p.endsWith('.map')&&!p.endsWith('reader-sw.js'));
const hash=createHash('sha256');for(const file of files)hash.update(await readFile(file));
const urls=files.map(p=>'/'+relative(root,p).split('\\').join('/'));
const worker=`const CACHE='plekai-books-${hash.digest('hex').slice(0,16)}';
const FILES=${JSON.stringify(urls)};
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin)return;let path=url.pathname;if(event.request.mode==='navigate'&&!path.split('/').pop().includes('.'))path=path==='/'?'/index.html':path.replace(/\\/$/,'')+'.html';if(!FILES.includes(path))return;event.respondWith(caches.open(CACHE).then(async cache=>{if(event.request.mode!=='navigate'){const saved=await cache.match(path);if(saved)return saved;}try{const response=await fetch(event.request);if(response.ok)await cache.put(path,response.clone());return response;}catch{const saved=await cache.match(path);if(saved)return saved;throw Error('Offline file unavailable');}}));});`;
await writeFile(join(root,'reader-sw.js'),worker);
console.log(`Offline reader: ${files.length} static files cached per build; private notes stay in local storage.`);
