// Embedded in the same isolated document on all platforms.
export const pageCurlScript = `function createPageCurl(viewport, pages, layer) {
    const count = 24;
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
    let texture, width, height, direction, origin, paper;

    function prepare() {
        width = viewport.clientWidth;
        height = viewport.clientHeight;
        if (!width || !height) return;
        const rect = viewport.getBoundingClientRect();
        const left = rect.left + viewport.clientLeft, top = rect.top + viewport.clientTop;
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
        try { texture = canvas.toDataURL(); } catch { texture = undefined; }
    }

    function begin(dir, y) {
        if (!texture) prepare();
        if (!texture) return false;
        direction = dir;
        origin = Math.max(0, Math.min(height, y));
        layer.style.perspectiveOrigin = '50% ' + origin + 'px';
        layer.style.setProperty('--curl-paper',paper);
        const step = width/count;
        strips.forEach((strip,i) => {
            const x=i*step;
            strip.style.width=(step+.65)+'px';
            strip.style.left=x+'px';
            strip.firstChild.style.backgroundImage='url('+texture+')';
            strip.firstChild.style.backgroundSize=width+'px '+height+'px';
            strip.firstChild.style.backgroundPosition=(-x)+'px 0';
        });
        layer.hidden=false;
        draw(0);
        return true;
    }

    function draw(progress, y=origin) {
        origin = Math.max(0, Math.min(height, y));
        layer.style.perspectiveOrigin = '50% ' + origin + 'px';
        viewport.style.setProperty('--curl-shadow', String(Math.sin(progress*Math.PI)*.17));
        const radius = width*(.11+.06*Math.sin(progress*Math.PI));
        const fold = width-(width+Math.PI*width*.15)*progress;
        const step = width/count;
        const project = u => {
            const d=u-fold;
            if(d<=0)return [u,0];
            const angle=Math.min(Math.PI,d/radius);
            return [fold+radius*Math.sin(angle)-Math.max(0,d-Math.PI*radius),radius*(1-Math.cos(angle))];
        };
        strips.forEach((strip,i) => {
            const x=(i+.5)*step;
            const u=direction===1?x:width-x;
            const [a,za]=project(u-step/2);
            const [b,zb]=project(u+step/2);
            const projected=(a+b)/2;
            const screen=direction===1?projected:width-projected;
            const z=(za+zb)/2;
            const angle=Math.atan2(zb-za,b-a);
            const skew=(origin/height-.5)*z*.16;
            strip.style.transform='translate3d('+(screen-x)+'px,'+skew+'px,'+z+'px) rotateY('+(-direction*angle)+'rad)';
            strip.style.setProperty('--curl-ink',String(Math.sin(angle)*.29));
        });
    }

    return {
        prepare,
        begin,
        draw,
        invalidate(){texture=undefined;},
        hide(){layer.hidden=true;viewport.style.removeProperty('--curl-shadow');}
    };
}`;
