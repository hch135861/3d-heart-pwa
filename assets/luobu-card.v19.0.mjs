import {makeShow} from './luobu-cinema.v19.0.mjs';
import {tonesFor} from './luobu-stardust.v19.0.mjs';

// Render three fixed moments with the same camera and palette as the film.
// The heart is fully formed at 6.34s, before any transition into the photo.
function compose({prefs,raster}, includePortrait) {
    const print = document.createElement('canvas');
    print.width = 1080;
    print.height = 1440;
    const ctx = print.getContext('2d');
    const plate = document.createElement('canvas');
    plate.width = 984;
    plate.height = 720;
    const draw = makeShow(plate,raster,{...prefs,quality:'high'},75000);
    const {sky,text} = tonesFor(prefs.theme);
    const ink = 'rgb(' + text[0].join(',') + ')';
    const paper = ctx.createLinearGradient(0,0,1080,1440);
    paper.addColorStop(0,sky[0]);
    paper.addColorStop(.58,sky[2]);
    paper.addColorStop(1,sky[1]);
    ctx.fillStyle = paper;
    ctx.fillRect(0,0,1080,1440);
    ctx.fillStyle = ink;
    ctx.font = '600 24px sans-serif';
    ctx.fillText('F O R   洛 布',48,66);
    ctx.textAlign = 'right';
    ctx.font = '22px serif';
    ctx.fillText('S T A R L I G H T    /    0 1',1032,66);
    const expose = (time,x,y,w,h) => {
        draw(time);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x,y,w,h,24);
        ctx.clip();
        ctx.drawImage(plate,x,y,w,h);
        ctx.strokeStyle = ink;
        ctx.globalAlpha = .35;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
    };
    expose(6.34,48,104,984,720);
    expose(4.7,48,848,480,352);
    expose(includePortrait ? 10.1 : 1.62,552,848,480,352);
    ctx.textAlign = 'center';
    ctx.font = '500 68px "Songti SC","Noto Serif CJK SC",serif';
    ctx.fillText(prefs.message,540,1320,956);
    ctx.font = '26px serif';
    ctx.fillText('—   ✦   —',540,1391);
    return print;
}

export function makeCard(input) {
    const el = name => document.getElementById('card-' + name);
    const dialog = el('dialog'), image = el('image'), include = el('portrait');
    const status = el('status'), save = el('save'), share = el('share');
    let url, file, frame, closed = false;
    function clear() {
        image.hidden = save.hidden = share.hidden = true;
        image.removeAttribute('src');
        save.removeAttribute('href');
        if (url) URL.revokeObjectURL(url);
        url = file = null;
    }
    function request() {
        clear();
        include.disabled = true;
        status.textContent = '正在生成明信片…';
        frame = requestAnimationFrame(async () => {
            if (closed || !dialog.open) return;
            try {
                const print = compose(input,include.checked);
                const blob = await new Promise(resolve => print.toBlob(resolve,'image/png'));
                if (closed || !dialog.open) return;
                if (!blob) throw Error('PNG unavailable');
                url = URL.createObjectURL(blob);
                image.src = save.href = url;
                save.hidden = image.hidden = false;
                status.textContent = (include.checked ? '图片含肖像。' : '图片不含肖像。') + '1080 × 1440，可长按保存。';
                if (navigator.share && navigator.canShare && typeof File !== 'undefined') {
                    file = new File([blob],save.download,{type:'image/png'});
                    share.hidden = !navigator.canShare({files:[file]});
                }
            } catch {
                if (!url) status.textContent = '生成失败，请关闭后重试或换一张肖像。';
            } finally {
                if (!closed) include.disabled = false;
            }
        });
    }
    include.checked = false;
    include.onchange = request;
    share.onclick = async () => {
        if (!file || closed) return;
        share.disabled = include.disabled = true;
        try {
            await navigator.share({files:[file]});
        } catch (error) {
            if (!closed && error.name !== 'AbortError') status.textContent = '暂时无法分享，请保存 PNG 后发送。';
        } finally {
            if (!closed) share.disabled = include.disabled = false;
        }
    };
    dialog.addEventListener('close', () => {
        closed = true;
        cancelAnimationFrame(frame);
        clear();
        include.onchange = share.onclick = null;
        include.checked = share.disabled = false;
        include.disabled = true;
    },{once:true});
    request();
}
