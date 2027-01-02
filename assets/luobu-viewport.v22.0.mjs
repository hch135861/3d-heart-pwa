// The canvas already fills the available webpage. A separate, explicit
// gesture may ask the browser to hide its own chrome. Never exit fullscreen
// that was started by the user or by another part of the document.
export function mountViewport(dialog,button) {
    // A modal dialog already occupies the browser's top layer. Requesting
    // the page root can cover that dialog. Present its inner stage instead.
    const root=dialog.querySelector('#cinema-stage');
    const active=()=>document.fullscreenElement||document.webkitFullscreenElement;
    const request=root.requestFullscreen||root.webkitRequestFullscreen;
    const close=document.exitFullscreen||document.webkitExitFullscreen;
    const supported=Boolean(request&&close&&(document.fullscreenEnabled??document.webkitFullscreenEnabled));
    let owner=null,live=null;
    const refresh=()=>{
        const full=Boolean(live && owner===live && active()===root);
        if(!full&&owner){
            owner=null;
            if(live)dialog.dataset.clean='false';
        }
        button.title=full?'退出全屏':supported&&!active()?'全屏观看':'隐藏控件';
        button.setAttribute('aria-label',button.title);
        button.setAttribute('aria-pressed',String(full));
    };
    const leave=async s=>{
        if(owner!==s)return;
        owner=null;
        if(active()===root){
            try{await close.call(document);}catch{/* The browser may have exited first. */}
        }
    };
    document.addEventListener('fullscreenchange',refresh);
    document.addEventListener('webkitfullscreenchange',refresh);
    button.onclick=async()=>{
        const s=live;
        if(!s)return;
        if(owner===s && active()===root) {
            await leave(s);
            refresh();
            return;
        }
        // Fallback for browsers without native fullscreen and standalone PWAs.
        dialog.dataset.clean='true';
        root.focus({preventScroll:true});
        if(!supported||active()||s.requesting)return;
        s.requesting=true;
        try{
            await request.call(root);
            if(live===s)owner=s;
            else if(!live && active()===root){owner=s;await leave(s);}
        }catch{
            // Browser denied the native request. Keep the same clean preview.
        }finally{
            s.requesting=false;
            refresh();
        }
    };
    return {
        start(s,resize){
            live=s;button.hidden=false;refresh();
            if(!resize)return;
            let frame=0,timer=0;
            const schedule=()=>{
                clearTimeout(timer);
                cancelAnimationFrame(frame);
                timer=setTimeout(()=>{
                    frame=requestAnimationFrame(()=>{
                        if(live!==s||!dialog.open||document.hidden)return;
                        resize(root.clientWidth,root.clientHeight);
                    });
                },115);
            };
            const observer=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
            observer?.observe(root);
            window.addEventListener('resize',schedule);
            document.addEventListener('visibilitychange',schedule);
            schedule();
            s.stopResize=()=>{
                clearTimeout(timer);
                observer?.disconnect();
                window.removeEventListener('resize',schedule);
                document.removeEventListener('visibilitychange',schedule);
                cancelAnimationFrame(frame);
            };
        },
        stop(s){
            if(live!==s)return;
            live=null;button.hidden=true;
            s.stopResize?.();
            void leave(s);
        }
    };
}
