import {mountViewport} from './luobu-viewport.v22.0.mjs';
import {createSea,createLanterns} from './luobu-ocean.v20.0.mjs';
import {createWhale} from './luobu-whale.v20.0.mjs';
import {createWings,createTwins} from './luobu-wings.v20.0.mjs';
import {randomStream,drawSky,makeOpening,tonesFor,pointFrame} from './luobu-stardust.v21.0.mjs';
import {particleHeart} from './luobu-cinema-heart.v19.0.mjs';
export {particleHeart};
import {createFrameClock} from './luobu-core.v7.7.mjs';
import {qualityProfile} from './luobu-preferences.v21.0.mjs';
import {samplePortrait,cropPortraitRaster} from './luobu-portrait.v9.0.mjs';
import {createFilmRecorder} from './luobu-film.v20.0.mjs';
import {frameExportAvailable,selectEncoder,exportMovie} from './luobu-export.v13.0.mjs';

const pi=Math.PI,tau=2*pi, clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
const stars = {
    id:'stars',title:'星河永恒',music:'./luobu-piano.v9.0.mp3',sound:'钢琴曲',
    labels:['星河','玫瑰','心跳','肖像','情书','烟花'],
    titles:['穿越星河','玫瑰盛开','星尘心跳','她的样子','星空情书','心形烟花'],
    cuts:[0,2.4,5.4,8,12.2,15.4,18], highlights:[1.25,4.5,6.63,10,14.9,16.45],heart:2
};
const moon = {
    id:'moon',title:'月海来信',music:'./luobu-moon.v20.0.mp3',sound:'月海配乐',
    labels:['月升','海灯','鲸跃','蝶梦','双星','心动','肖像','来信'],
    titles:['潮上月升','浮光海灯','星鲸跃海','化作蝶群','双星相遇','心潮回响','月下相逢','烟花来信'],
    cuts:[0,4,8,12,16,20,24,28,32],highlights:[3.05,6.12,9.85,14.2,17.93,21.89,26,30.92],heart:5
};
export const SHOWS={stars,moon};
export const {cuts,titles}=stars;
const locate=(program,t)=>Math.max(0,program.titles.findLastIndex((_,i)=>t>=program.cuts[i]));
export const chapter=t=>locate(stars,t);

function moonOpening(w,h,eco,palette) {
    const m=Math.min(w,h);
    const sea=createSea(w,h,eco,palette), lanterns=createLanterns(m,eco,palette);
    const whale=createWhale(m,eco,palette),wings=createWings(m,eco,palette);
    const twins=createTwins(m,eco,palette);
    return {
        end:twins.end,
        draw(frame,t,stride){
            sea(frame,t,stride);
            lanterns(frame,t,stride);
            whale(frame,t,stride);
            wings(frame,t,stride);
            twins.draw(frame,t,stride);
        }
    };
}
export function budget(quality,cores,memory){
    if(quality==='eco'||cores<=4||memory<=2)return 50000;
    return quality==='high'||cores>=8?100000:75000;
}
export function movieSize(format,w,h,dpr,eco){
    const limit=eco?720:1080;
    if(format==='square')return [limit,limit];
    if(format==='wide'||format==='portrait'){
        const short=Math.round(limit*9/32)*2;
        return format==='wide'?[limit,short]:[short,limit];
    }
    const scale=Math.min(dpr,limit/Math.max(w,h));
    return [w,h].map(v=>Math.max(2,2*Math.round(v*scale/2)));
}

