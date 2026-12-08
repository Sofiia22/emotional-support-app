// Embedded in the same isolated document on all platforms.
export const pageCurlScript = `function createPageCurl(viewport, pages, layer) {
    const count = 44;
    const strips = Array.from({length: count}, () => {
        const panel = document.createElement('div');
        panel.className = 'curl-panel';
        for (const side of ['front', 'back']) {
            const face = document.createElement('div');
            face.className = 'curl-face curl-' + side;
            panel.append(face);
        }
        layer.append(panel);
        return panel;
    });
    const shadow = document.createElement('div');
    shadow.className = 'curl-shadow';
    layer.before(shadow);
    shadow.hidden = true;
    const textures = new Map();
    let width, height, direction, origin, paper;

    function prepare(index, offset) {
        if (textures.has(index)) return;
        width = viewport.clientWidth;
        height = viewport.clientHeight;
        if (!width || !height) return;
        const rect = viewport.getBoundingClientRect();
        const left = rect.left + viewport.clientLeft + offset * width, top = rect.top + viewport.clientTop;
        const canvas = document.createElement('canvas');
        const scale = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.ceil(width * scale);
        canvas.height = Math.ceil(height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.scale(scale, scale);
        paper = getComputedStyle(viewport).backgroundColor;
        ctx.fillStyle = paper;
        ctx.fillRect(0, 0, width, height);
        const visible = r => r.right > left && r.left < left + width && r.bottom > top && r.top < top + height;
        const range = document.createRange();
        const paintBoxes = selector => {
            for (const element of pages.querySelectorAll(selector)) {
                const boxes = Array.from(element.getClientRects()).filter(visible);
                if (!boxes.length) continue;
                const css = getComputedStyle(element);
                ctx.fillStyle = css.backgroundColor;
                for (const r of boxes) ctx.fillRect(r.left-left, r.top-top, r.width, r.height);
            }
        };
        paintBoxes('.practice-block,.reflection-block,mark');
        for (const block of pages.querySelectorAll('h1,h2,[data-block],img')) {
            if (!Array.from(block.getClientRects()).some(visible)) continue;
            if (block.tagName === 'IMG') {
                const box = block.getBoundingClientRect();
                if (block.complete && block.naturalWidth) ctx.drawImage(block,box.left-left,box.top-top,box.width,box.height);
                continue;
            }
            const nodes = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
            while (nodes.nextNode()) {
                const node = nodes.currentNode;
                if (node.parentElement.closest('.soft-hyphen') || !node.length || !node.data.trim()) continue;
                range.selectNodeContents(node);
                if (!Array.from(range.getClientRects()).some(visible)) continue;
                const css = getComputedStyle(node.parentElement);
                ctx.font = [css.fontStyle,css.fontWeight,css.fontSize,css.fontFamily].join(' ');
                ctx.fillStyle = css.color;
                ctx.textBaseline = 'middle';
                // Preserve the laid-out line breaks and justified spacing.
                const words = node.data.matchAll(/[^\\s]+/g);
                for (const word of words) {
                    range.setStart(node,word.index);
                    range.setEnd(node,word.index+word[0].length);
                    const boxes = Array.from(range.getClientRects());
                    if (boxes.length === 1) {
                        const r = boxes[0];
                        if (visible(r)) ctx.fillText(word[0],r.left-left,r.top-top+r.height/2,r.width || 1);
                    } else {
                        for(let i=word.index;i<word.index+word[0].length;i++){
                            range.setStart(node,i);range.setEnd(node,i+1);
                            const r=range.getBoundingClientRect();
                            if(visible(r))ctx.fillText(node.data[i],r.left-left,r.top-top+r.height/2,r.width||1);
                        }
                    }
                }
            }
        }
        try { textures.set(index, canvas.toDataURL()); } catch { /* A blocked image may taint the canvas. */ }
    }

    function begin(index, dir, y) {
        const texture = textures.get(index);
        if (!texture) return false;
        direction = dir;
        origin = Math.max(0, Math.min(height, y));
        layer.style.perspectiveOrigin = '50% ' + origin + 'px';
        layer.style.setProperty('--curl-paper',paper);
        const step = width/count;
        strips.forEach((strip,i) => {
            const x=i*step;
            strip.style.width=(step+(i===count-1?0:.28))+'px';
            strip.style.left='0';
            strip.firstChild.style.backgroundImage='url('+texture+')';
            strip.firstChild.style.backgroundSize=width+'px '+height+'px';
            strip.firstChild.style.backgroundPosition=(-x)+'px 0';
        });
        layer.hidden=false;
        shadow.hidden=false;
        draw(0);
        return true;
    }

    function draw(progress, y=origin) {
        origin = Math.max(0, Math.min(height, y));
        layer.style.perspectiveOrigin = '50% ' + origin + 'px';
        const radius = width*.15;
        const fold = width*(1-1.24*progress);
        const step = width/count;
        const shadowWidth = radius*2.4;
        const crest = fold+radius;
        const shadowX = direction===1?crest-shadowWidth/2:width-crest-shadowWidth/2;
        shadow.style.width = shadowWidth+'px';
        shadow.style.transform = 'translateX('+shadowX+'px)';
        shadow.style.opacity = String(Math.sin(progress*Math.PI)*.28);
        const project = u => {
            const distance = u-fold;
            if(distance<=0)return [u,0];
            const angle=Math.min(Math.PI,distance/radius);
            return [
                fold+radius*Math.sin(angle)-Math.max(0,distance-Math.PI*radius),
                radius*(1-Math.cos(angle))
            ];
        };
        // Adjacent strips share the same 3D edge. Scale each strip to its chord,
        // so its texture reaches that edge even on the tightest part of the bend.
        let [a,za]=project(direction===1?0:width);
        strips.forEach((strip,i) => {
            const x=(i+1)*step;
            const [b,zb]=project(direction===1?x:width-x);
            const screen=direction===1?a:width-a;
            const dx=direction*(b-a), dz=zb-za;
            const angle=Math.atan2(dz,dx);
            const chord=Math.hypot(dx,dz)/step;
            strip.style.transform='translate3d('+screen+'px,0,'+za+'px) rotateY('+(-angle)+'rad) scaleX('+chord+')';
            strip.style.setProperty('--curl-ink',String(Math.abs(Math.sin(angle))*.23));
            a=b;
            za=zb;
        });
    }

    function dragProgress(distance) {
        if (!width) return 0;
        const radius=width*.15;
        const travel=Math.max(0,distance);
        if(travel===0)return 0;
        // Invert the free edge's displacement so it follows the horizontal drag.
        if(travel>=Math.PI*radius)return Math.min(1,(travel+Math.PI*radius)/(2*width*1.24));
        let low=0, high=Math.PI;
        for(let i=0;i<14;i++){
            const angle=(low+high)/2;
            if(radius*(angle-Math.sin(angle))<travel)low=angle;
            else high=angle;
        }
        return radius*(low+high)/(2*width*1.24);
    }

    return {
        prepare,
        begin,
        draw,
        dragProgress,
        retain(index){for(const key of textures.keys())if(Math.abs(key-index)>1)textures.delete(key);},
        invalidate(){textures.clear();},
        hide(){layer.hidden=true;shadow.hidden=true;}
    };
}`;
