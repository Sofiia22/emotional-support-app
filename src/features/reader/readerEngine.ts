// Isolated browser engine; no bundler-scoped helpers.
export const readerEngine = `function engine(initial, createPageCurl) {
    const doc = document, pages = doc.getElementById('pages'), viewport = doc.getElementById('viewport');
    const colors = { yellow: '#F3DF89', green: '#B8D8B0', pink: '#EFC1CD', blue: '#B8D9EF', lavender: '#D5C5EB' };
    let records = initial.records, prefs = {...initial.preferences,lineHeight:initial.preferences.lineHeight??1.6}, page = 0, total = 1, width = 1;
    let saved = initial.point, selection, selectedId;
    const blocks = initial.book.sections.flatMap(s => s.blocks);
    doc.getElementById('book-title').textContent=initial.book.title;
    const hyphenCache=new Map();
    const blockElements=new Map(), blockIndexes=new Map(blocks.map((b,i)=>[b.id,i]));
    function send(type, payload = {}) { const message = JSON.stringify({ type, bookId: initial.book.id, payload }); if (window.ReactNativeWebView)
        window.ReactNativeWebView.postMessage(message);
    else
        window.parent.postMessage(message, '*'); }
    function textPoint(node,offset){
        const element=(node.nodeType===1?node:node.parentElement)?.closest('[data-source-start]');if(!element)return;
        const block=element.closest('[data-block]'),r=doc.createRange();r.selectNodeContents(element);r.setEnd(node,offset);const clone=r.cloneContents();clone.querySelectorAll('[data-decoration]').forEach(n=>n.remove());return {blockId:block.dataset.block,offset:Number(element.dataset.sourceStart)+(clone.textContent?.length??0)};
    }
    function locate(point){
        const block=blockElements.get(point.blockId);if(!block)return;
        const sources=[...block.querySelectorAll('[data-source-start]')];const element=sources.find(e=>Number(e.dataset.sourceStart)<=point.offset&&Number(e.dataset.sourceEnd)>point.offset)??sources.find(e=>Number(e.dataset.sourceEnd)===point.offset);if(!element)return;
        const walker=doc.createTreeWalker(element,NodeFilter.SHOW_TEXT);let remaining=point.offset-Number(element.dataset.sourceStart),node,last;
        while((node=walker.nextNode())){if(node.parentElement?.closest('[data-decoration]'))continue;last=node;const length=node.textContent?.length??0;if(remaining<length)return {node,offset:remaining};remaining-=length;}
        if(last)return {node:last,offset:last.textContent.length};
    }
    const anchorRanges=r=>r.anchor.segments??[r.anchor];
    function rect(point) {
        const source=blocks[blockIndexes.get(point.blockId)];if(!source)return;
        let offset=Math.min(point.offset,Math.max(0,source.text.length-1));
        while(offset<source.text.length-1&&/\\s/.test(source.text[offset]))offset++;
        if(/\\s/.test(source.text[offset]??''))while(offset>0&&/\\s/.test(source.text[offset]))offset--;
        const p=locate({blockId:point.blockId,offset});if(!p)return;
        const r=doc.createRange();r.setStart(p.node,p.offset);r.setEnd(p.node,Math.min(p.node.textContent.length,p.offset+1));
        return Array.from(r.getClientRects()).find(v=>v.height>0&&v.width>0)??r.getBoundingClientRect();
    }
    function currentPoint() {
        const origin = pages.getBoundingClientRect().left, target = page * width;
        for (const b of blocks) {
            const el = blockElements.get(b.id);
            if (!el)
                continue;
            const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            let node, offset = 0;
            while ((node = walker.nextNode())) {
                if (node.parentElement?.closest('[data-decoration]'))
                    continue;
                const len = node.textContent?.length ?? 0;
                const r = doc.createRange();
                r.selectNodeContents(node);
                const rs = Array.from(r.getClientRects());
                if (rs.some(v => v.right - origin > target + 1 && v.left - origin < target + width && v.bottom > viewport.getBoundingClientRect().top)) {
                    let lo = 0, hi = len;
                    while (lo < hi) {
                        const mid = Math.floor((lo + hi) / 2);
                        r.setStart(node, mid);
                        r.setEnd(node, len);
                        const a=Array.from(r.getClientRects()).find(v=>v.width>0&&v.height>0)??r.getBoundingClientRect();
                        if (a.right - origin <= target)
                            lo = mid + 1;
                        else
                            hi = mid;
                    }
                    return textPoint(node,lo)??{blockId:b.id,offset:offset+lo};
                }
                offset += len;
            }
        }
        return saved ?? { blockId: blocks[0]?.id ?? '', offset: 0 };
    }
    function progress() {
        saved=currentPoint();const marked=records.some(r=>r.kind==='bookmark'&&r.anchor.start.blockId===saved.blockId&&Math.abs(r.anchor.start.offset-saved.offset)<2);
        const bookmark=doc.querySelector('[data-action=bookmark]');bookmark.setAttribute('aria-pressed',String(marked));
        doc.getElementById('progress').textContent=\`\${page+1} / \${total} · \${Math.round((page+1)/total*100)}%\`;
        doc.getElementById('progress-fill').style.width=((page+1)/total*100)+'%';
        send('position',{point:saved,page:page+1,pages:total,percent:(page+1)/total*100});
    }
    const curl = createPageCurl(viewport, pages, doc.getElementById('page-turn'));
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let turn, gesture, frame, preparation, queuedDirection;
    function place(index) {
        viewport.scrollLeft=0;
        pages.style.transform='translateX('+(-index*width)+'px)';
    }
    function preparePage() {
        cancelAnimationFrame(preparation);
        if(reducedMotion.matches)return;
        const index=page;
        curl.retain(index);
        const nearby=[index,index+1,index-1].filter(candidate=>candidate>=0&&candidate<total);
        function prepareNext(){
            if(turn||page!==index)return;
            const candidate=nearby.shift();
            if(candidate===undefined)return;
            curl.prepare(candidate,candidate-index);
            if(nearby.length)preparation=requestAnimationFrame(prepareNext);
        }
        preparation=requestAnimationFrame(prepareNext);
    }
    function finish(commit) {
        cancelAnimationFrame(frame);
        const pending=turn;
        turn=undefined;
        curl.hide();
        if(commit&&pending)page=pending.target;
        place(page);
        preparePage();
        requestAnimationFrame(progress);
    }
    function startTurn(target, y) {
        if(!curl.begin(page,Math.sign(target-page),y))return false;
        turn={target, value:0};
        place(target);
        return true;
    }
    function settle(commit) {
        const active=turn;
        const from=active.value, to=commit?1:0;
        const duration=Math.max(130,450*Math.abs(to-from));
        const start=performance.now();
        function tick(now){
            const t=Math.min(1,(now-start)/duration);
            const eased=t*t*(3-2*t);
            active.value=from+(to-from)*eased;
            curl.draw(active.value);
            if(t<1)frame=requestAnimationFrame(tick);
            else {
                finish(commit);
                const pendingDirection=queuedDirection;
                queuedDirection=undefined;
                if(pendingDirection)requestAnimationFrame(()=>stepPage(pendingDirection));
            }
        }
        frame=requestAnimationFrame(tick);
    }
    function stepPage(direction) {
        if(gesture)return;
        if(turn){queuedDirection=direction;return;}
        go(page+direction);
    }
    function go(n) {
        if(gesture)return;
        if(turn)finish(true);
        const next=Math.max(0,Math.min(total-1,n));
        if(next!==page&&!reducedMotion.matches&&startTurn(next,viewport.clientHeight*.5)){
            settle(true);
            return;
        }
        page=next;
        place(page);
        preparePage();
        requestAnimationFrame(progress);
    }
    function jump(point) {
        cancelAnimationFrame(frame);
        turn=undefined;
        gesture=undefined;
        queuedDirection=undefined;
        curl.hide();
        pages.style.transform='none';
        const r=rect(point);
        page=r?Math.min(total-1,Math.floor(Math.max(0,r.left-pages.getBoundingClientRect().left)/width)):0;
        place(page);
        preparePage();
        requestAnimationFrame(progress);
    }
    for(const edge of viewport.querySelectorAll('.curl-edge')){
        const direction=edge.classList.contains('right')?1:-1;
        edge.addEventListener('pointerdown',e=>{
            const target=page+direction;
            if(e.button!==0||turn||gesture||target<0||target>=total||window.getSelection()?.toString())return;
            const y=e.clientY-viewport.getBoundingClientRect().top;
            gesture={id:e.pointerId,x:e.clientX,time:performance.now(),value:0,target,y};
            e.preventDefault();
            edge.setPointerCapture(e.pointerId);
        });
        edge.addEventListener('pointermove',e=>{
            if(gesture?.id!==e.pointerId)return;
            const distance=direction*(gesture.x-e.clientX);
            gesture.value=Math.max(0,distance/width);
            if(!turn&&distance>3&&!reducedMotion.matches)startTurn(gesture.target,gesture.y);
            if(!turn)return;
            turn.value=curl.dragProgress(distance);
            cancelAnimationFrame(frame);
            const y=e.clientY-viewport.getBoundingClientRect().top;
            frame=requestAnimationFrame(()=>{if(turn)curl.draw(turn.value,y);});
        });
        const end=e=>{
            if(gesture?.id!==e.pointerId)return;
            const released=gesture;
            gesture=undefined;
            const fast=released.value>.07&&performance.now()-released.time<230;
            const commit=e.type==='pointerup'&&(released.value>=.34||fast);
            cancelAnimationFrame(frame);
            if(turn)settle(commit);
            else if(commit)go(released.target);
        };
        edge.addEventListener('pointerup',end);
        edge.addEventListener('pointercancel',end);
        edge.addEventListener('lostpointercapture',end);
    }
    function layout(){
        curl.invalidate();
        doc.body.className=prefs.theme+(prefs.controlsHidden?' quiet':'');
        viewport.style.top=(prefs.controlsHidden?30:doc.getElementById('top').offsetHeight+23)+'px';viewport.style.bottom=(prefs.controlsHidden?30:doc.getElementById('bottom').offsetHeight+20)+'px';
        width=viewport.clientWidth;pages.style.width=width+'px';pages.style.columnWidth=width+'px';pages.style.fontSize=prefs.fontSize+'px';pages.style.lineHeight=String(prefs.lineHeight??1.6);
        doc.getElementById('restore').hidden=!prefs.controlsHidden;doc.getElementById('font-value').textContent=prefs.fontSize+' px';
        doc.querySelectorAll('[data-leading]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.leading)===(prefs.lineHeight??1.6))));doc.querySelectorAll('[data-theme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.theme===prefs.theme)));
        requestAnimationFrame(()=>{total=Math.max(1,Math.ceil(pages.scrollWidth/width));if(saved)jump(saved);else go(page);});
    }
    function closePanels(except){for(const id of ['more','settings','toc'])if(id!==except)doc.getElementById(id).hidden=true;}
    function togglePanel(id){
        const panel=doc.getElementById(id);
        const opening=panel.hidden;
        closePanels(id);
        if(opening){
            window.getSelection()?.removeAllRanges();
            doc.getElementById('selection').hidden=true;
        }
        panel.hidden=!opening;
    }
    function changePreferences(patch){saved=currentPoint();prefs={...prefs,...patch};send('preferences',prefs);layout();}
    function sourceRuns(b,initialMode){
        const stops=new Set([0,b.text.length,...(b.layout?.paragraphStarts??[])]),kinds=new Map();let mode=initialMode;for(const region of b.layout?.columns??[])for(const span of region.spans){stops.add(span.start);stops.add(span.end);}
        const known=/^(Слово (?:Життя|життя)|Голос досвіду|Практика на сьогодні|Діалог (?:із|з) собою|Розмова з Богом|Замикання|Як я почуваюся.*|Божий дизайн.*|СЛОВО ВІД АВТОРКИ|Слово від авторки|Примітки|Зміст|Слово наостанок)$/u;
        for(const m of b.text.matchAll(/[^\\n]+(?:\\n|$)/g)){
            const line=m[0].trim(),start=m.index,end=start+m[0].length;
            if(known.test(line)||/^КРОК \\d+/u.test(line)||(line.length>=4&&line.length<150&&/\\p{Lu}/u.test(line)&&!/\\p{Ll}/u.test(line))){stops.add(start);stops.add(end);kinds.set(start,'heading');}
            else if(/^(?:[•●▪☐]|[-–]\\s|\\d+[.)]\\s)/u.test(line)){stops.add(start);kinds.set(start,'list-item');}
            else if(/^\\d{1,3}$/.test(line)&&end>=b.text.trimEnd().length){stops.add(start);kinds.set(start,'folio');}
        }
        for(const m of b.text.matchAll(/\\n[ \\t]*\\n(?:[ \\t]*\\n)*/g))stops.add(m.index+m[0].length);
        const cuts=[...stops].filter(v=>v>=0&&v<=b.text.length).sort((a,b)=>a-b),runs=[];let lastHeading='';
        for(let i=0;i<cuts.length-1;i++){
            const start=cuts[i],end=cuts[i+1],text=b.text.slice(start,end),label=text.trim();let kind=kinds.get(start)??'paragraph';if(!label){runs.push({start,end,kind:'whitespace',mode:mode==='practice'||mode==='reflection'?mode:'body'});continue;}
            if(kind==='heading'){
                if(/^Практика на сьогодні|^Розмова з Богом|^Замикання/.test(label))mode='practice';
                else if(/^Діалог .*собою|^Як я почуваюся/.test(label))mode='reflection';
                else if(/^Слово [Жж]иття/.test(label))mode='verse';
                else if(/^Голос досвіду/.test(label))mode='quote';else mode='body';lastHeading=label;
            }else if(mode==='verse'){kind=label.startsWith('«')?'verse':'paragraph';mode='body';}
            else if(mode==='quote'){kind='quote';}
            else if(lastHeading==='Практика на сьогодні'&&label.length<85&&!/[.!?:;]$/.test(label)&&!label.includes('\\n')){kind='subheading';lastHeading='';}
            runs.push({start,end,kind,mode:mode==='practice'||mode==='reflection'?mode:'body'});
        }
        let ordered=runs;
        for(const region of b.layout?.columns??[]){const inside=ordered.filter(r=>r.start>=region.start&&r.end<=region.end);if(!inside.length)continue;for(const run of inside){const span=region.spans.find(p=>p.start<=run.start&&p.end>=run.end);run.column=span?.column??0;run.columnGroup=region.start+':'+run.column;run.kind='column-fragment';}inside.sort((a,b)=>a.column-b.column||a.start-b.start);const first=ordered.findIndex(r=>r.start===region.start);ordered=[...ordered.slice(0,first),...inside,...ordered.slice(first+inside.length)];}
        return {runs:ordered,mode};
    }
    function hyphenPositions(b){
        if(hyphenCache.has(b.id))return hyphenCache.get(b.id);const positions=new Set();
        if(window.plekaiHyphenator)for(const m of b.text.matchAll(/[А-Яа-яІіЇїЄєҐґ][А-Яа-яІіЇїЄєҐґ’ʼ']{5,}/gu)){
            const parts=window.plekaiHyphenator.hyphenate(m[0].replace(/[ʼ']/g,'’'));let offset=m.index;
            for(const part of parts.slice(0,-1)){offset+=part.length;positions.add(offset);}
        }hyphenCache.set(b.id,positions);return positions;
    }
    function appendSource(parent,b,a,z){
        const breaks=[...hyphenPositions(b)].filter(n=>n>a&&n<=z).sort((a,b)=>a-b);let cursor=a;
        for(const at of breaks){parent.append(doc.createTextNode(b.text.slice(cursor,at)));const soft=doc.createElement('span');soft.dataset.decoration='hyphen';soft.className='soft-hyphen';soft.setAttribute('aria-hidden','true');soft.textContent='\\u00ad';parent.append(soft);cursor=at;}
        if(cursor<z)parent.append(doc.createTextNode(b.text.slice(cursor,z)));
    }
    function render(){
        pages.replaceChildren();blockElements.clear();
        for(const sectionData of initial.book.sections){
            const section=doc.createElement('section');section.id=sectionData.id;const heading=doc.createElement(sectionData.level?'h2':'h1');heading.textContent=sectionData.title;section.append(heading);let flowMode='body';
            for(const b of sectionData.blocks){
                if(b.image&&/^(data:|blob:)/.test(b.image.uri)){const image=doc.createElement('img');image.src=b.image.uri;image.alt=b.image.alt;image.style.maxWidth='100%';image.onload=layout;section.append(image);}
                const p=doc.createElement('div');p.className='source-block';p.dataset.block=b.id;blockElements.set(b.id,p);
                const relevant=records.filter(r=>anchorRanges(r).some(part=>{const a=blockIndexes.get(part.start.blockId)??-1,z=blockIndexes.get(part.end.blockId)??-1,i=blockIndexes.get(b.id);return i>=a&&i<=z&&a>=0;}));
                const plan=sourceRuns(b,flowMode);flowMode=plan.mode;let box,boxMode;const columnContainers=new Map();
                function appendNotes(at,parent){for(const r of relevant.filter(r=>r.note&&r.anchor.end.blockId===b.id&&r.anchor.end.offset===at)){const icon=doc.createElement('button');icon.className='note-icon';icon.textContent='✎';icon.dataset.decoration='note';icon.setAttribute('aria-label','Відкрити нотатку');icon.onclick=()=>send('edit',{id:r.id});parent.append(icon);}}
                appendNotes(0,p);
                for(const run of plan.runs){
                    let parent=p;
                    if(run.mode==='practice'||run.mode==='reflection'){if(boxMode!==run.mode){box=doc.createElement('span');box.className=run.mode==='practice'?'practice-block':'reflection-block';p.append(box);boxMode=run.mode;}parent=box;}else{boxMode=undefined;box=undefined;}
                    let container=run.columnGroup?columnContainers.get(run.columnGroup):undefined;if(!container){container=doc.createElement('span');container.className=({'heading':'source-heading','subheading':'source-subheading','list-item':'source-list-item','verse':'verse-block','quote':'quote-block','folio':'source-folio','whitespace':'source-whitespace'})[run.kind]??'source-paragraph';if(run.columnGroup){columnContainers.set(run.columnGroup,container);container.dataset.columnGroup=run.columnGroup;}parent.append(container);}
                    if(run.kind==='heading'||run.kind==='subheading'){container.setAttribute('role','heading');container.setAttribute('aria-level',run.kind==='heading'?'2':'3');}
                    if(run.kind==='list-item')container.setAttribute('role','listitem');
                    const bounds=new Set([run.start,run.end]);for(const r of relevant)for(const part of anchorRanges(r)){if(part.start.blockId===b.id&&part.start.offset>run.start&&part.start.offset<run.end)bounds.add(part.start.offset);if(part.end.blockId===b.id&&part.end.offset>run.start&&part.end.offset<run.end)bounds.add(part.end.offset);}
                    const cuts=[...bounds].sort((a,b)=>a-b);
                    for(let i=0;i<cuts.length-1;i++){const a=cuts[i],z=cuts[i+1];const r=relevant.slice().reverse().find(r=>r.kind==='highlight'&&anchorRanges(r).some(part=>(part.start.blockId!==b.id||part.start.offset<=a)&&(part.end.blockId!==b.id||part.end.offset>=z)));const node=doc.createElement(r?'mark':'span');node.dataset.sourceStart=String(a);node.dataset.sourceEnd=String(z);if(r){node.dataset.record=r.id;node.style.background=colors[r.color??'yellow']+'80';}appendSource(node,b,a,z);container.append(node);appendNotes(z,container);}
                }
                if(b.sourcePage&&!plan.runs.some(r=>r.kind==='folio')){const folio=doc.createElement('span');folio.className='source-folio';folio.dataset.decoration='folio';folio.textContent='PDF · '+b.sourcePage;p.append(folio);}
                section.append(p);
            }pages.append(section);
        }layout();
    }
    for (const s of initial.book.sections) {
        const btn = doc.createElement('button');
        btn.textContent=s.title;if(s.level)btn.style.paddingLeft='24px';
        btn.onclick = () => { const b = s.blocks[0]; if (b)
            jump({ blockId: b.id, offset: 0 }); doc.getElementById('toc').hidden = true; };
        doc.getElementById('chapters').append(btn);
    }
    for (const [color, fill] of Object.entries(colors)) {
        const btn = doc.createElement('button');
        btn.style.background = fill;
        btn.setAttribute('aria-label',({yellow:'Жовтий',green:'Зелений',pink:'Рожевий',blue:'Блакитний',lavender:'Лавандовий'})[color]);
        btn.onclick = () => { if (selection)
            send('highlight', { anchor: selection, color, id: selectedId }); doc.getElementById('selection').hidden = true; window.getSelection()?.removeAllRanges(); };
        doc.getElementById('colors').append(btn);
    }
    doc.addEventListener('selectionchange',()=>{
        if(gesture||turn||['more','settings','toc'].some(id=>!doc.getElementById(id).hidden))return;
        const selected=window.getSelection();if(!selected||selected.isCollapsed||!selected.rangeCount)return;const range=selected.getRangeAt(0),pieces=[];
        for(const el of pages.querySelectorAll('[data-source-start]')){
            if(!range.intersectsNode(el))continue;
            const blockId=el.closest('[data-block]').dataset.block;let start={blockId,offset:Number(el.dataset.sourceStart)},end={blockId,offset:Number(el.dataset.sourceEnd)};
            if(el.contains(range.startContainer))start=textPoint(range.startContainer,range.startOffset)??start;
            if(el.contains(range.endContainer))end=textPoint(range.endContainer,range.endOffset)??end;
            if(start.offset>=end.offset)continue;const prev=pieces.at(-1);if(prev&&prev.end.blockId===start.blockId&&prev.end.offset===start.offset)prev.end=end;else pieces.push({start,end});
        }
        if(pieces.length){selection={start:pieces[0].start,end:pieces.at(-1).end,segments:pieces};selectedId=undefined;doc.getElementById('selection').hidden=false;}
    });
    function openMark(id) {
        closePanels();
        const record=records.find(r=>r.id===id);if(!record)return;
        selectedId=id;selection=record.anchor;doc.getElementById('selection').hidden=false;
    }
    // WebKit may suppress synthetic clicks while dismissing native selection.
    // A short, stationary pointer gesture still opens an existing marker.
    let pointerStart;
    doc.addEventListener('pointerdown',e=>{pointerStart={id:e.target.closest?.('[data-record]')?.dataset.record,x:e.clientX,y:e.clientY,time:Date.now()};});
    doc.addEventListener('pointerup',e=>{const start=pointerStart;pointerStart=undefined;if(start?.id&&Date.now()-start.time<450&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<12&&e.target.closest?.('[data-record]')?.dataset.record===start.id)openMark(start.id);});
    doc.addEventListener('click', e => {
        const target = e.target;
        const mark = target.closest('[data-record]');
        if (mark && !window.getSelection()?.toString()) {
            selectedId = mark.dataset.record;
            selection = records.find(r => r.id === selectedId)?.anchor;
            doc.getElementById('selection').hidden = false;
            return;
        }
        const leading=target.closest('[data-leading]')?.dataset.leading,theme=target.closest('[data-theme]')?.dataset.theme;
        if(leading){changePreferences({lineHeight:Number(leading)});return;}if(theme){changePreferences({theme});return;}
        const action=target.closest('[data-action]')?.getAttribute('data-action');
        if(!action){if(!target.closest('aside')&&['more','settings','toc'].some(id=>!doc.getElementById(id).hidden)){closePanels();return;}const r=viewport.getBoundingClientRect();if(viewport.contains(target)&&!target.closest('button,mark,[data-decoration],input,textarea')&&!window.getSelection()?.toString()&&doc.getElementById('selection').hidden&&['more','settings','toc'].every(id=>doc.getElementById(id).hidden)&&Date.now()>(window.readerSwipedUntil??0)&&e.clientX>r.left+width*.3&&e.clientX<r.left+width*.7&&e.clientY>r.top+r.height*.3&&e.clientY<r.bottom-r.height*.3)changePreferences({controlsHidden:!prefs.controlsHidden});return;}
        if(['more','settings','toc'].includes(action)){togglePanel(action);return;}
        if (action === 'next')
            stepPage(1);
        if (action === 'prev')
            stepPage(-1);
        if (action === 'close')
            send('close');
        if (action === 'notes')
            send('notes');
        
        if (action === 'bookmark')
            send('bookmark', { point: currentPoint() });
        if (action === 'note')
            send('note', { point: currentPoint() });
        if (action === 'selection-note' && selection) { send('note', { anchor: selection, id: selectedId }); doc.getElementById('selection').hidden=true;window.getSelection()?.removeAllRanges(); }
        if (action === 'delete' && selectedId) {
            send('remove', { id: selectedId });
            doc.getElementById('selection').hidden = true;
        }
        if (action === 'dismiss') {
            doc.getElementById('selection').hidden = true;
            window.getSelection()?.removeAllRanges();
        }
        if(action==='smaller'||action==='larger')changePreferences({fontSize:Math.min(32,Math.max(14,prefs.fontSize+(action==='larger'?1:-1)))});
        if(action==='hide'){closePanels();changePreferences({controlsHidden:!prefs.controlsHidden});}

    });
    let touch;
    viewport.addEventListener('touchstart', e => { touch = e.target.closest('.curl-edge,button,mark,input,textarea')?undefined:{ x: e.touches[0].clientX, y: e.touches[0].clientY }; }, { passive: true });
    viewport.addEventListener('touchend', e => { if (!touch || !window.getSelection()?.isCollapsed)
        return; const dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y; if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.5){window.readerSwipedUntil=Date.now()+500;stepPage(dx<0?1:-1);} touch = undefined; });
    doc.addEventListener('keydown', e => { if(e.key==='Escape'){send('close');return;} if ((e.key === 'ArrowRight' || e.key === 'PageDown') && !e.target.closest?.('input,textarea,[contenteditable]'))
        stepPage(1); if ((e.key === 'ArrowLeft' || e.key === 'PageUp') && !e.target.closest?.('input,textarea,[contenteditable]'))
        stepPage(-1); });
    window.readerSync = (next) => { saved = next.point ?? currentPoint(); records = next.records; render(); };
    window.addEventListener('message', e => { if (e.source !== window.parent || typeof e.data !== 'string')
        return; try {
        const next = JSON.parse(e.data);
        if (Array.isArray(next.records))
            window.readerSync(next);
    }
    catch { } });
    const resize=new ResizeObserver(() => requestAnimationFrame(layout));resize.observe(viewport);resize.observe(doc.getElementById('top'));resize.observe(doc.getElementById('bottom'));
    render();doc.fonts?.ready.then(()=>layout());
    send('ready');
}`;