function surface(w,h){
    const c=document.createElement('canvas');c.width=Math.round(w);c.height=Math.round(h);return c;
}
function heart(a){
    return [Math.sin(a)**3,-(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a)+2)/16];
}
const outline=Array.from({length:128},(_,i)=>heart(i*tau/128));
function sparks(dot,x,y,r,t,color){
    if(t<0||t>1.5)return;
    const s=r*(1-Math.exp(-5*t));
    for(let i=0;i<128;i++){
        const [a,b]=outline[i],speed=.94+.06*Math.cos(i*13.4);
        for(let j=0;j<4;j++){
            const d=s*speed*(1-j*.055);
            const alpha=clamp((1.5-t)*1.8)*(1-j*.19)*(.88+.12*Math.cos(i+t*14));
            const z=Math.max(1,r*.032)*(1-j*.17);
            dot(x+a*d,y+b*d+t*t*r*.16,z,alpha,color);
            if(j===0&&i%2===0){
                const drift=r*t*(.20+.11*Math.sin(i*6.82));
                dot(x+a*d+Math.cos(i*3.9)*drift,y+b*d+t*t*r*.18+Math.sin(i*3.9)*drift,z*.69,alpha*.73,color);
            }
        }
    }
}
export function celebrate(x,y){
    const c=surface(innerWidth,innerHeight),g=c.getContext('2d');
    c.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:5';
    c.setAttribute('aria-hidden','true');
    const old=document.querySelectorAll('.heart-sparks');
    if(old.length>=3)old[0].remove();
    c.className='heart-sparks';document.body.append(c);
    const start=performance.now();
    function draw(now){
        const t=(now-start)/1000;
        if(t>=1.5||!c.isConnected||document.hidden){c.remove();return;}
        g.clearRect(0,0,c.width,c.height);
        g.fillStyle='#ff82af';g.globalCompositeOperation='lighter';
        sparks((px,py,size,alpha)=>{
            g.globalAlpha=alpha;
            g.fillRect(px-size/2,py-size/2,size,size);
        },x,y,Math.min(c.width,c.height)*.16,t);
        requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
}

// Bake the individual splats into a transparent plate once. The timeline can
// animate the plate at a fixed frame cost even on memory-constrained phones.
function portrait(raster,prefs,count,w,h,shadow){
    const a=cropPortraitRaster(raster,prefs.portraitCrop);
    const p=samplePortrait(a.rgba,a.width,a.height,count,undefined,a.focus);
    const height=Math.min(h*.73,w*.88/p.aspect),width=height*p.aspect;
    const blur=Math.min(w,h)*.025,pad=Math.ceil(blur*2+8);
    const c=surface(width+pad*2,height+pad*2),g=c.getContext('2d');
    const {width:cw,height:ch}=c,layer=g.createImageData(cw,ch),pixels=layer.data;
    const step=Math.sqrt(width*height*p.coverage/count);
    const dust=prefs.portraitStyle==='stardust';
    const opacity=dust?.79:.95;
    // Composite the original RGB samples in their original order. Unlike
    // starlight, portrait colours must not add up to clipped white.
    for(let i=0;i<count;i++){
        const k=i*3,rad=Math.max(.62,step*p.radii[i]*(dust?.76:1.08));
        const x=cw/2+p.positions[k]*height,y=ch/2-p.positions[k+1]*height;
        const x0=Math.max(0,Math.floor(x-rad)),x1=Math.min(cw,Math.ceil(x+rad));
        const y0=Math.max(0,Math.floor(y-rad)),y1=Math.min(ch,Math.ceil(y+rad));
        for(let row=y0;row<y1;row++){
            const dy=row+.5-y;
            for(let col=x0;col<x1;col++){
                const dx=col+.5-x,idx=4*(row*cw+col);
                const a=opacity*clamp(rad+.5-Math.sqrt(dx*dx+dy*dy));
                if(!a)continue;
                const under=pixels[idx+3]/255*(1-a),alpha=a+under;
                for(let ch=0;ch<3;ch++){
                    pixels[idx+ch]=(p.colors[k+ch]*255*a+pixels[idx+ch]*under)/alpha;
                }
                pixels[idx+3]=255*alpha;
            }
        }
    }
    g.putImageData(layer,0,0);
    const image=surface(cw,ch),ctx=image.getContext('2d');
    ctx.shadowColor=shadow;ctx.shadowBlur=blur;
    ctx.drawImage(c,0,0);
    c.width=c.height=1;
    return {image,points:p.positions,height};
}

function glint(dot,x,y,r,alpha,color){
    if(alpha<.02)return;
    for(let i=-8;i<=8;i++){
        const d=i*r/8,power=alpha*(1-Math.abs(i)/9)**2;
        dot(x+d,y,r*.13,power,color);
        dot(x,y+d*.8,r*.13,power,color);
    }
}
// The typeface is a sampling mask only. No solid glyph is painted in the movie.
export function letterCloud(message,w,h,palette){
    const chars=typeof Intl.Segmenter==='function'?
        Array.from(new Intl.Segmenter('zh',{granularity:'grapheme'}).segment(message),s=>s.segment):Array.from(message);
    const m=Math.min(w,h),rows=chars.length>6&&w/h<1.32?2:1,per=Math.ceil(chars.length/rows);
    const size=Math.min(m*.145,w*.85/(per*1.11)),gap=size*1.11,mask=surface(164,164);
    const ctx=mask.getContext('2d',{willReadFrequently:true}),rand=randomStream(914);
    ctx.font='700 128px "Songti SC","Noto Serif CJK SC","PingFang SC",serif';
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';
    const groups=chars.map((letter,i)=>{
        ctx.clearRect(0,0,164,164);ctx.fillText(letter,82,82,142);
        const pixels=ctx.getImageData(0,0,164,164).data;
        const line=Math.floor(i/per),len=Math.min(per,chars.length-line*per);
        const cx=(i%per-(len-1)/2)*gap,cy=(line-(rows-1)/2)*size*1.48;
        const dots=[],step=Math.max(2,Math.min(4,Math.round(128/(size*.56))));
        for(let y=1;y<163;y+=step)for(let x=1;x<163;x+=step){
            if(pixels[(y*164+x)*4+3]<90)continue;
            dots.push([cx+(x-82)*size/128,cy+(y-82)*size/128,rand(),rand()*tau]);
        }
        return {dots,cx,cy,step:step*size/128};
    });
    const white=[255,255,255];
    return (dot,t)=>{
        const fade=1-.2*ease((t-5.32)/.48);
        for(let i=0;i<groups.length;i++){
            const {dots,cx,cy,step}=groups[i],age=t-i*1.56/Math.max(1,groups.length-1);
            if(age<=0)continue;
            const drift=1-ease(age/.82);
            for(const [x,y,seed,a] of dots){
                const p=1-ease((age-seed*.17)/.61);
                const px=x+Math.cos(a+p*1.7)*p*m*(.12+.34*seed);
                const py=y+Math.sin(a+p*1.7)*p*m*(.12+.34*seed);
                const shine=Math.max(0,1-Math.abs(x/m+.48-(t-1.96)*.84)*9);
                const d=Math.max(.94,step*(.80+seed*.23))*(1+.23*shine);
                const alpha=fade*ease(age/.28)*(.83+.16*Math.sin(4*t+seed*19))*(1-p*.55);
                dot(px,py,d,alpha,shine>.35?white:palette.text[seed<.18?0:seed<.44?1:2]);
            }
            glint(dot,cx+size*(.46-drift),cy-size*.41,size*.31,Math.sin(pi*ease(age/.99)),white);
        }
    };
}

// Dots escape the portrait and lead into the writing, including the exact seam.
function releasePortrait(dot,plate,age,m,stride,color){
    const p=ease((age+.78)/1.48);
    for(let i=0;i<2500;i+=stride){
        const x=plate.points[i*3]*plate.height*1.02;
        const y=-plate.points[i*3+1]*plate.height*1.02;
        const phase=i*2.39996;
        const u=ease((p-.21*(.5+.5*Math.sin(phase)))/.79);
        const arc=m*u*(1-u);
        const px=x*(1-u)+Math.cos(phase+u*2)*arc-m*.32*u;
        const py=y*(1-u)+Math.sin(phase+u*2)*arc;
        const d=m*(.0013+.0017*(.5+.5*Math.cos(phase*2)));
        dot(px,py,d,.82*4*u*(1-u),color);
    }
}

export function makeShow(canvas,raster,prefs,count,program=SHOWS.stars){
    const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height,m=Math.min(w,h);
    const palette=tonesFor(prefs.theme);
    const bg=surface(w,h).getContext('2d',{willReadFrequently:true});
    drawSky(bg,w,h,palette);
    const frame=pointFrame(g,bg,w,h);
    const dot=frame.dot;
    bg.canvas.width=bg.canvas.height=1;
    const rand=randomStream(1664);
    const stars=Array.from({length:640},()=>[rand()*w,rand()*h,rand()]);
    const plate=portrait(raster,prefs,count,w,h,palette.shadow);
    const isMoon=program.id==='moon';
    const start=program.cuts[program.heart],portraitId=program.heart+1,writingId=portraitId+1;
    const opening=isMoon?moonOpening(w,h,count===50000,palette):makeOpening(m,count===50000,palette);
    const pulseHeart=particleHeart(m,count===50000,opening.end,plate,palette.heart);
    const letter=letterCloud(prefs.message,w,h,palette);
    return (t,slow=false)=>{
        const stride=slow||prefs.quality==='eco'?2:1;
        const id=locate(program,t),local=t-program.cuts[id],duration=program.cuts[id+1]-program.cuts[id];
        frame.clear();
        for(let i=0;i<stars.length;i+=stride){
            const [x,y,z]=stars[i],d=m*(.00085+.0024*z);
            dot((x+m*t*(.002+z*.004))%w-w/2,(y+m*t*.0015)%h-h*.48,d,
                (.18+.28*z)*(.72+.28*Math.sin(i*5+t*(1+z))),palette.stars);
        }
        // Protect the shared endpoints as well as the sixth act. Blend in
        // before the twins meet; fade out only after the heart has dispersed.
        if(isMoon)frame.setExposure(ease((t-18.42)/1.02)*(1-ease((t-24.32)/.28)));
        if(isMoon)opening.draw(frame,t,stride);
        else if(t<5.55)opening.draw(dot,t,stride);
        const heartTime=(t-start)*2.6/(program.cuts[portraitId]-start);
        if(heartTime>-.32&&heartTime<2.96){
            pulseHeart(frame.orb,heartTime,ease((heartTime+.32)/.53)*ease((2.96-heartTime)/.65),stride);
        }
        const age=t-program.cuts[writingId];
        if(age>-.78&&age<.70)releasePortrait(dot,plate,age,m,stride,palette.text[1]);
        if(id>=writingId)letter(dot,age);
        if(id===program.titles.length-1){
            const sparkTime=isMoon?local-1.81:local;
            const offset=Math.min(h*.33,m*.36);
            const [first,second,third]=palette.fireworks;
            sparks(dot,-m*.24,-offset,m*.164,sparkTime,first);
            sparks(dot,m*.24,-offset,m*.154,sparkTime-.33,second);
            sparks(dot,0,offset,m*.17,sparkTime-.74,third);
            sparks(dot,-m*.32,offset*.92,m*.087,sparkTime-1.38,second);
            sparks(dot,m*.32,offset*.92,m*.087,sparkTime-1.50,first);
        }
        if(id===portraitId){
            const drift=1-ease(local/1.35);
            for(let i=0;i<1200;i+=stride){
                const x=plate.points[i*3]*plate.height,y=-plate.points[i*3+1]*plate.height;
                const phase=i*1.618+t*2;
                dot(x+Math.cos(phase)*drift*m*.45,y+Math.sin(phase)*drift*m*.45,1.8,
                    (.12+.65*drift)*(.55+.45*Math.sin(phase))*ease((duration-local)/.65),palette.stars);
            }
        }
        frame.present();
        if(id===portraitId){
            const k=.93+.09*ease(local/duration);
            g.save();
            g.translate(w/2,h*.48);
            g.scale(k,k);
            g.globalAlpha=ease(local/.38)*ease((duration-local)/.65);
            const image=plate.image;
            g.drawImage(image,-image.width/2,-image.height/2);
            g.restore();
        }
        return id;
    };
}

export function mountCinema(getScene,getSavedScene,setQuickOpen){
    const el=id=>document.getElementById(id);
    const dialog=el('cinema'),status=el('cinema-status'),video=el('cinema-video'),save=el('cinema-save');
    const note=el('cinema-note'),programInput=el('cinema-program');
    let live=null;
    const controls=el('playback'),toggle=el('cinema-toggle'),seek=el('cinema-seek');
    const chapters=el('cinema-chapters'),time=el('cinema-time');
    const still=el('cinema-still'),sound=el('cinema-sound');
    const viewport=mountViewport(dialog,el('cinema-expand'));
    const Audio=window.AudioContext||window.webkitAudioContext;
    const mediaPreview=Boolean(document.createElement('audio').canPlayType('audio/mpeg'));
    function releaseMedia(s){
        if(!s.media)return;
        const player=s.media;
        s.media=null;
        player.pause();
        player.removeAttribute('src');
        player.load();
        player.remove();
    }
    function indicateSound(enabled) {
        sound.setAttribute('aria-pressed',String(enabled));
        sound.title=enabled?'关闭配乐':'播放配乐';
        sound.setAttribute('aria-label',sound.title);
    }
    async function loadMusic(s,audio){
        await audio.resume();
        s.abort.signal.throwIfAborted();
        const response=await fetch(new URL(s.program.music,import.meta.url),{signal:s.abort.signal});
        if(!response.ok)throw Error('配乐暂不可用，请联网更新或关闭配乐');
        return audio.decodeAudioData(await response.arrayBuffer());
    }
    el('settings-reset').addEventListener('click',()=>{
        el('cinema-format').value='auto';
        el('cinema-export').value='auto';
        el('cinema-piano').checked=false;
        programInput.value='stars';
    });
    still.onclick=()=>{
        const s=live;
        if(!s?.pause||still.disabled)return;
        if(!s.paused)s.pause();
        still.disabled=true;
        const name='luobu-'+(s.program===moon?'moon-':'')+dialog.dataset.act+'-'+Math.round(seek.valueAsNumber*1000)+'.png';
        s.canvas.toBlob(blob=>{
            if(live!==s)return;
            still.disabled=false;
            if(!blob){status.textContent='图片生成失败，请重试';return;}
            if(s.image)URL.revokeObjectURL(s.image);
            const link=document.createElement('a');
            link.href=s.image=URL.createObjectURL(blob);
            link.download=name;
            dialog.append(link);link.click();link.remove();
        },'image/png');
    };
    const play=el('cinema-play'),recordButton=el('cinema-record'),quick=el('cinema-quick');
    const piano=el('cinema-piano'),motion=matchMedia('(prefers-reduced-motion: reduce)');
    const realtime=Boolean(window.MediaRecorder&&HTMLCanvasElement.prototype.captureStream);
    const recordable=realtime||frameExportAvailable();
    const mode=el('cinema-export');
    mode.querySelector('[value=realtime]').disabled=!realtime;
    const intro=note.textContent;
    function updateOptions(){
        const quiet=motion.matches||el('pref-motion').value==='quiet';
        piano.disabled=quiet||(!Audio&&!mediaPreview);
        mode.disabled=quiet||!frameExportAvailable()||!realtime;
        recordButton.disabled=quiet||!recordable||(!Audio&&piano.checked);
        const selected=SHOWS[programInput.value]||stars;
        const length=selected===moon?'八幕':'六幕';
        play.textContent=quiet?length+'留影':'观看'+length;
        el('cinema-track').textContent=selected===moon?'原创曲 · 月海来信':'原创钢琴曲';
        note.textContent=quiet?'静谧模式下可逐幕浏览并保存图片，不播放动画或配乐。':
            !Audio&&piano.checked&&recordable?'此设备可试听配乐。若要录制无声影片，请先关闭配乐。':
            recordable?intro:'当前浏览器支持观看和保存图片，暂不支持录制。';
    }
    programInput.onchange=updateOptions;
    piano.onchange=updateOptions;
    el('pref-motion').addEventListener('change',updateOptions);
    el('settings').addEventListener('click',updateOptions);
    el('settings-reset').addEventListener('click',updateOptions);
    motion.addEventListener('change',()=>{
        updateOptions();
        if(motion.matches&&live&&!live.done&&!live.quiet){
            if(live.freeze)live.freeze();
            else leave();
        }
    });
    updateOptions();
    let buttons=[];
    function setProgram(program) {
        dialog.dataset.program=program.id;
        dialog.setAttribute('aria-label',program.title+'微电影');
        seek.max=String(program.cuts.at(-1));
        chapters.replaceChildren();
        buttons=program.labels.map((label,i)=>{
            const button=document.createElement('button');
            button.type='button';button.textContent=label;
            button.setAttribute('aria-label',label+' · '+program.titles[i]);
            button.onclick=()=>selectAct(i);
            chapters.append(button);
            return button;
        });
    }
    function selectAct(i){
        if(!live?.jump)return;
        const {highlights,cuts}=live.program;
        live.jump((live.paused?highlights:cuts)[i]);
    }
    toggle.onclick=()=>live?.toggle?.();
    // Freeze the timeline while scrubbing. Resume once on release, never
    // restart the entire soundtrack for every intermediate slider value.
    let dragging=null;
    seek.addEventListener('pointerdown',event=>{
        if(!live?.jump||!event.isPrimary||event.button!==0)return;
        dragging=event.pointerId;
        live.resumeAfterDrag=!live.paused;
        if(live.resumeAfterDrag)live.pause();
        // Leave pointer capture on the browser's native slider thumb (WebKit).
    });
    function finishDrag(event){
        if(event.pointerId!==dragging)return;
        dragging=null;
        if(!live?.resumeAfterDrag)return;
        live.resumeAfterDrag=false;
        if(event.type==='pointerup'&&!document.hidden&&seek.valueAsNumber<live.program.cuts.at(-1))live.toggle?.();
    }
    window.addEventListener('pointerup',finishDrag,true);
    window.addEventListener('pointercancel',finishDrag,true);
    seek.oninput=()=>live?.jump?.(seek.valueAsNumber);
    dialog.addEventListener('keydown',event=>{
        if(!live?.jump||event.altKey||event.ctrlKey||event.metaKey)return;
        dialog.dataset.clean='false';
        if(event.target===seek)return;
        if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
            event.preventDefault();
            const step=event.key==='ArrowRight'?1:-1;
            const i=(Number(dialog.dataset.act)-1+step+buttons.length)%buttons.length;
            selectAct(i);
            buttons[i].focus({preventScroll:true});
        }
        if(event.code==='Space'&&!event.repeat&&live.toggle&&!event.target.matches('button,input,a')){
            event.preventDefault();
            live.toggle();
        }
    });
    function stop(){
        const s=live;if(!s)return;
        live=null;dragging=null;controls.hidden=true;cancelAnimationFrame(s.frame);
        viewport.stop(s);
        s.abort.abort();
        sound.hidden=true;sound.onclick=null;
        releaseMedia(s);
        s.pendingAudio?.close().catch(()=>{});
        s.recorder?.cancel();s.audio?.close().catch(()=>{});
        video.pause();video.removeAttribute('src');video.load();
        if(s.url)URL.revokeObjectURL(s.url);
        if(s.image)URL.revokeObjectURL(s.image);
        still.hidden=true;still.disabled=false;
        save.removeAttribute('href');s.canvas.remove();
        if(s.quick)setQuickOpen(false);
    }
    function leave(){stop();dialog.close();}
    el('cinema-close').onclick=leave;
    dialog.addEventListener('close',()=>{if(!dialog.open)stop();});
    document.addEventListener('visibilitychange',()=>{
        if(!document.hidden||!live||live.done)return;
        live.resumeAfterDrag=false;
        dialog.dataset.clean='false';
        if(!live.pause)leave();
        else if(!live.paused)live.pause();
    });
    window.addEventListener('pagehide',()=>{if(live)leave();});
    async function start(record,fromHome=false,program=SHOWS[programInput.value]||stars){
        const {cuts,titles,highlights}=program;
        if(live)return;
        const input=fromHome?getSavedScene():getScene();
        if(!input)return;
        const {raster,prefs,quiet}=input;
        if(!raster){note.textContent='请先选择可用的肖像素材。';return;}
        if(record&&(quiet||!recordable))return;
        const music=!quiet&&piano.checked;
        const count=budget(prefs.quality,navigator.hardwareConcurrency||4,navigator.deviceMemory||4);
        const format=el('cinema-format').value;
        const canvas=surface(...movieSize(format,innerWidth,innerHeight,devicePixelRatio,count===50000));
        const s=live={program,canvas,done:false,quick:fromHome,quiet,abort:new AbortController()};
        try{
            if(fromHome)setQuickOpen(true);
            setProgram(program);
            dialog.dataset.format=format;
            dialog.dataset.mode=record?'record':'preview';
            delete dialog.dataset.encoded;
            delete dialog.dataset.export;
            delete dialog.dataset.fps;
            dialog.dataset.clean='false';
            dialog.dataset.quiet=String(quiet);
            seek.value='0';
            toggle.hidden=seek.hidden=time.hidden=quiet;
            el('cinema-stage').prepend(canvas);dialog.showModal();save.hidden=video.hidden=true;
            status.textContent='正在准备星光…';dialog.dataset.count=count;dialog.dataset.act='0';
            let buffer,output;
            if(music&&(record||Audio)){
                if(!Audio)throw Error('此浏览器不支持配乐，请关闭配乐后重试');
                buffer=await loadMusic(s,s.audio=new Audio());
                if(live!==s)return;
            }
            let encoder=null;
            if(record&&mode.value==='auto'){
                try{encoder=await selectEncoder(canvas,buffer);}
                catch(error){console.warn('逐帧编码不可用',error);}
                if(live!==s)return;
            }
            // Keep fixed-timestamp rendering independent of the display compositor.
            // Only copy the current frame to the visible preview on progress updates.
            const target=encoder?surface(canvas.width,canvas.height):canvas;
            if(encoder)target.getContext('2d',{alpha:false,willReadFrequently:true});
            let draw=makeShow(target,raster,prefs,count,program);
            dialog.dataset.theme=prefs.theme;
            const end=cuts.at(-1);
            function showMovie(blob,ext,encoded){
                if(live!==s)return;
                s.done=true;s.audio?.close().catch(()=>{});s.audio=null;
                s.url=URL.createObjectURL(blob);video.src=save.href=s.url;
                save.download=(program===moon?'luobu-moon.':'luobu-eternal.')+ext;
                canvas.hidden=true;video.hidden=save.hidden=false;
                const detail=encoded?encoded+' 帧':'实时录制';
                if(encoded)dialog.dataset.encoded=encoded;
                status.textContent='影片已生成 · '+detail+' · '+(music?program.sound:'无声')+' · '+ext.toUpperCase();
            }
            if(record){
                dialog.dataset.fps='30';
                if(encoder){
                    const preview=canvas.getContext('2d',{alpha:false});
                    dialog.dataset.export='frames';
                    // Render at encoded timestamps. Playback speed during this
                    // operation is independent of the generated movie's speed.
                    s.audio?.close().catch(()=>{});s.audio=null;
                    let lastAct=-1;
                    const result=await exportMovie(encoder,{
                        canvas:target,draw,audio:buffer,volume:prefs.volume,seconds:end,signal:s.abort.signal,
                        onProgress(id,n,total){
                            if(live!==s)return;
                            if(id!==lastAct||n%10===0){
                                preview.drawImage(target,0,0);
                                if(id!==lastAct)dialog.dataset.act=id+1;
                                lastAct=id;
                                status.textContent='生成中 · '+titles[id]+' · '+Math.floor(100*n/total)+'%';
                            }
                        }
                    });
                    target.width=target.height=1;
                    showMovie(result.blob,result.ext,result.encoded);
                    return;
                }
                if(!realtime)throw Error('此设备不支持所选编码，可关闭配乐或保存 PNG。');
                dialog.dataset.export='realtime';
                if(buffer)output=s.audio.createMediaStreamDestination();
                draw(0);
                s.recorder=createFilmRecorder({
                    maxDurationMs:(end+7)*1000,
                    onStatus(state,message){
                        if(live===s&&state==='idle'){
                            status.textContent=message;s.done=true;s.audio?.close().catch(()=>{});
                        }
                    },
                    onResult:showMovie
                });
                if(!s.recorder.start(canvas,performance.now(),output?.stream.getAudioTracks()[0]))return;
            }
            const fps=record?30:qualityProfile(prefs.quality,false).fps;
            const frameClock=createFrameClock(fps);
            dialog.dataset.fps=quiet?'0':String(fps);
            let baseTime=0,epoch=0,act=-1,slowFrames=0,source=null,lastTenth=-1;
            const clock=()=>s.audio?s.audio.currentTime:performance.now()/1000;
            const position=()=>Math.min(end,baseTime+Math.max(0,clock()-epoch));
            // Some WebKit builds expose an MP3 media player without Web
            // Audio. Keep this preview-only route on the visual playhead.
            function playMedia(t){
                if(Audio||!mediaPreview||!piano.checked||s.quiet||record||s.paused||t>=end)return;
                if(!s.media){
                    const player=s.media=document.createElement('audio');
                    player.hidden=true;
                    player.src=new URL(program.music,import.meta.url).href;
                    player.volume=prefs.volume;
                    dialog.append(player);
                    player.onplaying=()=>{
                        if(s.media===player && Math.abs(position()-player.currentTime)>.12)
                            player.currentTime=position();
                    };
                }
                const player=s.media;
                player.currentTime=t;
                player.play().catch(error=>{
                    if(s.media!==player || live!==s || error.name==='AbortError')return;
                    releaseMedia(s);
                    indicateSound(false);piano.checked=false;updateOptions();
                    status.textContent='配乐无法播放，可继续观看';
                });
            }
            function stopTrack(){
                s.media?.pause();
                if(source){source.stop();source.disconnect();source=null;}
            }
            function paint(t,now){
                const id=draw(t,!s.paused&&slowFrames>5);
                if(id!==act){
                    act=id;dialog.dataset.act=id+1;
                    status.textContent=(record?'录制中 · ':'')+(id+1)+' / '+titles.length+'　'+titles[id];
                    buttons.forEach((button,i)=>{
                        if(i===id)button.setAttribute('aria-current','step');
                        else button.removeAttribute('aria-current');
                    });
                }
                if(record)s.recorder.frame(canvas,now);
                else{
                    seek.value=t;
                    const tenth=Math.round(t*10);
                    if(tenth!==lastTenth||s.paused){
                        lastTenth=tenth;
                        seek.setAttribute('aria-valuetext',titles[id]+'，第 '+t.toFixed(1)+' 秒');
                        time.textContent=t.toFixed(1)+' / '+end+' s';
                    }
                }
            }
            function move(t,paused){
                cancelAnimationFrame(s.frame);
                stopTrack();
                baseTime=Math.max(0,Math.min(end,t));
                s.paused=paused;
                dialog.dataset.paused=String(paused);
                toggle.textContent=paused?(baseTime===end?'重播':'继续'):'暂停';
                paint(baseTime,performance.now());
                if(paused)return;
                frameClock.reset();
                epoch=clock();
                playMedia(baseTime);
                if(buffer&&baseTime<buffer.duration){
                    source=s.audio.createBufferSource();
                    source.buffer=buffer;source.connect(s.gain);
                    source.start(0,baseTime);
                }
                s.frame=requestAnimationFrame(tick);
            }
            function tick(now){
                if(live!==s||s.done||s.paused)return;
                const t=position();
                if(t>=end){
                    stopTrack();
                    if(record){
                        s.done=true;
                        status.textContent='正在生成影片…';
                        s.recorder.finish();
                    }else{
                        dialog.dataset.clean='false';
                        move(end,true);
                    }
                    return;
                }
                const tickInfo=frameClock.tick(now);
                if(tickInfo){
                    const slow=tickInfo.rawDt>Math.max(.04,1.95/fps);
                    slowFrames=Math.max(0,Math.min(10,slowFrames+(slow?2:-.1)));
                    paint(t,now);
                }
                s.frame=requestAnimationFrame(tick);
            }
            function connectTrack(){
                s.gain=s.audio.createGain();s.gain.gain.value=prefs.volume;
                s.gain.connect(s.audio.destination);
                if(output)s.gain.connect(output);
            }
            if(buffer)connectTrack();
            async function toggleScore(){
                if(live!==s || s.quiet || sound.disabled)return;
                if(!Audio){
                    piano.checked=!piano.checked;
                    indicateSound(piano.checked);updateOptions();
                    if(piano.checked)playMedia(s.paused?baseTime:position());
                    else releaseMedia(s);
                    return;
                }
                if(s.gain){
                    piano.checked=!piano.checked;
                    s.gain.gain.setTargetAtTime(piano.checked?prefs.volume:0,s.audio.currentTime,.018);
                    indicateSound(piano.checked);
                    return;
                }
                sound.disabled=true;
                try{
                    const audio=s.pendingAudio=new Audio();
                    const decoded=await loadMusic(s,audio);
                    if(live!==s || s.quiet)return;
                    // Read the playhead with its existing clock before switching
                    // to Web Audio, including pauses/seeks while decoding.
                    const cursor=s.paused?baseTime:position();
                    s.audio=audio; s.pendingAudio=null;
                    buffer=decoded;
                    connectTrack();
                    indicateSound(true);piano.checked=true;
                    move(cursor,s.paused);
                }catch{
                    s.pendingAudio?.close().catch(()=>{});s.pendingAudio=null;
                    if(live===s && !s.quiet)status.textContent='配乐暂不可用，可继续观看';
                }finally{if(live===s)sound.disabled=false;}
            }
            function freeze(){
                s.quiet=true;
                releaseMedia(s);
                sound.hidden=true;
                s.pendingAudio?.close().catch(()=>{});s.pendingAudio=null;
                s.resumeAfterDrag=false;
                dialog.dataset.quiet='true';
                dialog.dataset.fps='0';
                toggle.hidden=seek.hidden=time.hidden=true;
                s.toggle=null;
                move(highlights[locate(program,seek.valueAsNumber)],true);
                s.audio?.close().catch(()=>{});
                s.audio=null;
            }
            if(!record){
                s.pause=()=>move(seek.valueAsNumber,true);
                s.freeze=freeze;
                s.toggle=()=>s.paused?move(baseTime===end?0:baseTime,false):s.pause();
                s.jump=t=>move(t,s.paused||t===end);
                controls.hidden=still.hidden=false;
                sound.disabled=false;sound.hidden=quiet||(!Audio&&!mediaPreview);
                indicateSound(music);
                sound.onclick=toggleScore;
                // Only the follow-screen preview recomposes. Recording and
                // explicitly selected film formats retain their original frame.
                viewport.start(s,format!=='auto'?null:(width,height)=>{
                    if(!width||!height)return;
                    const [w,h]=movieSize(format,width,height,devicePixelRatio,count===50000);
                    if(canvas.width===w && canvas.height===h)return;
                    const oldWidth=canvas.width,oldHeight=canvas.height;
                    try{
                        canvas.width=w;canvas.height=h;
                        draw=makeShow(canvas,raster,prefs,count,program);
                    }catch{
                        canvas.width=oldWidth;canvas.height=oldHeight;
                    }
                    paint(s.paused?baseTime:position(),performance.now());
                });
                canvas.onclick=()=>{
                    const clean=dialog.dataset.clean!=='true';
                    dialog.dataset.clean=String(clean);
                    if(clean)el('cinema-stage').focus({preventScroll:true});
                };
            }
            if(quiet)freeze();
            else move(0,false);
        }catch(error){
            if(live!==s)return;
            leave();
            if(fromHome)el('settings').click();
            note.textContent=(record?'成片未完成。':'演出未启动。')+error.message+
                (record&&mode.value==='auto'&&realtime?' 可切换「实时录制」再试。':'');
        }
    }
    play.onclick=()=>start(false);
    quick.onclick=()=>start(false,true,stars);
    el('moon-quick').onclick=()=>start(false,true,moon);
    recordButton.onclick=()=>start(true);
}
