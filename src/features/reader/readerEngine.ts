// Isolated browser engine, stored as source to avoid bundler helper dependencies.
export const readerEngine = `function engine(initial) {
    const doc = document, pages = doc.getElementById('pages'), viewport = doc.getElementById('viewport');
    const colors = { yellow: '#F3DF89', green: '#B8D8B0', pink: '#EFC1CD', blue: '#B8D9EF', lavender: '#D5C5EB' };
    let records = initial.records, prefs = initial.preferences, page = 0, total = 1, width = 1;
    let saved = initial.point, selection, selectedId;
    const blocks = initial.book.sections.flatMap(s => s.blocks);
    const blockElements=new Map(), blockIndexes=new Map(blocks.map((b,i)=>[b.id,i]));
    function send(type, payload = {}) { const message = JSON.stringify({ type, bookId: initial.book.id, payload }); if (window.ReactNativeWebView)
        window.ReactNativeWebView.postMessage(message);
    else
        window.parent.postMessage(message, '*'); }
    function textPoint(node, offset) {
        const el = (node.nodeType === 1 ? node : node.parentElement)?.closest('[data-block]');
        if (!el)
            return;
        const r = doc.createRange();
        r.selectNodeContents(el);
        r.setEnd(node, offset);
        const fragment = r.cloneContents();
        fragment.querySelectorAll('[data-decoration]').forEach(n => n.remove());
        return { blockId: el.getAttribute('data-block'), offset: fragment.textContent?.length ?? 0 };
    }
    function locate(point) {
        const el = blockElements.get(point.blockId);
        if (!el)
            return;
        const walker=doc.createTreeWalker(el,NodeFilter.SHOW_TEXT);
        let remaining=point.offset,node,last;
        while((node=walker.nextNode())){if(node.parentElement?.closest('[data-decoration]'))continue;last=node;const length=node.textContent?.length??0;if(remaining<length)return {node,offset:remaining};remaining-=length;}
        if(last)return {node:last,offset:last.textContent.length};
    }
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
                    return { blockId: b.id, offset: offset + lo };
                }
                offset += len;
            }
        }
        return saved ?? { blockId: blocks[0]?.id ?? '', offset: 0 };
    }
    function progress() { saved = currentPoint(); const marked = records.some(r=>r.kind==='bookmark'&&r.anchor.start.blockId===saved.blockId&&Math.abs(r.anchor.start.offset-saved.offset)<2); doc.querySelector('[data-action=bookmark]').textContent=marked?'♥ Закладка':'♡ Закладка'; doc.getElementById('progress').textContent = \`\${page + 1} / \${total} · \${Math.round((page + 1) / total * 100)}%\`; send('position', { point: saved, page: page + 1, pages: total, percent: (page + 1) / total * 100 }); }
    function go(n) { page = Math.max(0, Math.min(total - 1, n)); pages.style.transform = \`translateX(\${-page * width}px)\`; requestAnimationFrame(progress); }
    function jump(point) { pages.style.transition='none';pages.style.transform = 'none'; const r = rect(point); page = r ? Math.floor(Math.max(0, r.left - pages.getBoundingClientRect().left) / width) : 0; go(page);requestAnimationFrame(()=>{pages.style.transition='';}); }
    function layout() { doc.body.className = prefs.theme + (prefs.controlsHidden ? ' quiet' : ''); viewport.style.top = (prefs.controlsHidden ? 20 : doc.getElementById('top').offsetHeight + 12) + 'px'; viewport.style.bottom = (prefs.controlsHidden ? 20 : doc.getElementById('bottom').offsetHeight + 12) + 'px'; width = viewport.clientWidth; pages.style.width = width + 'px'; pages.style.columnWidth = width + 'px'; pages.style.fontSize = prefs.fontSize + 'px'; doc.body.className = prefs.theme + (prefs.controlsHidden ? ' quiet' : ''); doc.getElementById('restore').hidden = !prefs.controlsHidden;doc.querySelector('[data-action=theme]').textContent='◐ '+({light:'Світла',sepia:'Сепія',dark:'Темна'})[prefs.theme]; requestAnimationFrame(() => { total = Math.max(1, Math.ceil(pages.scrollWidth / width)); if (saved)
        jump(saved);
    else
        go(page); }); }
    function render() {
        pages.replaceChildren();blockElements.clear();
        for (const s of initial.book.sections) {
            const section = doc.createElement('section');
            section.id = s.id;
            const heading = doc.createElement(s.level ? 'h2' : 'h1');
            heading.textContent = s.title;
            section.append(heading);
            for (const b of s.blocks) {
                if (b.image && /^(data:|blob:)/.test(b.image.uri)) {
                    const image = doc.createElement('img');
                    image.src = b.image.uri;
                    image.alt = b.image.alt;
                    image.style.maxWidth = '100%';
                    image.style.maxHeight = '70vh';
                    section.append(image);
                }
                const p = doc.createElement('p');
                p.dataset.block = b.id;blockElements.set(b.id,p);
                const boundaries=new Set([0,b.text.length]);
                const headings=[];const headingElements=new Map();
                for(const match of b.text.matchAll(/[^\\n]+(?:\\n|$)/g)) {
                    const line=match[0].trim();
                    if(line.length>=4&&line.length<160&&/\\p{Lu}/u.test(line)&&!/\\p{Ll}/u.test(line)){
                        const h={start:match.index,end:match.index+match[0].length};headings.push(h);boundaries.add(h.start);boundaries.add(h.end);
                    }
                }
                const relevant = records.filter(r => { const a = blockIndexes.get(r.anchor.start.blockId)??-1, z = blockIndexes.get(r.anchor.end.blockId)??-1, i = blockIndexes.get(b.id); return i >= a && i <= z && a >= 0; });
                for (const r of relevant) {
                    if (r.anchor.start.blockId === b.id)
                        boundaries.add(r.anchor.start.offset);
                    if (r.anchor.end.blockId === b.id)
                        boundaries.add(r.anchor.end.offset);
                }
                function appendNotes(at,parent=p) {
                    for (const record of relevant.filter(r=>r.note&&r.anchor.end.blockId===b.id&&r.anchor.end.offset===at)) {
                        const icon=doc.createElement('button');icon.textContent='✎';icon.className='note-icon';icon.dataset.decoration='true';icon.setAttribute('aria-label','Відкрити нотатку');icon.onclick=()=>send('edit',{id:record.id});parent.append(icon);
                    }
                }
                const cuts = [...boundaries].sort((a, b) => a - b);
                appendNotes(0);
                for (let i = 0; i < cuts.length - 1; i++) {
                    const a = cuts[i], z = cuts[i + 1];
                    const r = relevant.slice().reverse().find(r => r.kind === 'highlight' && (r.anchor.start.blockId !== b.id || r.anchor.start.offset <= a) && (r.anchor.end.blockId !== b.id || r.anchor.end.offset >= z));
                    const node = r ? doc.createElement('mark') : doc.createElement('span');
                    // Soft PDF line breaks reflow as spaces in CSS. Paragraph gaps retain
                    // their exact original whitespace nodes, so anchor offsets never change.
                    for(const part of b.text.slice(a,z).split(/(\\n[ \\t]*\\n(?:[ \\t]*\\n)*)/)) {
                        if(!part)continue;
                        if(/^\\n[ \\t]*\\n/.test(part)){const gap=doc.createElement('span');gap.className='paragraph-break';gap.textContent=part;node.append(gap);}
                        else node.append(doc.createTextNode(part));
                    }
                    if (r) {node.style.background=(colors[r.color??'yellow']+'80');node.dataset.record=r.id;}
                    const heading=headings.find(h=>h.start<=a&&h.end>=z);let parent=p;
                    if(heading){parent=headingElements.get(heading.start);if(!parent){parent=doc.createElement('span');parent.className='source-heading';headingElements.set(heading.start,parent);p.append(parent);}}
                    parent.append(node);appendNotes(z,parent);
                }
                section.append(p);
            }
            pages.append(section);
        }
        layout();
    }
    for (const s of initial.book.sections) {
        const btn = doc.createElement('button');
        btn.textContent = (s.level ? '    ' : '') + s.title;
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
    doc.addEventListener('selectionchange', () => { const s = window.getSelection(); if (!s || s.isCollapsed || !s.rangeCount)
        return; const r = s.getRangeAt(0), start = textPoint(r.startContainer, r.startOffset), end = textPoint(r.endContainer, r.endOffset); if (start && end) {
        selection = { start, end };
        selectedId = undefined;
        doc.getElementById('selection').hidden = false;
    } });
    function openMark(id) {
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
        const action = target.closest('[data-action]')?.getAttribute('data-action');
        if (!action)
            return;
        if (action === 'next')
            go(page + 1);
        if (action === 'prev')
            go(page - 1);
        if (action === 'close')
            send('close');
        if (action === 'notes')
            send('notes');
        if (action === 'toc') {
            const el = doc.getElementById('toc');
            el.hidden = !el.hidden;
        }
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
        if (['smaller', 'larger', 'theme', 'hide'].includes(action)) {
            saved = currentPoint();
            prefs = { ...prefs, fontSize: Math.min(32, Math.max(14, prefs.fontSize + (action === 'larger' ? 1 : action === 'smaller' ? -1 : 0))), theme: action === 'theme' ? ['light', 'sepia', 'dark'][(['light', 'sepia', 'dark'].indexOf(prefs.theme) + 1) % 3] : prefs.theme, controlsHidden: action === 'hide' ? !prefs.controlsHidden : prefs.controlsHidden };
            send('preferences', prefs);
            layout();
        }
    });
    let touch;
    viewport.addEventListener('touchstart', e => { touch = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }, { passive: true });
    viewport.addEventListener('touchend', e => { if (!touch || !window.getSelection()?.isCollapsed)
        return; const dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y; if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5)
        go(page + (dx < 0 ? 1 : -1)); touch = undefined; });
    doc.addEventListener('keydown', e => { if(e.key==='Escape'){send('close');return;} if (e.key === 'ArrowRight' || e.key === 'PageDown')
        go(page + 1); if (e.key === 'ArrowLeft' || e.key === 'PageUp')
        go(page - 1); });
    window.readerSync = (next) => { saved = next.point ?? currentPoint(); records = next.records; render(); };
    window.addEventListener('message', e => { if (e.source !== window.parent || typeof e.data !== 'string')
        return; try {
        const next = JSON.parse(e.data);
        if (Array.isArray(next.records))
            window.readerSync(next);
    }
    catch { } });
    const resize=new ResizeObserver(() => layout());resize.observe(viewport);resize.observe(doc.getElementById('top'));resize.observe(doc.getElementById('bottom'));
    render();
    send('ready');
}`;
